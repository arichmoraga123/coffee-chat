import { irr, moic, npv } from "../finance";
import { n, pct, mx } from "../format";
import type { CaseData, EngineDef, EngineResult, Inputs } from "../types";
import { get, metric } from "./common";

/**
 * Secondaries engine (annual periods from closing).
 * Price is quoted as % of a dated reference NAV. Transfer terms: calls the seller paid after the reference date
 * are reimbursed by the buyer and distributions the seller received are deducted, dollar for dollar.
 * Adjusted NAV = reference NAV + post-reference calls − post-reference distributions (+ any known mark change).
 * Buyer pays the closing price (less any deferred portion), then funds the unfunded commitment as called.
 * Asset exits pay NAV share × exit multiple (× haircut), net of carry on gains above the buyer's NAV basis.
 */
export type SecAsset = { name: string; share: number; exitYear: number; multiple: number };

export function closingPrice(refNav: number, pricePct: number, calls: number, dists: number) {
  const adjustedNav = refNav + calls - dists;
  const price = pricePct * refNav + calls - dists;
  return { adjustedNav, price, discountToAdjusted: adjustedNav > 0 ? 1 - price / adjustedNav : null, discountToRef: 1 - pricePct };
}

export function secModel(i: Inputs, data?: CaseData) {
  const assets = (data?.assets as SecAsset[]) ?? [{ name: "Portfolio", share: 1, exitYear: 2, multiple: 1 }];
  const cp = closingPrice(get(i, "refNav"), get(i, "pricePct"), get(i, "callsSince"), get(i, "distsSince"));
  const adjustedNav = cp.adjustedNav * (1 + get(i, "markChange"));
  const delay = Math.round(get(i, "exitDelay"));
  const haircut = get(i, "exitHaircut", 1);
  const carry = get(i, "carry");
  const fee = get(i, "feePct");
  const unfunded = get(i, "unfunded");
  const callYears = Math.max(1, Math.round(get(i, "callYears", 3)));
  const callMultiple = get(i, "callMultiple", 1);
  const deferredPct = get(i, "deferredPct");
  const deferredYear = Math.round(get(i, "deferredYear", 1));
  const horizon = Math.max(...assets.map((a) => a.exitYear + delay), callYears + 1, deferredYear) + 1;
  const flows = Array.from({ length: horizon + 1 }, () => 0);
  const dist = Array.from({ length: horizon + 1 }, () => 0);
  const calls = Array.from({ length: horizon + 1 }, () => 0);
  const fees = Array.from({ length: horizon + 1 }, () => 0);
  const nav = Array.from({ length: horizon + 1 }, () => 0);
  const paidAtClose = cp.price * (1 - deferredPct);
  flows[0] -= paidAtClose;
  flows[deferredYear] -= cp.price * deferredPct;
  for (let t = 1; t <= callYears; t++) calls[t] = unfunded / callYears;
  for (let t = 1; t <= horizon; t++) flows[t] -= calls[t];
  // Called capital is invested and returned at callMultiple, two years after the end of the call period.
  const calledReturnYear = Math.min(horizon, callYears + 2 + delay);
  let remainingNav = adjustedNav;
  for (let t = 1; t <= horizon; t++) {
    fees[t] = fee * remainingNav;
    let d = 0;
    for (const a of assets)
      if (a.exitYear + delay === t) {
        const basis = adjustedNav * a.share;
        const gross = basis * a.multiple * haircut;
        d += gross - carry * Math.max(0, gross - basis);
        remainingNav -= basis;
      }
    if (t === calledReturnYear && unfunded > 0) {
      const gross = unfunded * callMultiple;
      d += gross - carry * Math.max(0, gross - unfunded);
    }
    dist[t] = d;
    flows[t] += d - fees[t];
    nav[t] = Math.max(0, remainingNav);
  }
  // Optional acquisition financing: facility drawn at close, repaid with interest from first distributions.
  const facility = get(i, "financePct") * cp.price;
  const finRate = get(i, "financeRate");
  const levFlows = [...flows];
  if (facility > 0) {
    levFlows[0] += facility;
    let owed = facility;
    for (let t = 1; t <= horizon && owed > 1e-12; t++) {
      owed *= 1 + finRate;
      const pay = Math.min(owed, Math.max(0, levFlows[t]));
      levFlows[t] -= pay;
      owed -= pay;
      if (t === horizon && owed > 0) levFlows[t] -= owed;
    }
  }
  const use = facility > 0 ? levFlows : flows;
  let cum = 0;
  let peak = 0;
  for (const f of use) {
    cum += f;
    peak = Math.min(peak, cum);
  }
  const pos = use.map((f, t) => ({ f: Math.max(0, f), t }));
  const duration = pos.reduce((s, x) => s + x.f * x.t, 0) / Math.max(1e-12, pos.reduce((s, x) => s + x.f, 0));
  return { cp, adjustedNav, flows: use, unleveredFlows: flows, dist, calls, fees, nav, horizon, peak: -peak, duration, assets, facility };
}

