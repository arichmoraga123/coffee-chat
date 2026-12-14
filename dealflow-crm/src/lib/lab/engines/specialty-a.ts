import { irr, moic, priorityWaterfall, safeDiv } from "../finance";
import { n, pct, mx } from "../format";
import type { CaseData, EngineDef, EngineResult, Inputs } from "../types";
import { get, metric, textMetric } from "./common";

/* ───────────── Growth equity ───────────── */

/** ARR bridge for one year. New logos are excluded from both retention metrics. */
export function arrBridge(open: number, churn: number, contraction: number, expansion: number, newLogos: number) {
  const grr = open > 0 ? (open - churn - contraction) / open : null;
  const nrr = open > 0 ? (open - churn - contraction + expansion) / open : null;
  return { grr, nrr, ending: open - churn - contraction + expansion + newLogos };
}

export const growthEngine: EngineDef = {
  id: "growth",
  label: "Growth equity",
  compute(i: Inputs): EngineResult {
    const years = Math.max(1, Math.round(get(i, "years", 5)));
    let arr = get(i, "arr0");
    // Plan ARR ignores the one-off customer shrink. Costs are budgeted on the plan, so revenue a customer takes
    // away falls straight to free cash flow instead of shrinking the cost base with it.
    let planArr = arr;
    let newArr = get(i, "newArr");
    let cash = get(i, "cash0") + get(i, "primary");
    const rows: Record<string, number>[] = [];
    let minCash = cash;
    for (let t = 1; t <= years; t++) {
      const churn = get(i, "churnPct") * arr;
      const contraction = get(i, "contractionPct") * arr + (t === 1 ? get(i, "customerShrink") : 0);
      const expansion = get(i, "expansionPct") * arr;
      const b = arrBridge(arr, churn, contraction, expansion, newArr);
      const margin = get(i, "fcfMargin1") + get(i, "marginStep") * (t - 1);
      const planEnding = planArr * (1 - get(i, "churnPct") - get(i, "contractionPct") + get(i, "expansionPct")) + newArr;
      const costs = ((planArr + planEnding) / 2) * (1 - margin);
      const fcf = (arr + b.ending) / 2 - costs;
      planArr = planEnding;
      cash += fcf;
      minCash = Math.min(minCash, cash);
      rows.push({ t, open: arr, churn, contraction, expansion, newArr, ending: b.ending, grr: b.grr ?? NaN, nrr: b.nrr ?? NaN, fcf, cash, margin, growth: arr > 0 ? b.ending / arr - 1 : NaN });
      arr = b.ending;
      newArr *= 1 + get(i, "newGrowth");
    }
    const sharesPre = get(i, "sharesPre", 100);
    const price = get(i, "preMoney") / sharesPre;
    const primaryShares = price > 0 ? get(i, "primary") / price : 0;
    const secShares = price > 0 ? get(i, "secondary") / (price * (1 - get(i, "secondaryDiscount"))) : 0;
    const post = sharesPre + primaryShares;
    const own = (primaryShares + secShares) / post;
    const exitEquity = rows[rows.length - 1].ending * get(i, "exitMultiple") + rows[rows.length - 1].cash;
    // 1x non-participating preference on the primary dollars only.
    const pref = get(i, "primary");
    const asConv = own * exitEquity;
    const primaryPart = (primaryShares / post) * exitEquity;
    const secPart = (secShares / post) * exitEquity;
    const proceeds = Math.max(pref, primaryPart) + secPart;
    const invested = get(i, "primary") + get(i, "secondary");
    const flows = [-invested, ...Array.from({ length: years - 1 }, () => 0), proceeds];
    const r = irr(flows);
    const y1 = rows[0];
    const ruleOf40 = y1.growth + y1.margin;
    const burnY1 = -Math.min(0, y1.fcf);
    const netNew = y1.ending - y1.open;
    const metrics = [
      metric("grr", "Gross revenue retention", "pct", "Year 1", y1.grr, "(Opening − churn − contraction) ÷ opening", `(${n(y1.open)} − ${n(y1.churn)} − ${n(y1.contraction)}) ÷ ${n(y1.open)} = ${pct(y1.grr)}`, "Excludes expansion and new logos.", "Including new-logo ARR.", ["churnPct", "contractionPct"]),
      metric("nrr", "Net revenue retention", "pct", "Year 1", y1.nrr, "(Opening − churn − contraction + expansion) ÷ opening", `(${n(y1.open)} − ${n(y1.churn)} − ${n(y1.contraction)} + ${n(y1.expansion)}) ÷ ${n(y1.open)} = ${pct(y1.nrr)}`, "Above 100% means the base grows on its own.", "Including new-logo ARR.", ["expansionPct"]),
      metric("endingArr", "Ending ARR", "usd_m", "Year 1", y1.ending, "Opening − churn − contraction + expansion + new logos", `${n(y1.ending)}`, "", "", ["newArr"]),
      metric("ruleOf40", "Rule of 40", "pct", "Year 1", ruleOf40, "ARR growth + FCF margin", `${pct(y1.growth)} + ${pct(y1.margin)}`, "Above 40% is strong for growth stage.", "", []),
      metric("cashEfficiency", "Burn multiple", "x", "Year 1", burnY1 > 0 && netNew > 0 ? burnY1 / netNew : null, "Cash burn ÷ net new ARR", `${n(burnY1)} ÷ ${n(netNew)}`, "Below 1x is efficient.", "", [], burnY1 <= 0 ? "Cash-flow positive: no burn." : "Net new ARR is zero or negative."),
      metric("selfFunding", "Minimum cash balance", "usd_m", "Hold period", minCash, "Lowest year-end cash after primary (costs budgeted on plan ARR)", `${n(minCash)}`, minCash >= 0 ? "Self-funding with this primary." : "Needs more primary or a lower burn.", "Counting secondary dollars as company cash.", ["primary"]),
      metric("ownership", "Fully diluted ownership", "pct", "At close", own, "(Primary shares + secondary shares) ÷ post-money shares", `(${n(primaryShares, 3)} + ${n(secShares, 3)}) ÷ ${n(post, 3)}`, "Secondary buys existing shares: no new cash to the company.", "Adding secondary dollars to post-money.", ["primary", "secondary", "preMoney"]),
      metric("proceeds", "Exit proceeds", "usd_m", `Year ${years}`, proceeds, "Primary: max(1x pref, as-converted) + secondary as-converted", `${n(Math.max(pref, primaryPart))} + ${n(secPart)}`, asConv > pref ? "Converts." : "Preference protects the primary.", "", ["exitMultiple"]),
      metric("moic", "MOIC", "x", "Through exit", moic(flows), "Proceeds ÷ (primary + secondary)", `${n(proceeds)} ÷ ${n(invested)}`, "", "", []),
      metric("irr", "IRR", "pct", "Through exit", r.ok ? r.rate : null, "Annual IRR", flows.map((x) => n(x)).join(", "), "", "", [], r.ok ? undefined : r.message),
    ];
    const col = (k: string) => rows.map((x) => (Number.isFinite(x[k]) ? x[k] : null));
    return {
      metrics,
      schedule: {
        periods: rows.map((x) => `Y${x.t}`),
        rows: [
          { key: "open", label: "Opening ARR", unit: "usd_m", values: col("open") },
          { key: "churn", label: "Churn", unit: "usd_m", values: col("churn").map((x) => (x === null ? null : -x)), indent: 1 },
          { key: "contraction", label: "Contraction", unit: "usd_m", values: col("contraction").map((x) => (x === null ? null : -x)), indent: 1 },
          { key: "expansion", label: "Expansion", unit: "usd_m", values: col("expansion"), indent: 1 },
          { key: "newArr", label: "New logos", unit: "usd_m", values: col("newArr"), indent: 1 },
          { key: "ending", label: "Ending ARR", unit: "usd_m", values: col("ending"), emphasis: true },
          { key: "grr", label: "Gross retention", unit: "pct", values: col("grr") },
          { key: "nrr", label: "Net retention", unit: "pct", values: col("nrr") },
          { key: "fcf", label: "Free cash flow", unit: "usd_m", values: col("fcf") },
          { key: "cash", label: "Cash", unit: "usd_m", values: col("cash"), emphasis: true },
        ],
        chart: [
          { key: "ending", label: "Ending ARR", type: "bar" },
          { key: "cash", label: "Cash", type: "line" },
        ],
      },
      warnings: [...(minCash < 0 ? [`Cash goes negative (${n(minCash)}): the company cannot self-fund with this primary.`] : []), ...(r.ok ? [] : [r.message])],
      reconciliations: [{ label: "ARR bridge reconciles", ok: rows.every((x) => Math.abs(x.open - x.churn - x.contraction + x.expansion + x.newArr - x.ending) < 1e-9), detail: "Opening − churn − contraction + expansion + new = ending" }],
      flows: [{ id: "investor", label: "Investor", values: flows }],
    };
  },
};

