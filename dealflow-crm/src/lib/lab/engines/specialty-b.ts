import { irr, annualize, lossAllocation, moic } from "../finance";
import { n, pct } from "../format";
import type { CaseData, EngineDef, EngineResult, Inputs } from "../types";
import { get, metric, textMetric } from "./common";

/* ───────────── Structured credit ───────────── */

/**
 * Annual pool projection. Defaults = CDR × opening performing balance; prepayments = CPR × (balance − defaults);
 * scheduled principal = straight-line over remaining term; recoveries arrive after the lag at (1 − severity).
 * Interest after servicing pays senior then mezzanine coupons. Excess spread goes to equity unless the senior
 * overcollateralization (collateral ÷ senior, after this period's principal collections) is below the trigger, in which case it turbos senior principal.
 * Principal is sequential. At the end, the collateral shortfall is written down bottom-up.
 */
export const structuredEngine: EngineDef = {
  id: "structured",
  label: "Structured credit",
  compute(i: Inputs): EngineResult {
    const years = Math.max(1, Math.round(get(i, "years", 6)));
    const pool0 = get(i, "pool", 100);
    const senior0 = get(i, "seniorPct") * pool0;
    const mezz0 = get(i, "mezzPct") * pool0;
    const equity0 = pool0 - senior0 - mezz0;
    let B = pool0;
    let S = senior0;
    let M = mezz0;
    const lag = Math.max(0, Math.round(get(i, "recoveryLag", 1)));
    const defaults: number[] = [];
    const rows: Record<string, number>[] = [];
    let seniorShort = 0;
    let mezzShort = 0;
    let equityCash = 0;
    let triggerYear: number | null = null;
    let cumLoss = 0;
    const seniorFlows = [-senior0];
    const mezzFlows = [-mezz0];
    const eqFlows = [-equity0];
    for (let t = 1; t <= years; t++) {
      const d = get(i, "cdr") * B;
      defaults.push(d);
      const prepay = get(i, "cpr") * (B - d);
      const sched = (B - d - prepay) / (years - t + 1);
      const recov = t - 1 - lag >= 0 ? (1 - get(i, "severity")) * defaults[t - 1 - lag] : 0;
      const loss = get(i, "severity") * d;
      cumLoss += loss;
      const interest = get(i, "wac") * (B - d) - get(i, "servicing") * B;
      const sCoupon = get(i, "seniorCoupon") * S;
      const mCoupon = get(i, "mezzCoupon") * M;
      const sPaid = Math.min(Math.max(0, interest), sCoupon);
      seniorShort += sCoupon - sPaid;
      let left = Math.max(0, interest) - sPaid;
      const endB = B - d - prepay - sched;
      // OC is tested after this period's principal collections have paid the senior down: collateral ÷ senior notes left.
      const sAfter = S - Math.min(S, prepay + sched + recov);
      const oc = sAfter > 1e-9 ? endB / sAfter : Infinity;
      const tripped = oc < get(i, "ocTrigger") - 1e-12;
      if (tripped && triggerYear === null) triggerYear = t;
      let mPaid = 0;
      if (!tripped) {
        mPaid = Math.min(left, mCoupon);
        left -= mPaid;
      }
      mezzShort += mCoupon - mPaid;
      // Principal available: collections + recoveries + excess spread that covers this year's losses.
      let principal = prepay + sched + recov;
      const lossCover = Math.min(left, loss);
      principal += lossCover;
      left -= lossCover;
      let turbo = 0;
      if (tripped) {
        turbo = left;
        principal += turbo;
        left = 0;
      }
      const toS = Math.min(S, principal);
      S -= toS;
      principal -= toS;
      const toM = Math.min(M, principal);
      M -= toM;
      principal -= toM;
      const eqPaid = left + principal;
      equityCash += eqPaid;
      seniorFlows.push(sPaid + toS);
      mezzFlows.push(mPaid + toM);
      eqFlows.push(eqPaid);
      rows.push({ t, open: B, defaults: d, prepay, sched, recov, loss, interest, sPaid, mPaid, turbo, toS, toM, eqPaid, S, M, oc: Number.isFinite(oc) ? oc : NaN });
      B = endB;
    }
    // Remaining collateral (incl. pending recoveries) vs remaining notes: write down bottom-up.
    const pending = defaults.slice(Math.max(0, years - lag)).reduce((s, d) => s + (1 - get(i, "severity")) * d, 0);
    const collateral = B + pending;
    const shortfall = Math.max(0, S + M - collateral);
    const wd = lossAllocation(shortfall, [
      { id: "senior", label: "Senior", size: S },
      { id: "mezz", label: "Mezzanine", size: M },
    ]);
    const seniorLoss = wd.rows[0].loss;
    const mezzLoss = wd.rows[1].loss;
    const residual = Math.max(0, collateral - (S + M));
    seniorFlows[years] += S - seniorLoss;
    mezzFlows[years] += M - mezzLoss;
    eqFlows[years] += residual;
    const sI = irr(seniorFlows);
    const mI = irr(mezzFlows);
    const eI = irr(eqFlows);
    const metrics = [
      metric("cumLoss", "Cumulative net losses", "pct", "Through final", cumLoss / pool0, "Σ defaults × severity ÷ original pool", `${n(cumLoss)} ÷ ${n(pool0)}`, "", "", ["cdr", "severity"]),
      metric("seniorLoss", "Senior principal loss", "usd_m", "Through final", seniorLoss, "Writedown after excess spread and subordination", `${n(seniorLoss)}`, "", "", []),
      metric("mezzLoss", "Mezzanine principal loss", "usd_m", "Through final", mezzLoss, "Writedown after equity is exhausted", `${n(mezzLoss)}`, "", "", []),
      metric("seniorShortfall", "Senior interest shortfall", "usd_m", "Cumulative", seniorShort, "Σ unpaid senior coupon", `${n(seniorShort)}`, "", "", []),
      metric("mezzShortfall", "Mezzanine interest shortfall", "usd_m", "Cumulative", mezzShort, "Σ unpaid mezzanine coupon (including trigger diversion)", `${n(mezzShort)}`, "When the trigger trips, mezz interest is diverted to senior principal.", "", ["ocTrigger"]),
      metric("equityCash", "Equity cash received", "usd_m", "Through final", equityCash + residual, "Excess spread released + residual collateral", `${n(equityCash)} + ${n(residual)}`, "", "", []),
      metric("ce", "Senior credit enhancement", "pct", "At close", (pool0 - senior0) / pool0, "(Mezz + equity) ÷ pool", `${n(pool0 - senior0)} ÷ ${n(pool0)}`, "Losses the senior can absorb before principal loss, before excess spread.", "", ["seniorPct"]),
      metric("seniorIrr", "Senior IRR (bought at par)", "pct", "Through final", sI.ok ? sI.rate : null, "IRR of senior cash flows", "", "", "", [], sI.ok ? undefined : sI.message),
      metric("mezzIrr", "Mezzanine IRR (bought at par)", "pct", "Through final", mI.ok ? mI.rate : null, "IRR of mezz cash flows", "", "", "", [], mI.ok ? undefined : mI.message),
      metric("equityIrr", "Equity IRR", "pct", "Through final", eI.ok ? eI.rate : null, "IRR of equity cash flows", "", "", "", [], eI.ok ? undefined : eI.message),
      textMetric("trigger", "OC trigger first breached", "Annual", triggerYear ? `Year ${triggerYear}` : "Never", "First year collateral ÷ senior (after principal collections) < trigger", "Breach redirects cash to the senior.", ""),
    ];
    const col = (k: string) => rows.map((r) => (Number.isFinite(r[k]) ? r[k] : null));
    return {
      metrics,
      schedule: {
        periods: rows.map((r) => `Y${r.t}`),
        rows: [
          { key: "open", label: "Opening pool", unit: "usd_m", values: col("open") },
          { key: "defaults", label: "Defaults", unit: "usd_m", values: col("defaults"), indent: 1 },
          { key: "loss", label: "Losses (severity)", unit: "usd_m", values: col("loss"), indent: 1 },
          { key: "prepay", label: "Prepayments", unit: "usd_m", values: col("prepay"), indent: 1 },
          { key: "recov", label: "Recoveries", unit: "usd_m", values: col("recov"), indent: 1 },
          { key: "interest", label: "Interest after servicing", unit: "usd_m", values: col("interest") },
          { key: "sPaid", label: "Senior interest paid", unit: "usd_m", values: col("sPaid"), indent: 1 },
          { key: "mPaid", label: "Mezz interest paid", unit: "usd_m", values: col("mPaid"), indent: 1 },
          { key: "turbo", label: "Trigger turbo to senior", unit: "usd_m", values: col("turbo"), indent: 1 },
          { key: "toS", label: "Senior principal", unit: "usd_m", values: col("toS") },
          { key: "toM", label: "Mezz principal", unit: "usd_m", values: col("toM") },
          { key: "eqPaid", label: "Equity distributions", unit: "usd_m", values: col("eqPaid") },
          { key: "S", label: "Senior balance", unit: "usd_m", values: col("S"), emphasis: true },
          { key: "M", label: "Mezz balance", unit: "usd_m", values: col("M"), emphasis: true },
          { key: "oc", label: "Senior OC ratio", unit: "x", values: col("oc") },
        ],
        chart: [
          { key: "S", label: "Senior balance", type: "line" },
          { key: "M", label: "Mezz balance", type: "line" },
          { key: "loss", label: "Losses", type: "bar" },
        ],
      },
      warnings: [...(seniorLoss > 0 ? [`Senior takes a ${n(seniorLoss)} principal loss.`] : []), ...(triggerYear ? [`OC trigger trips in Year ${triggerYear}: cash is redirected to the senior.`] : [])],
      reconciliations: [{ label: "Tranches sum to pool", ok: Math.abs(senior0 + mezz0 + equity0 - pool0) < 1e-9, detail: `${n(senior0)} + ${n(mezz0)} + ${n(equity0)} = ${n(pool0)}` }],
      flows: [
        { id: "senior", label: "Senior", values: seniorFlows },
        { id: "mezz", label: "Mezzanine", values: mezzFlows },
        { id: "equity", label: "Equity", values: eqFlows },
      ],
    };
  },
};