export const secondariesEngine: EngineDef = {
  id: "secondaries",
  label: "Secondaries",
  compute(i: Inputs, data?: CaseData): EngineResult {
    const m = secModel(i, data);
    const r = irr(m.flows);
    const mo = moic(m.flows);
    const top = Math.max(...m.assets.map((a) => a.share));
    const hist = data?.fundHistory as { paidIn: number; distributed: number; nav: number; commitment: number } | undefined;
    const hurdle = get(i, "hurdle", 0.15);
    const lpStake = get(i, "lpStake");
    const roll = lpStake > 0;
    // GP-led: an existing LP can sell at the price or roll into the continuation vehicle under reset terms.
    const lpSell = roll ? lpStake * m.cp.price : null;
    const rollFlows = roll ? m.dist.map((d, t) => (t === 0 ? 0 : lpStake * (d - m.fees[t]) * (1 - get(i, "resetCarry")))) : [];
    const lpRoll = roll ? npv(get(i, "lpDiscount", 0.12), rollFlows) : null;
    const warnings: string[] = [];
    if (!r.ok) warnings.push(r.message);
    if (m.cp.discountToAdjusted !== null && m.cp.discountToAdjusted > 0.2 && mo !== null && mo < 1) warnings.push("A deep discount still loses money here: exits are delayed or written down below the price paid.");
    const metrics = [
      metric("adjustedNav", "Adjusted NAV", "usd_m", "At close", m.cp.adjustedNav, "Reference NAV + calls since − distributions since", `${n(get(i, "refNav"))} + ${n(get(i, "callsSince"))} − ${n(get(i, "distsSince"))} = ${n(m.cp.adjustedNav)}`, "The NAV the buyer actually acquires.", "Quoting the discount to a stale reference NAV.", ["refNav", "callsSince", "distsSince"]),
      metric("closingPrice", "Closing price", "usd_m", "At close", m.cp.price, "Price % × reference NAV + calls since − distributions since", `${pct(get(i, "pricePct"))} × ${n(get(i, "refNav"))} + ${n(get(i, "callsSince"))} − ${n(get(i, "distsSince"))} = ${n(m.cp.price)}`, "Cash the buyer pays (before any deferral).", "Applying the price % to the adjusted NAV and then adjusting again.", ["pricePct"]),
      metric("discountAdj", "Discount to adjusted NAV", "pct", "At close", m.cp.discountToAdjusted, "1 − closing price ÷ adjusted NAV", `1 − ${n(m.cp.price)} ÷ ${n(m.cp.adjustedNav)} = ${pct(m.cp.discountToAdjusted, 4)}`, "The real discount after transfer adjustments.", "Reporting the headline discount to reference NAV.", []),
      metric("discountRef", "Discount to reference NAV", "pct", "Reference date", m.cp.discountToRef, "1 − price %", `1 − ${pct(get(i, "pricePct"))}`, "Headline quote.", "Treating this as the economic discount.", ["pricePct"]),
      metric("allIn", "Buyer all-in cost", "usd_m", "Through funding", m.cp.price + get(i, "unfunded"), "Closing price + unfunded commitment assumed", `${n(m.cp.price)} + ${n(get(i, "unfunded"))}`, "The buyer owes future calls too.", "Ignoring the unfunded commitment.", ["unfunded"]),
      metric("peakFunding", "Peak funding", "usd_m", "Cumulative", m.peak, "Maximum cumulative net outflow", `${n(m.peak)}`, "Largest cash at risk at any point.", "Ignoring calls that come before distributions.", []),
      metric("buyerMoic", "Buyer net MOIC", "x", "Through final exit", mo, "Distributions received ÷ (price + calls + fees)", `${mx(mo, 4)}`, "Buyer return, not the fund's TVPI.", "Mixing fund TVPI with buyer returns.", []),
      metric("buyerIrr", "Buyer net IRR", "pct", "Through final exit", r.ok ? r.rate : null, "Annual IRR on buyer flows (equal annual periods)", m.flows.map((x) => n(x)).join(", "), `Hurdle ${pct(hurdle)}.`, "Using the fund's since-inception IRR.", ["exitDelay"], r.ok ? undefined : r.message),
      metric("duration", "Cash-weighted duration", "years", "From close", m.duration, "Σ(t × distribution) ÷ Σ distributions", `${n(m.duration, 2)} years`, "Longer duration lowers IRR for the same multiple.", "", []),
      metric("concentration", "Largest asset", "pct", "Of NAV", top, "Largest asset share of NAV", `${pct(top)}`, "Concentration risk in the residual.", "", []),
      metric("fundTvpi", "Fund TVPI (original fund)", "x", "Reference date", hist ? (hist.distributed + hist.nav) / hist.paidIn : null, "(Distributions + NAV) ÷ paid-in", hist ? `(${n(hist.distributed)} + ${n(hist.nav)}) ÷ ${n(hist.paidIn)}` : "", "The fund's history, not the buyer's return.", "Reporting fund TVPI as the buyer's multiple.", [], "No fund history in this case."),
      metric("fundDpi", "Fund DPI (original fund)", "x", "Reference date", hist ? hist.distributed / hist.paidIn : null, "Distributions ÷ paid-in", hist ? `${n(hist.distributed)} ÷ ${n(hist.paidIn)}` : "", "", "", [], "No fund history in this case."),
      metric("lpSell", "LP proceeds if selling", "usd_m", "At close", lpSell, "LP stake × closing price", lpSell !== null ? `${pct(lpStake)} × ${n(m.cp.price)}` : "", "Cash today.", "", ["lpStake"], "Not a GP-led case."),
      metric("lpRoll", "LP value if rolling (PV)", "usd_m", "Today", lpRoll, "PV at LP discount rate of rolled share of distributions after reset carry", lpRoll !== null ? `at ${pct(get(i, "lpDiscount", 0.12))}` : "", "Compare with selling: roll if PV > sale proceeds.", "Comparing undiscounted roll proceeds to cash today.", ["resetCarry"], "Not a GP-led case."),
      metric("rollAdvantage", "Rolling minus selling (PV)", "usd_m", "Today", lpRoll !== null && lpSell !== null ? lpRoll - lpSell : null, "LP value if rolling (PV) − LP proceeds if selling", lpRoll !== null && lpSell !== null ? `${n(lpRoll)} − ${n(lpSell)}` : "", "Positive: rolling is worth more than the cash offered today, at your discount rate.", "Comparing the GP's projected multiple with the sale price without discounting or fees.", ["lpDiscount", "pricePct", "exitHaircut"], "Not a GP-led case."),
    ];
    const periods = m.flows.map((_, t) => `Y${t}`);
    return {
      metrics,
      schedule: {
        periods,
        rows: [
          { key: "calls", label: "Capital calls (unfunded)", unit: "usd_m", values: m.calls.map((x) => -x) },
          { key: "dist", label: "Distributions (net of carry)", unit: "usd_m", values: m.dist },
          { key: "fees", label: "Fund fees and expenses", unit: "usd_m", values: m.fees.map((x) => -x) },
          { key: "flows", label: "Buyer net cash flow", unit: "usd_m", values: m.flows, emphasis: true },
          { key: "nav", label: "Remaining NAV", unit: "usd_m", values: m.nav },
        ],
        chart: [
          { key: "flows", label: "Buyer net cash flow", type: "bar" },
          { key: "nav", label: "Remaining NAV", type: "line" },
        ],
      },
      warnings,
      reconciliations: [
        { label: "Price adjustments dollar for dollar", ok: Math.abs(m.cp.price - (get(i, "pricePct") * get(i, "refNav") + get(i, "callsSince") - get(i, "distsSince"))) < 1e-9, detail: `Reference quote ${n(get(i, "pricePct") * get(i, "refNav"))} → closing price ${n(m.cp.price)}` },
        { label: "Asset shares sum to 100%", ok: Math.abs(m.assets.reduce((s, a) => s + a.share, 0) - 1) < 1e-9, detail: m.assets.map((a) => `${a.name} ${pct(a.share, 0)}`).join(" · ") },
        { label: "Calls reconcile to the unfunded commitment", ok: Math.abs(m.calls.reduce((s, x) => s + x, 0) - get(i, "unfunded")) < 1e-9, detail: `${n(m.calls.reduce((s, x) => s + x, 0))} called of ${n(get(i, "unfunded"))}` },
      ],
      flows: [{ id: "buyer", label: "Buyer", values: m.flows }],
      tables: [
        {
          id: "assets",
          title: "Asset exits as modeled",
          columns: ["Asset", "Share of NAV", "Exit year", "Exit multiple of NAV"],
          rows: m.assets.map((a) => [a.name, a.share, a.exitYear + Math.round(get(i, "exitDelay")), a.multiple * get(i, "exitHaircut", 1)]),
          units: ["text", "pct", "count", "x"],
        },
      ],
    };
  },
};