/* ───────────── Infrastructure / project finance ───────────── */

/** Sculpted debt service for one period. */
export function sculpt(cfads: number, targetDscr: number, interest: number) {
  const ds = targetDscr > 0 ? cfads / targetDscr : 0;
  return { ds, principal: ds - interest };
}

export const infraEngine: EngineDef = {
  id: "infra",
  label: "Infrastructure",
  compute(i: Inputs): EngineResult {
    const life = Math.max(1, Math.round(get(i, "life", 25)));
    const tenor = Math.min(life, Math.max(1, Math.round(get(i, "tenor", 18))));
    const delayYrs = get(i, "delayMonths") / 12;
    const ppaYears = Math.max(0, get(i, "ppaYears") - (get(i, "delayShortensPpa", 1) > 0.5 ? delayYrs : 0));
    const rate = get(i, "rate");
    const target = get(i, "targetDscr");
    const rows: Record<string, number>[] = [];
    for (let t = 1; t <= life; t++) {
      const gen = get(i, "capacityMw") * 8.76 * get(i, "capacityFactor") * Math.pow(1 - get(i, "degradation"), t - 1); // thousand MWh
      const contractedShare = Math.max(0, Math.min(1, ppaYears - (t - 1)));
      const price = contractedShare * get(i, "ppaPrice") + (1 - contractedShare) * get(i, "merchantPrice");
      const revenue = (gen * price) / 1000; // $M
      const opex = get(i, "opex") * Math.pow(1 + get(i, "opexEsc"), t - 1);
      rows.push({ t, gen, contractedShare, price, revenue, opex, cfads: revenue - opex });
    }
    // Sculpt: debt = PV of CFADS ÷ target DSCR over the tenor, capped at max gearing × cost.
    const cost = get(i, "cost") * (1 + get(i, "delayCostPct") * get(i, "delayMonths"));
    let pvDs = 0;
    for (let t = 1; t <= tenor; t++) pvDs += rows[t - 1].cfads / target / Math.pow(1 + rate, t);
    const gearingCap = get(i, "maxGearing", 0.8) * cost;
    // A signed loan amount (debtRequest) stays fixed when CFADS falls: service is sculpted to the new CFADS shape,
    // scaled so it still repays the loan over the tenor, and DSCR drops below target. Without a request, debt is the capacity.
    const capacity = Math.min(pvDs, gearingCap);
    const debt = get(i, "debtRequest") > 0 ? Math.min(get(i, "debtRequest"), gearingCap) : capacity;
    const scale = pvDs > 0 ? debt / pvDs : 0;
    let bal = debt;
    let minDscr: number | null = null;
    let npvCfads = 0;
    for (let t = 1; t <= life; t++) {
      const r = rows[t - 1];
      const interest = rate * bal;
      const ds = t <= tenor ? (r.cfads / target) * scale : 0;
      const principal = Math.min(bal, Math.max(0, ds - interest));
      bal -= principal;
      r.interest = interest;
      r.ds = t <= tenor ? interest + principal : 0;
      r.principal = principal;
      r.balance = bal;
      r.dscr = r.ds > 0 ? r.cfads / r.ds : NaN;
      r.equity = r.cfads - r.ds;
      if (r.ds > 0) minDscr = minDscr === null ? r.dscr : Math.min(minDscr, r.dscr);
      if (t <= tenor) npvCfads += r.cfads / Math.pow(1 + rate, t);
    }
    const dsra = (get(i, "dsraMonths") / 12) * (rows[0].ds || 0);
    const equity0 = cost - debt + dsra;
    const eqFlows = [-equity0, ...rows.map((r, k) => r.equity + (k === life - 1 ? dsra : 0))];
    const er = irr(eqFlows);
    const llcr = debt > 0 ? npvCfads / debt : null;
    const metrics = [
      metric("debtSize", "Loan amount", "usd_m", "At financial close", debt, "Requested amount (capped at max gearing × cost), or the capacity if none is set", `request ${n(get(i, "debtRequest"))} · capacity ${n(capacity)} → ${n(debt)}`, debt > pvDs + 1e-9 ? "Above coverage capacity: DSCR falls below target." : debt < pvDs - 1e-9 ? "Gearing (or the request) binds, not coverage." : "Coverage binds.", "Sizing on Year 1 CFADS × an annuity factor.", ["targetDscr", "rate"]),
      metric("capacity", "Debt capacity at target DSCR", "usd_m", "At financial close", capacity, "min(PV of CFADS ÷ target DSCR over tenor, max gearing × cost)", `min(${n(pvDs)}, ${n(gearingCap)}) = ${n(capacity)}`, "The most the project can borrow and still meet the target in every year.", "Sizing on Year 1 CFADS × an annuity factor.", ["targetDscr", "rate", "tenor"]),
      metric("ds1", "Year 1 debt service", "usd_m", "Year 1", rows[0].ds, "CFADS ÷ target DSCR (scaled if gearing binds)", `${n(rows[0].cfads)} ÷ ${n(target)} = ${n(rows[0].ds)}`, "", "", ["targetDscr"]),
      metric("principal1", "Year 1 principal", "usd_m", "Year 1", rows[0].principal, "Debt service − interest", `${n(rows[0].ds)} − ${n(rows[0].interest)} = ${n(rows[0].principal)}`, "", "Sculpting interest instead of total service.", []),
      metric("minDscr", "Minimum DSCR", "x", "Over tenor", minDscr, "min CFADS ÷ debt service", `${mx(minDscr, 4)}`, "", "", []),
      metric("llcr", "Loan-life coverage", "x", "At close", llcr, "NPV of CFADS over the loan life ÷ debt", `${n(npvCfads)} ÷ ${n(debt)}`, "", "Discounting at the equity rate.", ["rate"], "No debt."),
      metric("gearing", "Gearing", "pct", "At close", cost > 0 ? debt / cost : null, "Debt ÷ project cost", `${n(debt)} ÷ ${n(cost)}`, "", "", ["cost"]),
      metric("equityIrr", "Equity IRR", "pct", "Project life", er.ok ? er.rate : null, "IRR of −equity (incl. DSRA), CFADS − debt service", eqFlows.slice(0, 4).map((x) => n(x)).join(", ") + "…", "", "", [], er.ok ? undefined : er.message),
      metric("contractedYears", "Contracted years after COD", "years", "From COD", ppaYears, "PPA term − construction delay", `${n(get(i, "ppaYears"))} − ${n(delayYrs, 2)}`, "Delay eats into a PPA with a fixed end date.", "Assuming the PPA term starts at COD.", ["delayMonths"]),
    ];
    const col = (k: string) => rows.map((r) => (Number.isFinite(r[k]) ? r[k] : null));
    return {
      metrics,
      schedule: {
        periods: rows.map((r) => `Y${r.t}`),
        rows: [
          { key: "gen", label: "Generation (k MWh)", unit: "mwh_k", values: col("gen") },
          { key: "price", label: "Blended price ($/MWh)", unit: "usd", values: col("price") },
          { key: "revenue", label: "Revenue", unit: "usd_m", values: col("revenue") },
          { key: "opex", label: "Operating costs", unit: "usd_m", values: col("opex").map((x) => (x === null ? null : -x)) },
          { key: "cfads", label: "CFADS", unit: "usd_m", values: col("cfads"), emphasis: true },
          { key: "interest", label: "Interest", unit: "usd_m", values: col("interest"), indent: 1 },
          { key: "principal", label: "Principal", unit: "usd_m", values: col("principal"), indent: 1 },
          { key: "ds", label: "Debt service", unit: "usd_m", values: col("ds") },
          { key: "dscr", label: "DSCR", unit: "x", values: col("dscr") },
          { key: "balance", label: "Debt balance", unit: "usd_m", values: col("balance"), emphasis: true },
        ],
        chart: [
          { key: "cfads", label: "CFADS", type: "bar" },
          { key: "ds", label: "Debt service", type: "bar" },
          { key: "balance", label: "Debt balance", type: "line" },
        ],
      },
      warnings: [...(minDscr !== null && minDscr < target - 1e-6 ? [`Minimum DSCR ${mx(minDscr)} is below the ${mx(target)} target.`] : []), ...(bal > 1e-6 ? [`${n(bal)} of debt is still outstanding at the end of the tenor.`] : [])],
      reconciliations: [{ label: "Debt fully repaid over tenor", ok: rows[tenor - 1].balance < 1e-6, detail: `Balance after year ${tenor}: ${n(rows[tenor - 1].balance)}` }],
      flows: [{ id: "equity", label: "Equity", values: eqFlows }],
    };
  },
};