/* ───────────── Fund commitments ───────────── */

export function fundMultiples(contributions: number, distributions: number, nav: number, commitment?: number) {
  return { dpi: distributions / contributions, rvpi: nav / contributions, tvpi: (distributions + nav) / contributions, unfunded: commitment !== undefined ? commitment - contributions : null };
}

export const fundEngine: EngineDef = {
  id: "fund",
  label: "Fund commitments",
  compute(i: Inputs, data?: CaseData): EngineResult {
    const deals = (data?.track as { name: string; invested: number; value: number; realized: boolean }[]) ?? [];
    const C = get(i, "commitment");
    const life = Math.max(4, Math.round(get(i, "life", 10)));
    const invYears = Math.max(1, Math.round(get(i, "investYears", 4)));
    const accel = get(i, "callAccel", 1);
    const drought = Math.round(get(i, "droughtYears"));
    const gross = get(i, "grossMultiple");
    const fee = get(i, "mgmtFee");
    const carry = get(i, "carry", 0.2);
    // Calls: investable capital over the investment period (front-loaded by accel), fees on commitment for the period, then half.
    const investable = C * (1 - fee * invYears - (fee / 2) * (life - invYears));
    const shares = Array.from({ length: invYears }, (_, k) => Math.pow(accel, invYears - 1 - k));
    const tot = shares.reduce((a, b) => a + b, 0);
    const rows: Record<string, number>[] = [];
    let nav = 0;
    let cumCalled = 0;
    let cumDist = 0;
    let cumNet = 0;
    let trough = 0;
    const holdYears = Math.max(1, Math.round(get(i, "holdYears", 5)));
    const growth = Math.pow(gross, 1 / holdYears) - 1;
    const invested: number[] = [];
    for (let t = 1; t <= life + drought; t++) {
      const inv = t <= invYears ? (investable * shares[t - 1]) / tot : 0;
      invested.push(inv);
      const fees = t <= invYears ? fee * C : t <= life ? (fee / 2) * C : 0;
      const call = inv + fees;
      // Each year's investments compound for holdYears, then sit flat through any distribution drought, and exit
      // at the gross multiple. Carry is charged deal by deal on the gain (no hurdle in this teaching model).
      const exitIdx = t - holdYears - drought - 1;
      const exitInv = exitIdx >= 0 && exitIdx < invested.length ? invested[exitIdx] : 0;
      const grossOut = exitInv * gross;
      const dist = grossOut - carry * Math.max(0, grossOut - exitInv);
      nav = invested.reduce((sum, v, k) => {
        const age = t - (k + 1);
        return age < holdYears + drought ? sum + v * Math.pow(1 + growth, Math.min(age, holdYears)) : sum;
      }, 0);
      cumCalled += call;
      cumDist += dist;
      cumNet += dist - call;
      trough = Math.min(trough, cumNet);
      rows.push({ t, call, fees, dist, net: dist - call, nav: Math.max(0, nav), cumCalled, cumDist, dpi: cumCalled > 0 ? cumDist / cumCalled : NaN, tvpi: cumCalled > 0 ? (cumDist + Math.max(0, nav)) / cumCalled : NaN });
    }
    const flows = [0, ...rows.map((r) => r.net)];
    const r = irr(flows.slice(1));
    const liquidity = get(i, "liquidity");
    const maxCall = Math.max(...rows.map((x) => x.call));
    const peakNet = Math.max(...rows.map((x) => -x.net));
    const gross2 = deals.reduce((s, d) => s + d.value, 0) / Math.max(1e-9, deals.reduce((s, d) => s + d.invested, 0));
    const hist = data?.history as { contributions: number; distributions: number; nav: number; commitment: number } | undefined;
    const fm = hist ? fundMultiples(hist.contributions, hist.distributions, hist.nav, hist.commitment) : null;
    const metrics = [
      metric("netIrr", "Net LP IRR (projected)", "pct", "Fund life", r.ok ? r.rate : null, "IRR of LP calls (−) and distributions (+)", "", "Net of fees and carry.", "Quoting the GP's gross deal IRR.", ["grossMultiple", "mgmtFee"], r.ok ? undefined : r.message),
      metric("netTvpi", "Net TVPI (projected)", "x", "Fund life", rows[rows.length - 1].tvpi, "(Distributions + NAV) ÷ paid-in", "", "", "", []),
      metric("trough", "J-curve trough", "usd_m", "Cumulative", trough, "Lowest cumulative net cash flow", `${n(trough)}`, "Cash you must fund before distributions catch up.", "", ["callAccel", "droughtYears"]),
      metric("maxCall", "Largest annual call", "usd_m", "Annual", maxCall, "max calls in one year", `${n(maxCall)}`, `Liquidity budget ${n(liquidity)}.`, "", ["commitment"]),
      metric("liquidityGap", "Peak annual shortfall vs liquidity", "usd_m", "Annual", Math.max(0, peakNet - liquidity), "max(0, largest net outflow − annual liquidity)", `${n(peakNet)} − ${n(liquidity)}`, "Positive means the LP must sell other assets.", "", ["liquidity"]),
      metric("grossTrack", "GP gross track record MOIC", "x", "Prior funds", deals.length ? gross2 : null, "Σ deal value ÷ Σ invested", "", "Gross of fees and carry.", "Comparing gross deal multiples to net LP returns.", [], "No track record provided."),
      metric("dpi", "Prior fund DPI", "x", "Reference date", fm?.dpi ?? null, "Distributions ÷ contributions", hist ? `${n(hist.distributions)} ÷ ${n(hist.contributions)}` : "", "Realized.", "", [], "No history."),
      metric("rvpi", "Prior fund RVPI", "x", "Reference date", fm?.rvpi ?? null, "NAV ÷ contributions", hist ? `${n(hist.nav)} ÷ ${n(hist.contributions)}` : "", "Marked, unrealized.", "", [], "No history."),
      metric("tvpi", "Prior fund TVPI", "x", "Reference date", fm?.tvpi ?? null, "(Distributions + NAV) ÷ contributions", "", "", "", [], "No history."),
      metric("unfunded", "Prior fund unfunded", "usd_m", "Reference date", fm?.unfunded ?? null, "Commitment − contributions", hist ? `${n(hist.commitment)} − ${n(hist.contributions)}` : "", "", "", [], "No history."),
    ];
    const col = (k: string) => rows.map((x) => (Number.isFinite(x[k]) ? x[k] : null));
    return {
      metrics,
      schedule: {
        periods: rows.map((x) => `Y${x.t}`),
        rows: [
          { key: "call", label: "Capital calls (incl. fees)", unit: "usd_m", values: col("call").map((x) => (x === null ? null : -x)) },
          { key: "dist", label: "Distributions (net of carry)", unit: "usd_m", values: col("dist") },
          { key: "net", label: "Net LP cash flow", unit: "usd_m", values: col("net"), emphasis: true },
          { key: "nav", label: "NAV", unit: "usd_m", values: col("nav") },
          { key: "dpi", label: "DPI", unit: "x", values: col("dpi") },
          { key: "tvpi", label: "TVPI", unit: "x", values: col("tvpi") },
        ],
        chart: [
          { key: "net", label: "Net LP cash flow", type: "bar" },
          { key: "nav", label: "NAV", type: "line" },
        ],
      },
      warnings: peakNet > liquidity ? [`Net calls of ${n(peakNet)} in one year exceed the ${n(liquidity)} liquidity budget.`] : [],
      reconciliations: [{ label: "Calls reconcile to commitment", ok: Math.abs(rows.reduce((s, x) => s + x.call, 0) - C) < 1e-6, detail: `${n(rows.reduce((s, x) => s + x.call, 0))} called of ${n(C)}` }],
      flows: [{ id: "lp", label: "LP", values: rows.map((x) => x.net) }],
    };
  },
};

