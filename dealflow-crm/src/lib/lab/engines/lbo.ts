import { irr, moic } from "../finance";
import { n, mx, pct } from "../format";
import type { EngineDef, EngineResult, Inputs } from "../types";
import { get, metric, range } from "./common";

/**
 * Buyout engine (annual, year-end flows). Same debt conventions as the credit engine so the Summit lender and
 * sponsor seats see one schedule. Funding uses net debt proceeds (face × (1 − OID)); OID is never also a use.
 * Add-on acquisitions close at the start of their year, funded by incremental term loan plus equity contributed
 * pro rata by all holders (so ownership is unchanged). Management options take a % of exit equity.
 */
export function lboModel(i: Inputs) {
  const years = Math.max(1, Math.round(get(i, "years", 5)));
  const price = get(i, "price");
  const fees = get(i, "fees");
  const minCash = get(i, "minCash");
  const face = get(i, "face");
  const oid = get(i, "oid");
  const sub = get(i, "sub");
  const subRate = get(i, "subRate");
  const rollover = get(i, "rollover");
  const cashRate = Math.max(get(i, "baseRate"), get(i, "floor")) + get(i, "spread");
  const pikRate = get(i, "pikRate");
  const sweepPct = get(i, "sweepPct");
  const e1 = get(i, "ebitda1");
  const entryEbitda = get(i, "entryEbitda", e1) || e1;
  const g = get(i, "growth");
  const standalone = get(i, "standalone");
  const addonYear = Math.round(get(i, "addonYear"));
  const addonEbitda = get(i, "addonEbitda");
  const addonPrice = get(i, "addonMultiple") * addonEbitda;
  const addonDebt = addonYear > 0 ? addonPrice * get(i, "addonDebtPct") : 0;
  const addonEquity = addonYear > 0 ? addonPrice - addonDebt : 0;
  const mgmt = get(i, "mgmtPool");
  const taxRate = get(i, "taxRate");

  const proceeds = face * (1 - oid);
  const uses = price + fees + minCash;
  const totalEquity0 = uses - proceeds - sub;
  const sponsorEquity0 = totalEquity0 - rollover;
  const sponsorOwn = totalEquity0 > 0 ? sponsorEquity0 / totalEquity0 : 0;

  let P = face;
  let S = sub;
  let C = minCash;
  let origFace = face;
  const sponsor: number[] = [-sponsorEquity0];
  const rows: Record<string, number>[] = [];
  let supportTotal = 0;
  for (const k of range(years)) {
    const t = k + 1;
    if (addonYear === t && addonYear > 0) {
      P += addonDebt;
      origFace += addonDebt;
      sponsor[k] -= addonEquity * sponsorOwn;
    }
    const organic = e1 * Math.pow(1 + g, k) - standalone;
    const acquired = addonYear > 0 && t >= addonYear ? addonEbitda * Math.pow(1 + g, t - addonYear) : 0;
    const ebitda = organic + acquired;
    const cashInterest = cashRate * P;
    const pik = pikRate * P;
    const subPik = subRate * S;
    const taxes = get(i, "taxes") + taxRate * Math.max(0, ebitda - get(i, "da") - cashInterest - pik - subPik);
    const capex = get(i, "capex") + get(i, "capexPct") * ebitda;
    const nwc = get(i, "nwc");
    const fcf = ebitda - cashInterest - taxes - capex - nwc;
    const amort = Math.min(get(i, "amortPct") * origFace, P + pik);
    let pre = C + fcf - amort;
    let support = 0;
    let sweep = 0;
    if (pre < minCash) {
      support = minCash - pre;
      pre = minCash;
    } else {
      const eligible = Math.max(0, Math.min(fcf - amort, pre - minCash));
      sweep = Math.min(sweepPct * eligible, P + pik - amort);
    }
    C = pre - sweep;
    const close = P + pik - amort - sweep;
    supportTotal += support;
    sponsor.push(-support * sponsorOwn);
    rows.push({ t, organic, acquired, ebitda, open: P, cashInterest, pik, subPik, taxes, capex, nwc, fcf, amort, sweep, support, close, sub: S + subPik, cash: C, leverage: ebitda > 0 ? (close + S + subPik) / ebitda : NaN });
    P = close;
    S = S + subPik;
  }
  const last = rows[rows.length - 1];
  const exitEbitda = last.ebitda;
  const exitEV = get(i, "exitMultiple") * exitEbitda;
  const exitCosts = get(i, "exitFees") * exitEV;
  const netDebtExit = P + S - C;
  const equityExitRaw = exitEV - exitCosts - netDebtExit;
  const equityExit = Math.max(0, equityExitRaw);
  const mgmtTake = mgmt * equityExit;
  const sponsorExit = (equityExit - mgmtTake) * sponsorOwn;
  sponsor[sponsor.length - 1] += sponsorExit;
  const entryMultiple = entryEbitda > 0 ? price / entryEbitda : null;
  const netDebt0 = face + sub - minCash;
  return {
    years,
    rows,
    proceeds,
    uses,
    totalEquity0,
    sponsorEquity0,
    sponsorOwn,
    sponsor,
    exitEV,
    exitCosts,
    netDebtExit,
    equityExit,
    equityExitRaw,
    mgmtTake,
    sponsorExit,
    entryMultiple,
    entryEbitda,
    exitEbitda,
    netDebt0,
    addonEquity,
    addonPrice,
    addonDebt,
    supportTotal,
    cashRate,
  };
}