/* ───────────── Asset-based lending ───────────── */

/** `pool` marks an aggregate of many small accounts: it is aged like any line but exempt from the single-customer concentration cap. */
export type ArLine = { customer: string; current: number; d31: number; d61: number; d91: number; affiliate?: boolean; pool?: boolean };

export function borrowingBase(i: Inputs, ar: ArLine[], inventory: number) {
  const crossAge = get(i, "crossAge", 0.5);
  const lines = ar.map((l) => {
    const total = l.current + l.d31 + l.d61 + l.d91;
    const crossAged = total > 0 && l.d91 / total > crossAge;
    const ineligible = l.affiliate || crossAged ? total : l.d91;
    return { ...l, total, crossAged, ineligible, eligible: total - ineligible };
  });
  // A large invoice made ineligible comes off the customer that owns it (the largest account in these cases).
  const named = lines.filter((l) => !l.pool);
  const excluded = Math.min(get(i, "excludedInvoice"), (named.length ? named : lines).reduce((m, l) => Math.max(m, l.eligible), 0));
  if (excluded > 0) {
    const top = (named.length ? named : lines).reduce((a, l) => (l.eligible > a.eligible ? l : a));
    top.eligible -= excluded;
    top.ineligible += excluded;
  }
  const gross = lines.reduce((s, l) => s + l.eligible, 0);
  // Concentration: no customer counts above cap × total eligible.
  const cap = get(i, "concentrationCap", 1);
  let conc = 0;
  for (const l of lines) if (!l.pool) conc += Math.max(0, l.eligible - cap * gross);
  const eligibleAr = gross - conc;
  const arAvail = get(i, "arAdvance") * eligibleAr;
  const invAvail = Math.min(get(i, "invAdvance") * inventory, get(i, "invCap") > 0 ? get(i, "invCap") : Infinity);
  const base = arAvail + invAvail - get(i, "reserves");
  const availability = Math.min(base, get(i, "commitment"));
  const remaining = availability - get(i, "drawn");
  return { lines, gross, conc, eligibleAr, arAvail, invAvail, base, availability, remaining, overadvance: Math.max(0, -remaining), excluded };
}