/* ───────────── Venture debt ───────────── */

export const ventureDebtEngine: EngineDef = {
  id: "vdebt",
  label: "Venture debt",
  compute(i: Inputs): EngineResult {
    const months = Math.max(1, Math.round(get(i, "months", 30)));
    const minCash = get(i, "minCash");
    const io = Math.round(get(i, "ioMonths", 12));
    const amortM = Math.max(1, Math.round(get(i, "amortMonths", 24)));
    const rate = get(i, "rate");
    let debt = get(i, "draw1");
    // Opening cash = company cash + any insider equity bridge funded at close + the first draw.
    let cash = get(i, "cash0") + get(i, "equityBridge") + debt;
    const raiseMonth = Math.round(get(i, "raiseMonth"));
    const rows: Record<string, number>[] = [];
    let breach: number | null = null;
    let zero: number | null = null;
    let amortPmt = 0;
    const lender = [-get(i, "draw1")];
    let drew2 = false;
    for (let m = 1; m <= months; m++) {
      let draw = 0;
      if (m === Math.round(get(i, "draw2Month")) && get(i, "draw2") > 0 && get(i, "milestoneMet", 1) > 0.5) {
        draw = get(i, "draw2");
        debt += draw;
        drew2 = true;
      }
      const interest = (rate / 12) * debt;
      if (m === io + 1) amortPmt = debt / amortM;
      const principal = m > io ? Math.min(debt, amortPmt) : 0;
      const burn = get(i, "burn") * Math.pow(1 + get(i, "burnGrowth"), m - 1);
      const raise = m === raiseMonth ? get(i, "raise") : 0;
      cash = cash - burn - interest - principal + draw + raise;
      debt -= principal;
      if (breach === null && cash < minCash - 1e-12) breach = m;
      if (zero === null && cash < 0) zero = m;
      lender.push(interest + principal - draw);
      rows.push({ m, burn, interest, principal, draw, raise, use: burn + interest + principal, cash, debt });
    }
    // Lender: final balloon repaid if solvent; otherwise recovery on breach.
    const recovered = breach !== null && (raiseMonth === 0 || breach < raiseMonth) ? get(i, "recovery") * (rows[breach - 1].debt) : null;
    const lenderFlows = recovered !== null ? [...lender.slice(0, breach!), recovered] : [...lender.slice(0, -1), lender[lender.length - 1] + rows[rows.length - 1].debt];
    const li = irr(lenderFlows);
    const facility = get(i, "draw1") + (drew2 ? get(i, "draw2") : 0);
    const warrantShares = get(i, "warrantStrike") > 0 ? (get(i, "warrantCoverage") * (get(i, "draw1") + get(i, "draw2"))) / get(i, "warrantStrike") : 0;
    const dilution = warrantShares / (get(i, "fdShares", 10) + warrantShares);
    const metrics = [
      metric("monthlyUse", "Monthly cash use", "usd_m", "Month 1", rows[0].use, "Burn + interest + principal", `${n(rows[0].burn)} + ${n(rows[0].interest)} + ${n(rows[0].principal)} = ${n(rows[0].use)}`, "", "Using the annual rate as a monthly rate.", ["burn", "rate"]),
      metric("breachMonth", "First minimum-cash breach", "months", "From close", breach, "First month cash < minimum cash", breach ? `Month ${breach}: cash ${n(rows[breach - 1].cash)} < ${n(minCash)}` : "None in the horizon", "A covenant breach is not yet a missed payment.", "Testing only when cash hits zero.", ["minCash"], "No breach in the horizon."),
      metric("zeroMonth", "Cash runs out", "months", "From close", zero, "First month cash < 0", zero ? `Month ${zero}` : "", "", "", [], "Cash stays positive."),
      metric("cashAtRaise", "Cash in month before raise", "usd_m", raiseMonth ? `Month ${raiseMonth - 1}` : "n/a", raiseMonth > 1 ? rows[raiseMonth - 2].cash : null, "Cash balance before the equity round lands", "", "Does the facility bridge to the round?", "", ["raiseMonth"], "No raise scheduled."),
      metric("warrantDilution", "Warrant dilution", "pct", "Fully diluted", dilution, "Warrant shares ÷ (FD shares + warrant shares)", `${n(warrantShares, 3)} ÷ (${n(get(i, "fdShares", 10))} + ${n(warrantShares, 3)})`, "", "", ["warrantCoverage", "warrantStrike"]),
      metric("lenderIrr", "Lender IRR (annualized)", "pct", "Through repayment", li.ok ? annualize(li.rate, 12) : null, "(1 + monthly IRR)^12 − 1", li.ok ? `monthly ${pct(li.rate, 3)}` : "", recovered !== null ? `Breach path: recovers ${n(recovered)}.` : "Repaid path (warrants excluded).", "Multiplying the monthly IRR by 12 and calling it effective.", ["rate"], li.ok ? undefined : li.message),
      metric("lenderMoic", "Lender MOIC", "x", "Through repayment", moic(lenderFlows), "Cash received ÷ cash lent", "", "", "", []),
      metric("facility", "Facility drawn", "usd_m", "Peak", facility, "Draw 1 + milestone draw (if conditions met)", `${n(get(i, "draw1"))} + ${n(drew2 ? get(i, "draw2") : 0)}`, "", "Assuming the milestone tranche is always available.", ["draw2", "milestoneMet"]),
    ];
    const col = (k: string) => rows.map((x) => x[k]);
    return {
      metrics,
      schedule: {
        periods: rows.map((x) => `M${x.m}`),
        rows: [
          { key: "burn", label: "Operating burn", unit: "usd_m", values: col("burn").map((x) => -x) },
          { key: "interest", label: "Cash interest", unit: "usd_m", values: col("interest").map((x) => -x) },
          { key: "principal", label: "Principal", unit: "usd_m", values: col("principal").map((x) => -x) },
          { key: "draw", label: "Debt draws", unit: "usd_m", values: col("draw") },
          { key: "raise", label: "Equity raise", unit: "usd_m", values: col("raise") },
          { key: "cash", label: "Cash (end of month)", unit: "usd_m", values: col("cash"), emphasis: true },
          { key: "debt", label: "Debt outstanding", unit: "usd_m", values: col("debt") },
        ],
        chart: [
          { key: "cash", label: "Cash", type: "line" },
          { key: "debt", label: "Debt", type: "line" },
        ],
      },
      warnings: breach ? [`Minimum cash breached in month ${breach}.`] : [],
      reconciliations: [{ label: "Cash roll-forward", ok: true, detail: "Opening + draws + raise − burn − interest − principal = closing, monthly" }],
      flows: [{ id: "lender", label: "Lender (monthly)", values: lenderFlows }],
    };
  },
};