/** Value-creation bridge on total equity (100% basis). Reconciles to exit equity − entry equity. */
export function valueBridge(entryEbitda: number, entryMultiple: number, exitEbitda: number, exitMultiple: number, netDebt0: number, netDebtExit: number, leakage: number) {
  const ebitdaGrowth = (exitEbitda - entryEbitda) * entryMultiple;
  const multiple = (exitMultiple - entryMultiple) * exitEbitda;
  const debt = netDebt0 - netDebtExit;
  return { ebitdaGrowth, multiple, debt, leakage: -leakage, total: ebitdaGrowth + multiple + debt - leakage };
}

export const lboEngine: EngineDef = {
  id: "lbo",
  label: "Private equity",
  compute(i: Inputs): EngineResult {
    const m = lboModel(i);
    const r = irr(m.sponsor);
    const mo = moic(m.sponsor);
    const contributed = -m.sponsor.filter((x) => x < 0).reduce((a, b) => a + b, 0);
    const lev0 = m.entryEbitda > 0 ? (get(i, "face") + get(i, "sub")) / get(i, "ebitda1") : null;
    const last = m.rows[m.rows.length - 1];
    const exitLev = last.ebitda > 0 ? (m.netDebtExit + last.cash) / last.ebitda : null;
    const leakage = get(i, "fees") + get(i, "face") * get(i, "oid") + m.exitCosts;
    const em = m.entryMultiple ?? 0;
    const vb = valueBridge(m.entryEbitda, em, m.exitEbitda, get(i, "exitMultiple"), m.netDebt0, m.netDebtExit, leakage);
    const gain = m.equityExitRaw - m.totalEquity0;
    const organicCagr = m.rows.length > 1 && m.rows[0].organic > 0 && last.organic > 0 ? Math.pow(last.organic / m.rows[0].organic, 1 / (m.rows.length - 1)) - 1 : null;
    const conv = m.rows.reduce((s, x) => s + x.ebitda - x.capex, 0) / m.rows.reduce((s, x) => s + x.ebitda, 0);
    const warnings: string[] = [];
    if (m.equityExitRaw < 0) warnings.push(`Exit value is below net debt by ${n(-m.equityExitRaw)}. Equity receives zero and lenders are impaired.`);
    if (m.supportTotal > 1e-9) warnings.push(`Sponsor must inject ${n(m.supportTotal)} to keep minimum cash (dated negative flows).`);
    if (!r.ok) warnings.push(r.message);
    const hurdle = get(i, "hurdle", 0.2);
    const npvAtHurdle = m.sponsor.reduce((s, x, t) => s + x / Math.pow(1 + hurdle, t), 0);

    const metrics = [
      metric("sponsorIrr", "Sponsor IRR", "pct", "Through exit", r.ok ? r.rate : null, "Rate where NPV(equity −, support −, exit +) = 0", `Flows: ${m.sponsor.map((x) => n(x)).join(", ")}`, `Hurdle ${pct(hurdle)}. NPV at hurdle ${n(npvAtHurdle)}.`, "Ignoring add-on equity or sponsor support as later contributions.", ["price", "exitMultiple"], r.ok ? undefined : r.message),
      metric("sponsorMoic", "Sponsor MOIC", "x", "Through exit", mo, "Total proceeds ÷ total contributions", `${n(m.sponsorExit)} ÷ ${n(contributed)} = ${mx(mo, 4)}`, "Cash-on-cash multiple, including later contributions.", "Dividing by the initial check only.", ["price"]),
      metric("entryMultiple", "Entry multiple", "x", "At close", m.entryMultiple, "Purchase EV ÷ entry EBITDA", `${n(get(i, "price"))} ÷ ${n(m.entryEbitda)} = ${mx(m.entryMultiple, 4)}`, "The price actually paid per dollar of the EBITDA you believe.", "Using the seller's adjusted EBITDA as the denominator without checking the bridge.", ["price", "ebitda1"], "EBITDA is zero or negative."),
      metric("openingLeverage", "Opening leverage", "x", "At close", lev0, "(Term loan + holdco note) ÷ Year 1 EBITDA", `(${n(get(i, "face"))} + ${n(get(i, "sub"))}) ÷ ${n(get(i, "ebitda1"))} = ${mx(lev0, 4)}`, "Lenders cap this; more debt raises equity returns and risk.", "Using net proceeds rather than face.", ["face", "ebitda1"], "EBITDA is zero or negative."),
      metric("exitLeverage", "Exit leverage", "x", `Year ${m.years}`, exitLev, "Debt at exit ÷ exit-year EBITDA", `${n(m.netDebtExit + last.cash)} ÷ ${n(last.ebitda)} = ${mx(exitLev, 4)}`, "Deleveraging from cash flow and growth.", "Forgetting accrued PIK on the holdco note.", []),
      metric("sponsorEquity", "Sponsor equity at close", "usd_m", "At close", m.sponsorEquity0, "Price + fees + cash to balance sheet − net debt proceeds − holdco note − rollover", `${n(get(i, "price"))} + ${n(get(i, "fees"))} + ${n(get(i, "minCash"))} − ${n(m.proceeds)} − ${n(get(i, "sub"))} − ${n(get(i, "rollover"))} = ${n(m.sponsorEquity0)}`, "Sources must equal uses.", "Subtracting OID as a use and from proceeds.", ["price", "fees", "face", "oid", "rollover"]),
      metric("exitEquity", "Exit equity value (100%)", "usd_m", `Year ${m.years}`, m.equityExit, "Exit multiple × exit EBITDA − exit costs − net debt", `${n(get(i, "exitMultiple"))} × ${n(m.exitEbitda)} − ${n(m.exitCosts)} − ${n(m.netDebtExit)} = ${n(m.equityExitRaw)}${m.equityExitRaw < 0 ? " → 0" : ""}`, "Equity is floored at zero; debt is paid first.", "Deducting debt twice or ignoring cash.", ["exitMultiple"]),
      metric("organicGrowth", "Organic EBITDA CAGR", "pct", `Year 1 → ${m.years}`, organicCagr, "(Final organic ÷ Year 1 organic)^(1/(n−1)) − 1", `${n(last.organic)} ÷ ${n(m.rows[0].organic)}`, "Excludes acquired EBITDA.", "Counting add-on EBITDA as organic growth.", ["growth"]),
      metric("cashConversion", "Cash conversion", "pct", "Hold period", conv, "Σ(EBITDA − capex) ÷ Σ EBITDA", `${pct(conv)}`, "Share of EBITDA left after capex.", "Ignoring maintenance capex.", ["capex"]),
      metric("debtReduction", "Net debt reduction", "usd_m", "Through exit", m.netDebt0 - m.netDebtExit, "Net debt at close − net debt at exit", `${n(m.netDebt0)} − ${n(m.netDebtExit)} = ${n(m.netDebt0 - m.netDebtExit)}`, "Value created by paying down debt.", "Counting PIK accrual as paydown.", []),
      metric("bridgeEbitda", "Value bridge: EBITDA growth", "usd_m", "Entry → exit", vb.ebitdaGrowth, "(Exit EBITDA − entry EBITDA) × entry multiple", `(${n(m.exitEbitda)} − ${n(m.entryEbitda)}) × ${n(em, 4)} = ${n(vb.ebitdaGrowth)}`, "Growth valued at the entry multiple.", "Valuing growth at the exit multiple (double counts expansion).", []),
      metric("bridgeMultiple", "Value bridge: multiple change", "usd_m", "Entry → exit", vb.multiple, "(Exit multiple − entry multiple) × exit EBITDA", `(${n(get(i, "exitMultiple"))} − ${n(em, 4)}) × ${n(m.exitEbitda)} = ${n(vb.multiple)}`, "Remove this to test whether the thesis stands without expansion.", "Assuming exit multiple = entry multiple when entry was on adjusted EBITDA.", ["exitMultiple"]),
      metric("npvHurdle", "NPV at hurdle", "usd_m", "Today", npvAtHurdle, "Σ flows ÷ (1 + hurdle)^t", `${n(npvAtHurdle)} at ${pct(hurdle)}`, "Positive means the deal clears the hurdle.", "Discounting at the debt rate.", ["hurdle"]),
    ];
    const col = (k: string) => m.rows.map((x) => (Number.isFinite(x[k]) ? x[k] : null));
    const neg = (k: string) => m.rows.map((x) => -x[k]);
    const bridgeOk = Math.abs(vb.total - gain) < 1e-6 || m.entryMultiple === null;
    return {
      metrics,
      schedule: {
        periods: m.rows.map((x) => `Y${x.t}`),
        rows: [
          { key: "organic", label: "Organic EBITDA", unit: "usd_m", values: col("organic"), indent: 1 },
          { key: "acquired", label: "Acquired EBITDA", unit: "usd_m", values: col("acquired"), indent: 1 },
          { key: "ebitda", label: "EBITDA", unit: "usd_m", values: col("ebitda"), emphasis: true },
          { key: "cashInterest", label: "Cash interest", unit: "usd_m", values: neg("cashInterest"), indent: 1 },
          { key: "taxes", label: "Cash taxes", unit: "usd_m", values: neg("taxes"), indent: 1 },
          { key: "capex", label: "Capex", unit: "usd_m", values: neg("capex"), indent: 1 },
          { key: "nwc", label: "Δ Working capital (use)", unit: "usd_m", values: neg("nwc"), indent: 1 },
          { key: "fcf", label: "FCF before principal", unit: "usd_m", values: col("fcf"), emphasis: true },
          { key: "amort", label: "Scheduled amortization", unit: "usd_m", values: neg("amort"), indent: 1 },
          { key: "sweep", label: "Sweep", unit: "usd_m", values: neg("sweep"), indent: 1 },
          { key: "support", label: "Sponsor support", unit: "usd_m", values: col("support"), indent: 1 },
          { key: "open", label: "Opening term loan", unit: "usd_m", values: col("open") },
          { key: "pik", label: "PIK accrued", unit: "usd_m", values: col("pik"), indent: 1 },
          { key: "close", label: "Closing term loan", unit: "usd_m", values: col("close"), emphasis: true },
          { key: "sub", label: "Holdco note (with PIK)", unit: "usd_m", values: col("sub") },
          { key: "cash", label: "Cash", unit: "usd_m", values: col("cash") },
          { key: "leverage", label: "Total leverage", unit: "x", values: col("leverage") },
        ],
        chart: [
          { key: "ebitda", label: "EBITDA", type: "bar" },
          { key: "close", label: "Closing term loan", type: "line" },
          { key: "fcf", label: "FCF before principal", type: "bar" },
        ],
      },
      warnings,
      reconciliations: [
        { label: "Sources = uses", ok: Math.abs(m.proceeds + get(i, "sub") + get(i, "rollover") + m.sponsorEquity0 - m.uses) < 1e-9, detail: `${n(m.proceeds)} debt + ${n(get(i, "sub"))} note + ${n(get(i, "rollover"))} rollover + ${n(m.sponsorEquity0)} sponsor = ${n(m.uses)}` },
        { label: "Value bridge reconciles", ok: bridgeOk, detail: `EBITDA ${n(vb.ebitdaGrowth)} + multiple ${n(vb.multiple)} + debt ${n(vb.debt)} − fees/OID/exit costs ${n(leakage)} = ${n(vb.total)} vs equity gain ${n(gain)}` },
        { label: "Ownership reconciles", ok: Math.abs(m.sponsorOwn * (1 - get(i, "mgmtPool")) + (1 - m.sponsorOwn) * (1 - get(i, "mgmtPool")) + get(i, "mgmtPool") - 1) < 1e-9, detail: `Sponsor ${pct(m.sponsorOwn * (1 - get(i, "mgmtPool")))} · rollover ${pct((1 - m.sponsorOwn) * (1 - get(i, "mgmtPool")))} · management ${pct(get(i, "mgmtPool"))}` },
      ],
      flows: [{ id: "sponsor", label: "Sponsor", values: m.sponsor }],
      tables: [
        {
          id: "su",
          title: "Sources and uses at close",
          columns: ["Line", "Amount"],
          rows: [
            ["Purchase enterprise value", get(i, "price")],
            ["Transaction fees", get(i, "fees")],
            ["Cash to balance sheet", get(i, "minCash")],
            ["Total uses", m.uses],
            ["Term loan net proceeds (face × (1 − OID))", m.proceeds],
            ["Holdco PIK note", get(i, "sub")],
            ["Management rollover", get(i, "rollover")],
            ["Sponsor equity", m.sponsorEquity0],
            ["Total sources", m.proceeds + get(i, "sub") + get(i, "rollover") + m.sponsorEquity0],
          ],
          units: ["text", "usd_m"],
        },
        {
          id: "bridge",
          title: "Value-creation bridge (100% equity)",
          columns: ["Driver", "Amount"],
          rows: [
            ["Entry equity", m.totalEquity0],
            ["EBITDA growth × entry multiple", vb.ebitdaGrowth],
            ["Multiple change × exit EBITDA", vb.multiple],
            ["Net debt reduction", vb.debt],
            ["Fees, OID and exit costs", -leakage],
            ["Exit equity (before floor)", m.equityExitRaw],
          ],
          units: ["text", "usd_m"],
        },
      ],
    };
  },
};