export const ablEngine: EngineDef = {
  id: "abl",
  label: "Asset-based lending",
  compute(i: Inputs, data?: CaseData): EngineResult {
    const ar = (data?.ar as ArLine[]) ?? [];
    const inv = get(i, "inventory", (data?.inventory as number) ?? 0) * (1 - get(i, "invHaircut"));
    const b = borrowingBase(i, ar, inv);
    const totalAr = b.lines.reduce((s, l) => s + l.total, 0);
    const metrics = [
      metric("eligibleAr", "Eligible receivables", "usd_m", "Certificate date", b.eligibleAr, "Total AR − >90 days − cross-aged − affiliates − excluded invoices − concentration excess", `${n(totalAr)} → ${n(b.eligibleAr)}`, "", "Advancing against past-due or affiliate receivables.", ["crossAge", "concentrationCap", "excludedInvoice"]),
      metric("base", "Net borrowing base", "usd_m", "Certificate date", b.base, "AR advance × eligible AR + inventory availability − reserves", `${pct(get(i, "arAdvance"))} × ${n(b.eligibleAr)} + ${n(b.invAvail)} − ${n(get(i, "reserves"))} = ${n(b.base)}`, "", "Forgetting reserves.", ["arAdvance", "invAdvance", "reserves"]),
      metric("availability", "Availability (capped)", "usd_m", "Certificate date", b.availability, "min(borrowing base, commitment)", `min(${n(b.base)}, ${n(get(i, "commitment"))}) = ${n(b.availability)}`, "The line limit caps availability.", "Using the borrowing base above the commitment.", ["commitment"]),
      metric("remaining", "Remaining availability", "usd_m", "After current draws", b.remaining, "Availability − drawn", `${n(b.availability)} − ${n(get(i, "drawn"))} = ${n(b.remaining)}`, b.remaining < 0 ? "Negative: overadvance must be cured." : "Liquidity the borrower can still draw.", "", ["drawn"]),
      metric("overadvance", "Overadvance", "usd_m", "Certificate date", b.overadvance, "max(0, drawn − availability)", `${n(b.overadvance)}`, "Cure by repayment or new collateral.", "", []),
      metric("concExcess", "Concentration excess", "usd_m", "Certificate date", b.conc, "Σ max(0, customer eligible − cap × total eligible)", `${n(b.conc)}`, "", "", ["concentrationCap"]),
      metric("dilution", "Effective advance on total AR", "pct", "Certificate date", safeDiv(b.arAvail, totalAr), "AR availability ÷ total AR", `${n(b.arAvail)} ÷ ${n(totalAr)}`, "", "", []),
    ];
    return {
      metrics,
      schedule: { periods: ["Certificate"], rows: [{ key: "base", label: "Net borrowing base", unit: "usd_m", values: [b.base] }, { key: "availability", label: "Availability", unit: "usd_m", values: [b.availability] }, { key: "drawn", label: "Drawn", unit: "usd_m", values: [get(i, "drawn")] }], chart: [] },
      warnings: b.overadvance > 0 ? [`Overadvance of ${n(b.overadvance)}: the borrower must repay or post collateral.`] : [],
      reconciliations: [{ label: "Eligibility roll-forward", ok: Math.abs(totalAr - b.lines.reduce((s, l) => s + l.ineligible, 0) - b.conc - b.eligibleAr) < 1e-9, detail: "Total − ineligible (incl. excluded invoices) − concentration = eligible" }],
      flows: [],
      tables: [
        {
          id: "bbc",
          title: "Borrowing base certificate",
          columns: ["Customer", "Current", "31–60", "61–90", ">90", "Ineligible", "Eligible", "Reason"],
          rows: b.lines.map((l) => [l.customer, l.current, l.d31, l.d61, l.d91, l.ineligible, l.eligible, l.affiliate ? "Affiliate" : l.crossAged ? "Cross-aged" : l.ineligible > l.d91 + 1e-9 ? "Excluded invoice" : l.d91 ? ">90 days" : ""]),
          units: ["text", "usd_m", "usd_m", "usd_m", "usd_m", "usd_m", "usd_m", "text"],
        },
      ],
    };
  },
};