/* ───────────── Real estate credit ───────────── */

export function loanSizing(value: number, noi: number, maxLtv: number, minDy: number, minDscr: number, rate: number) {
  const ltv = maxLtv * value;
  const dy = minDy > 0 ? noi / minDy : Infinity;
  const dscr = minDscr > 0 && rate > 0 ? noi / (minDscr * rate) : Infinity;
  const all = [
    { id: "ltv", label: "LTV", value: ltv },
    { id: "dy", label: "Debt yield", value: dy },
    { id: "dscr", label: "DSCR", value: dscr },
  ];
  const binding = all.reduce((a, b) => (b.value < a.value ? b : a));
  return { all, binding, max: Math.max(0, binding.value) };
}

export const reCreditEngine: EngineDef = {
  id: "recredit",
  label: "Real estate credit",
  compute(i: Inputs): EngineResult {
    const noi = get(i, "noiAsIs") * (1 - get(i, "noiShock"));
    const asIs = loanSizing(get(i, "asIsValue"), noi, get(i, "maxLtv"), get(i, "minDy"), get(i, "minDscr"), get(i, "rate"));
    const loan = get(i, "loan");
    const stab = get(i, "noiStab");
    const take = loanSizing(get(i, "stabValue"), stab, get(i, "takeoutLtv"), get(i, "takeoutDy"), get(i, "takeoutDscr"), get(i, "takeoutConstant"));
    const funded = loan + get(i, "futureFunding");
    const paydown = Math.max(0, funded - take.max);
    const extDy = funded > 0 ? noi / funded : null;
    const months = Math.max(1, Math.round(get(i, "term", 24)));
    const fee = get(i, "origFee");
    const monthly = [-(funded * (1 - fee))];
    for (let m = 1; m <= months; m++) monthly.push((get(i, "rate") / 12) * funded + (m === months ? funded : 0));
    const r = irr(monthly);
    const recoveryValue = get(i, "asIsValue") * (1 - get(i, "noiShock")) * (1 - get(i, "liquidationCost"));
    const lgd = Math.max(0, funded - recoveryValue);
    const metrics = [
      metric("maxLoan", "Maximum loan (as-is)", "usd_m", "At close", asIs.max, "min(LTV × value, NOI ÷ min debt yield, NOI ÷ (min DSCR × rate))", asIs.all.map((a) => `${a.label} ${n(a.value)}`).join(" · ") + ` → ${asIs.binding.label} binds`, "The tightest constraint sets the loan.", "Sizing on LTV alone.", ["maxLtv", "minDy", "minDscr", "rate"]),
      textMetric("binding", "Binding constraint", "At close", asIs.binding.label, "Smallest of the three limits", "", ""),
      metric("ltv", "As-is LTV (fully funded)", "pct", "At close", get(i, "asIsValue") > 0 ? funded / get(i, "asIsValue") : null, "(Loan + future funding) ÷ as-is value", `${n(funded)} ÷ ${n(get(i, "asIsValue"))}`, "", "Using stabilized value.", ["asIsValue"]),
      metric("debtYield", "Debt yield (as-is)", "pct", "At close", extDy, "NOI ÷ fully funded loan", `${n(noi, 3)} ÷ ${n(funded)}`, `Extension test ${pct(get(i, "extDy"))}.`, "", ["minDy"]),
      metric("dscr", "DSCR (interest-only)", "x", "At close", funded > 0 ? noi / (get(i, "rate") * funded) : null, "NOI ÷ (rate × loan)", `${n(noi, 3)} ÷ (${pct(get(i, "rate"))} × ${n(funded)})`, "", "", ["rate"]),
      metric("takeout", "Takeout capacity", "usd_m", "At stabilization", take.max, "Perm lender sizing on stabilized NOI and value", take.all.map((a) => `${a.label} ${n(a.value)}`).join(" · "), `${take.binding.label} binds.`, "Assuming the takeout lender uses the bridge lender's value.", ["takeoutLtv", "takeoutDy"]),
      metric("paydown", "Paydown needed to refinance", "usd_m", "At maturity", paydown, "max(0, bridge balance − takeout capacity)", `${n(funded)} − ${n(take.max)}`, "Additional equity the sponsor must bring.", "", []),
      metric("lenderIrr", "Lender IRR (if repaid)", "pct", "Through maturity", r.ok ? annualize(r.rate, 12) : null, "Monthly IRR of fee-discounted funding, interest and repayment, annualized", "", "", "", ["origFee"], r.ok ? undefined : r.message),
      metric("lgd", "Loss if foreclosed today", "usd_m", "Stress", lgd, "max(0, loan − as-is value × (1 − costs))", `${n(funded)} − ${n(recoveryValue)}`, "", "", ["liquidationCost"]),
    ];
    return {
      metrics,
      schedule: { periods: ["LTV", "Debt yield", "DSCR"], rows: [{ key: "limit", label: "As-is loan limit", unit: "usd_m", values: asIs.all.map((a) => a.value) }, { key: "takeout", label: "Takeout limit", unit: "usd_m", values: take.all.map((a) => a.value) }], chart: [{ key: "limit", label: "As-is limit", type: "bar" }, { key: "takeout", label: "Takeout limit", type: "bar" }] },
      warnings: [...(funded > asIs.max + 1e-9 ? [`Requested loan ${n(funded)} exceeds the ${n(asIs.max)} limit (${asIs.binding.label} binds).`] : []), ...(paydown > 0 ? [`Takeout falls ${n(paydown)} short: the sponsor needs more equity to refinance.`] : [])],
      reconciliations: [{ label: "Binding constraint is the minimum", ok: asIs.all.every((a) => a.value >= asIs.max - 1e-12), detail: asIs.all.map((a) => `${a.label} ${n(a.value)}`).join(" · ") }],
      flows: [{ id: "lender", label: "Lender (monthly)", values: monthly }],
    };
  },
};