/* ───────────── Distressed ───────────── */

export type ClaimClass = { id: string; label: string; claim: number; rank: number };

export const distressedEngine: EngineDef = {
  id: "distressed",
  label: "Distressed",
  compute(i: Inputs, data?: CaseData): EngineResult {
    const base = ((data?.claims as ClaimClass[]) ?? []).map((c) => ({ ...c }));
    const nm = get(i, "newMoney");
    const claims = nm > 0 ? [{ id: "dip", label: "New money facility", claim: nm, rank: get(i, "priming") > 0.5 ? 100 : 15 }, ...base] : base;
    claims.sort((a, b) => b.rank - a.rank);
    const run = (value: number) => priorityWaterfall(value - get(i, "adminCosts"), claims);
    const reorg = run(get(i, "reorgEv") + nm * get(i, "newMoneyValue", 0));
    const liq = run(get(i, "liquidationValue"));
    const fulcrum = reorg.rows.find((r) => r.paid < r.claim - 1e-9 && r.paid > 1e-9) ?? reorg.rows.find((r) => r.paid < r.claim - 1e-9);
    const targetId = (data?.target as string[] | undefined)?.[Math.round(get(i, "targetClass"))] ?? fulcrum?.id;
    const target = reorg.rows.find((r) => r.id === targetId);
    const targetLiq = liq.rows.find((r) => r.id === targetId);
    const face = get(i, "ourFace");
    const cost = get(i, "pricePaid") * face;
    const recReorg = target?.recoveryPct ?? 0;
    const recLiq = targetLiq?.recoveryPct ?? 0;
    const yrs = Math.max(1, Math.round(get(i, "exitYears", 2)));
    const flows = [-cost, ...Array.from({ length: yrs - 1 }, () => 0), recReorg * face];
    const r = irr(flows);
    // Fulcrum holders take the plan equity; our share of it:
    const ownership = fulcrum && target && fulcrum.id === target.id && fulcrum.claim > 0 ? (face / fulcrum.claim) * get(i, "equityToFulcrum", 1) : null;
    const metrics = [
      textMetric("fulcrum", "Fulcrum security", "Plan value", fulcrum?.label ?? "None (all paid)", "First class not paid in full", "The fulcrum takes the reorganized equity.", "Buying a class that is either fully covered or out of the money and calling it the fulcrum."),
      metric("recoveryReorg", "Recovery: our class (reorg)", "cents", "Plan value", recReorg, "Value allocated ÷ class claim", target ? `${n(target.paid)} ÷ ${n(target.claim)}` : "", "", "Using pro rata instead of strict priority.", ["reorgEv"]),
      metric("recoveryLiq", "Recovery: our class (liquidation)", "cents", "Liquidation", recLiq, "Value allocated ÷ class claim", targetLiq ? `${n(targetLiq.paid)} ÷ ${n(targetLiq.claim)}` : "", "The floor if the plan fails.", "", ["liquidationValue"]),
      metric("moic", "MOIC on our purchase", "x", `Year ${yrs}`, cost > 0 ? (recReorg * face) / cost : null, "Recovery × face ÷ (price × face)", `${pct(recReorg)} × ${n(face)} ÷ ${n(cost)}`, "", "Comparing recovery cents to face instead of to price paid.", ["pricePaid"]),
      metric("irr", "IRR on our purchase", "pct", `Year ${yrs}`, r.ok ? r.rate : null, "Annual IRR", flows.map((x) => n(x)).join(", "), "", "", ["exitYears"], r.ok ? undefined : r.message),
      metric("liqMoic", "MOIC if liquidated", "x", "Liquidation", cost > 0 ? (recLiq * face) / cost : null, "Liquidation recovery ÷ cost", `${n(recLiq * face)} ÷ ${n(cost)}`, "", "", []),
      metric("ownership", "Our plan equity ownership", "pct", "Emergence", ownership, "Our face ÷ fulcrum claim × equity allocated to the fulcrum", ownership !== null ? `${n(face)} ÷ ${n(fulcrum?.claim)}` : "", "", "", [], "Our class is not the fulcrum."),
      metric("equityRecovery", "Old equity recovery", "usd_m", "Plan value", reorg.residual, "Value left after all claims", `${n(reorg.residual)}`, "Strict priority: equity gets only what is left.", "", []),
    ];
    const tbl = (w: ReturnType<typeof run>, title: string, id: string) => ({
      id,
      title,
      columns: ["Class", "Claim", "Recovery", "Cents per $"],
      rows: [...w.rows.map((x) => [x.label, x.claim, x.paid, x.recoveryPct] as (string | number | null)[]), ["Equity", null, w.residual, null]],
      units: ["text", "usd_m", "usd_m", "cents"] as ("text" | "usd_m" | "cents")[],
    });
    return {
      metrics,
      schedule: { periods: reorg.rows.map((x) => x.label), rows: [{ key: "claim", label: "Claim", unit: "usd_m", values: reorg.rows.map((x) => x.claim) }, { key: "paid", label: "Reorg recovery", unit: "usd_m", values: reorg.rows.map((x) => x.paid), emphasis: true }, { key: "liq", label: "Liquidation recovery", unit: "usd_m", values: liq.rows.map((x) => x.paid) }], chart: [{ key: "paid", label: "Reorg recovery", type: "bar" }, { key: "liq", label: "Liquidation recovery", type: "bar" }] },
      warnings: nm > 0 && get(i, "priming") > 0.5 ? ["The new money facility primes existing liens: every class below it recovers less."] : [],
      reconciliations: [{ label: "Waterfall reconciles to distributable value", ok: Math.abs(reorg.rows.reduce((s, x) => s + x.paid, 0) + reorg.residual - Math.max(0, get(i, "reorgEv") + nm * get(i, "newMoneyValue", 0) - get(i, "adminCosts"))) < 1e-9, detail: "Σ recoveries + equity = value after admin costs" }],
      flows: [{ id: "us", label: "Our position", values: flows }],
      tables: [tbl(reorg, "Reorganization waterfall", "reorg"), tbl(liq, "Liquidation waterfall", "liq")],
    };
  },
};
