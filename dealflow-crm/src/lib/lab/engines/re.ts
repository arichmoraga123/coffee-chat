import { irr, moic } from "../finance";
import { n, pct, mx } from "../format";
import type { CaseData, EngineDef, EngineResult, Inputs } from "../types";
import { get, metric } from "./common";

/**
 * Real estate equity engine (annual). Rent roll lines carry size (units or SF) and annual rent per size unit in
 * dollars. A line rolls at the start of its roll year: downtime months are physically vacant, free months are an
 * economic concession, then the new lease runs at market (plus renovation premium if renovated).
 * Convention: NOI is before capital items; TI, leasing commissions, renovation and reserves are below NOI.
 * Terminal value = next-year NOI ÷ exit cap, less selling costs, less the loan balance once.
 */
export type RentLine = { id: string; label: string; size: number; rent: number; market: number; roll: number; renovate?: boolean };

export function amortPayment(balance: number, rate: number, years: number) {
  if (years <= 0) return balance;
  if (Math.abs(rate) < 1e-12) return balance / years;
  return (balance * rate) / (1 - Math.pow(1 + rate, -years));
}

export function saleProceeds(nextNoi: number, exitCap: number, saleCosts: number, debt: number) {
  const gross = exitCap > 0 ? nextNoi / exitCap : NaN;
  const net = gross * (1 - saleCosts);
  return { gross, net, equity: net - debt };
}

export function reModel(i: Inputs, data?: CaseData) {
  const lines = (data?.rentRoll as RentLine[]) ?? [];
  const N = Math.max(1, Math.round(get(i, "years", 5)));
  const price = get(i, "price");
  const loan = get(i, "loanAmount") > 0 ? get(i, "loanAmount") : get(i, "ltv") * price;
  const rate = get(i, "rate");
  const ioYears = Math.round(get(i, "ioYears"));
  const amortYears = get(i, "amortYears", 30);
  const g = get(i, "rentGrowth");
  const esc = get(i, "escalator");
  const down = get(i, "downtime");
  const free = get(i, "freeMonths");
  const ti = get(i, "tiPerSize");
  const lc = get(i, "lcPct");
  const reno = get(i, "renoPerSize");
  const prem = get(i, "renoPremium");
  const vac = get(i, "vacancy");
  const bad = get(i, "badDebt");
  const yrs: Record<string, number>[] = [];
  let bal = loan;
  const amortStart = amortPayment(loan, rate, amortYears);
  for (let t = 1; t <= N + 1; t++) {
    let gpr = 0;
    let downtimeLoss = 0;
    let concessions = 0;
    let tiCost = 0;
    let lcCost = 0;
    let renoCost = 0;
    let occupiedSize = 0;
    let totalSize = 0;
    for (const l of lines) {
      const roll = Math.max(1, Math.round(l.roll || 1));
      const rolled = l.roll > 0 && l.roll <= N + 1;
      const isNew = rolled || l.roll === 0;
      const mkt = (l.market * Math.pow(1 + g, t - 1) * (l.renovate ? 1 + prem : 1) * l.size) / 1e6;
      const inPlace = (l.rent * Math.pow(1 + esc, t - 1) * l.size) / 1e6;
      totalSize += l.size;
      if (!isNew || t < roll) {
        gpr += inPlace;
        occupiedSize += l.size;
      } else {
        gpr += mkt;
        if (t === roll) {
          const d = Math.min(12, down);
          downtimeLoss += (mkt * d) / 12;
          concessions += (mkt * Math.min(12 - d, free)) / 12;
          if (t <= N) {
            tiCost += (ti * l.size) / 1e6;
            lcCost += lc * mkt;
            if (l.renovate) renoCost += (reno * l.size) / 1e6;
          }
          occupiedSize += (l.size * (12 - d)) / 12;
        } else occupiedSize += l.size;
      }
    }
    const occupiedRent = gpr - downtimeLoss;
    const genVac = vac * occupiedRent;
    const badDebt = bad * (occupiedRent - genVac - concessions);
    const other = get(i, "otherIncome") * Math.pow(1 + g, t - 1);
    const egi = gpr - downtimeLoss - genVac - concessions - badDebt + other;
    const opex = get(i, "opex") * Math.pow(1 + get(i, "opexGrowth"), t - 1);
    const noi = egi - opex;
    const reserve = get(i, "reserve");
    const capital = t <= N ? tiCost + lcCost + renoCost + reserve : 0;
    const interest = rate * bal;
    const io = t <= ioYears;
    const ds = t <= N ? (io ? interest : amortStart) : 0;
    const principal = t <= N ? ds - interest : 0;
    const endBal = t <= N ? bal - principal : bal;
    yrs.push({ t, gpr, downtimeLoss, genVac, concessions, badDebt, other, egi, opex, noi, tiCost, lcCost, renoCost, reserve: t <= N ? reserve : 0, capital, cfu: noi - capital, interest: t <= N ? interest : 0, ds, principal, endBal, cfl: noi - capital - ds, occupancy: totalSize ? occupiedSize / totalSize : 1 });
    if (t <= N) bal = endBal;
  }
  const hold = yrs.slice(0, N);
  const fwd = yrs[N];
  const sale = saleProceeds(fwd.noi, get(i, "exitCap"), get(i, "saleCosts"), bal);
  const closing = price * get(i, "closingCosts");
  const fee = loan * get(i, "loanFee");
  const equity0 = price + closing + fee - loan;
  const unlev = [-(price + closing), ...hold.map((y, k) => y.cfu + (k === N - 1 ? sale.net : 0))];
  const lev = [-equity0, ...hold.map((y, k) => y.cfl + (k === N - 1 ? sale.equity : 0))];
  const capexBudget = hold.reduce((s, y) => s + y.capital, 0);
  return { yrs, hold, fwd, sale, loan, equity0, unlev, lev, capexBudget, balance: bal, price, closing, N };
}

/** LP/GP waterfall: pro rata until each partner has its capital back plus a compounded pref, then promote. */
export function lpGpWaterfall(flows: number[], gpShare: number, pref: number, promote: number) {
  let owed = -flows[0];
  const lp: number[] = [flows[0] * (1 - gpShare)];
  const gp: number[] = [flows[0] * gpShare];
  let promoteTotal = 0;
  for (let t = 1; t < flows.length; t++) {
    owed *= 1 + pref;
    const d = Math.max(0, flows[t]);
    const extra = Math.min(0, flows[t]); // later capital calls, pro rata
    owed -= extra;
    const tier1 = Math.min(d, Math.max(0, owed));
    owed -= tier1;
    const rest = d - tier1;
    const pr = rest * promote;
    promoteTotal += pr;
    lp.push(extra * (1 - gpShare) + tier1 * (1 - gpShare) + (rest - pr) * (1 - gpShare));
    gp.push(extra * gpShare + tier1 * gpShare + (rest - pr) * gpShare + pr);
  }
  return { lp, gp, promoteTotal };
}

export const reEngine: EngineDef = {
  id: "re",
  label: "Real estate",
  compute(i: Inputs, data?: CaseData): EngineResult {
    const m = reModel(i, data);
    const y1 = m.yrs[0];
    const ui = irr(m.unlev);
    const li = irr(m.lev);
    const em = moic(m.lev);
    const stabilized = Math.max(...m.yrs.map((y) => y.noi));
    const minDscr = m.hold.reduce<number | null>((a, y) => (y.ds > 0 ? (a === null ? y.noi / y.ds : Math.min(a, y.noi / y.ds)) : a), null);
    const beo = y1.gpr + y1.other > 0 ? (y1.opex + y1.ds) / (y1.gpr + y1.other) : null;
    // Refinancing test at loan maturity.
    const term = Math.round(get(i, "loanTerm", 0));
    let refiGap: number | null = null;
    let refiLoan: number | null = null;
    if (term > 0 && term <= m.N) {
      const nextNoi = m.yrs[term].noi;
      const value = get(i, "exitCap") > 0 ? nextNoi / get(i, "exitCap") : 0;
      refiLoan = Math.min(get(i, "refiLtv", 0.65) * value, get(i, "refiDy", 0.09) > 0 ? nextNoi / get(i, "refiDy", 0.09) : Infinity);
      refiGap = Math.max(0, m.yrs[term - 1].endBal - refiLoan);
    }
    const gpShare = get(i, "gpCoinvest");
    const wf = get(i, "promote") > 0 ? lpGpWaterfall(m.lev, gpShare, get(i, "prefRate", 0.08), get(i, "promote")) : null;
    const lpIrr = wf ? irr(wf.lp) : null;
    const gpIrr = wf ? irr(wf.gp) : null;
    const warnings: string[] = [];
    if (m.sale.equity < 0) warnings.push(`Net sale proceeds are ${n(-m.sale.equity)} below the loan balance: equity is wiped out at exit.`);
    if (minDscr !== null && minDscr < 1) warnings.push(`Debt service coverage falls below 1.00x (${mx(minDscr)}): the property cannot pay its debt from NOI.`);
    if (refiGap) warnings.push(`Refinancing gap of ${n(refiGap)} at loan maturity (Year ${term}).`);
    if (!li.ok) warnings.push(li.message);
    const metrics = [
      metric("goingIn", "Going-in cap rate", "pct", "Year 1 NOI ÷ price", m.price > 0 ? y1.noi / m.price : null, "Year 1 NOI ÷ purchase price", `${n(y1.noi, 3)} ÷ ${n(m.price)} = ${pct(y1.noi / m.price)}`, "What the price yields on day-one income.", "Using stabilized NOI and calling it going-in.", ["price"]),
      metric("yoc", "Stabilized yield on cost", "pct", "Stabilized NOI ÷ all-in cost", stabilized / (m.price + m.closing + m.capexBudget), "Peak forward NOI ÷ (price + closing + capital plan)", `${n(stabilized, 3)} ÷ ${n(m.price + m.closing + m.capexBudget)}`, "Compare with the exit cap: the spread is development profit.", "Leaving TI, commissions and renovation out of cost.", ["renoPerSize", "tiPerSize"]),
      metric("ltv", "Loan-to-value", "pct", "At close", m.price > 0 ? m.loan / m.price : null, "Loan ÷ purchase price", `${n(m.loan)} ÷ ${n(m.price)} = ${pct(m.loan / m.price)}`, "Lender sizing constraint.", "Using value after renovation.", ["ltv", "price"]),
      metric("ltc", "Loan-to-cost", "pct", "At close", m.loan / (m.price + m.closing + m.capexBudget), "Loan ÷ (price + closing + capital plan)", `${n(m.loan)} ÷ ${n(m.price + m.closing + m.capexBudget)}`, "Relevant for value-add business plans.", "Ignoring the capital budget.", []),
      metric("debtYield", "Debt yield", "pct", "Year 1", m.loan > 0 ? y1.noi / m.loan : null, "Year 1 NOI ÷ loan", `${n(y1.noi, 3)} ÷ ${n(m.loan)} = ${pct(m.loan > 0 ? y1.noi / m.loan : null)}`, "Rate-independent lender test.", "Using cash flow after capital.", ["ltv"], "No loan."),
      metric("dscr", "Debt service coverage", "x", "Year 1", y1.ds > 0 ? y1.noi / y1.ds : null, "Year 1 NOI ÷ Year 1 debt service", `${n(y1.noi, 3)} ÷ ${n(y1.ds, 3)} = ${mx(y1.ds > 0 ? y1.noi / y1.ds : null, 4)}`, `Minimum over the hold ${mx(minDscr)}.`, "Using interest only when the loan amortizes.", ["rate"], "No debt service."),
      metric("minDscr", "Minimum DSCR", "x", "Hold period", minDscr, "Lowest annual NOI ÷ debt service over the hold", m.hold.filter((y) => y.ds > 0).map((y) => `Y${y.t} ${mx(y.noi / y.ds)}`).join(" · "), "Lenders test coverage every year, including through lease rollover.", "Testing only Year 1 when a big lease expires later.", ["rate", "ltv", "downtime"], "No debt service."),
      metric("coc", "Cash-on-cash", "pct", "Year 1", m.equity0 > 0 ? y1.cfl / m.equity0 : null, "Year 1 levered cash flow ÷ equity", `${n(y1.cfl, 3)} ÷ ${n(m.equity0)}`, "Current yield to equity during the business plan.", "Using NOI instead of cash after capital and debt service.", []),
      metric("unlevIrr", "Unlevered IRR", "pct", "Through sale", ui.ok ? ui.rate : null, "IRR of −(price + closing), NOI − capital, net sale", m.unlev.map((x) => n(x, 2)).join(", "), "Asset-level return.", "Including the loan.", ["exitCap"], ui.ok ? undefined : ui.message),
      metric("levIrr", "Levered IRR", "pct", "Through sale", li.ok ? li.rate : null, "IRR of −equity, levered cash flow, net sale − loan", m.lev.map((x) => n(x, 2)).join(", "), "Leverage helps only if the asset yields more than the debt costs.", "Deducting the loan balance twice.", ["exitCap", "ltv"], li.ok ? undefined : li.message),
      metric("equityMultiple", "Equity multiple", "x", "Through sale", em, "Total equity distributions ÷ equity invested", `${mx(em, 4)}`, "", "Ignoring negative interim cash flows.", []),
      metric("salePrice", "Gross sale price", "usd_m", `End of Year ${m.N}`, m.sale.gross, "Year N+1 NOI ÷ exit cap", `${n(m.fwd.noi, 3)} ÷ ${pct(get(i, "exitCap"))} = ${n(m.sale.gross)}`, "Buyers price the next year's income.", "Capitalizing the final hold-year NOI.", ["exitCap"]),
      metric("netEquityAtSale", "Net equity at sale", "usd_m", `End of Year ${m.N}`, m.sale.equity, "Gross price × (1 − selling costs) − loan balance", `${n(m.sale.gross)} × (1 − ${pct(get(i, "saleCosts"))}) − ${n(m.balance)} = ${n(m.sale.equity)}`, "Debt is deducted once.", "Deducting selling costs from NOI as well.", ["saleCosts"]),
      metric("breakEvenOcc", "Break-even occupancy", "pct", "Year 1", beo, "(Opex + debt service) ÷ (potential rent + other income)", `(${n(y1.opex, 3)} + ${n(y1.ds, 3)}) ÷ ${n(y1.gpr + y1.other, 3)}`, "Occupancy at which cash flow before capital is zero.", "Ignoring debt service.", []),
      metric("refiGap", "Refinancing gap", "usd_m", term ? `Year ${term} maturity` : "n/a", refiGap, "Loan balance − min(refi LTV × value, NOI ÷ refi debt yield)", refiLoan !== null ? `New loan ${n(refiLoan)}` : "", "Equity needed to refinance at maturity.", "Assuming the same LTV on a lower value.", ["loanTerm"], "No refinancing in this hold."),
      metric("lpIrr", "LP IRR", "pct", "Through sale", lpIrr?.ok ? lpIrr.rate : null, "LP share of the waterfall", wf ? `Promote to GP ${n(wf.promoteTotal)}` : "", "After the GP's promote.", "Quoting project IRR to LPs.", ["promote"], "No LP/GP waterfall in this case."),
      metric("gpIrr", "GP IRR", "pct", "Through sale", gpIrr?.ok ? gpIrr.rate : null, "GP co-invest + promote", wf ? `GP co-invest ${pct(gpShare)}` : "", "The promote rewards outperformance above the pref.", "Paying promote before the pref is met.", ["promote"], "No LP/GP waterfall in this case."),
    ];
    const col = (k: string) => m.hold.map((y) => y[k]);
    return {
      metrics,
      schedule: {
        periods: m.hold.map((y) => `Y${y.t}`),
        rows: [
          { key: "gpr", label: "Gross potential rent", unit: "usd_m", values: col("gpr") },
          { key: "downtimeLoss", label: "Physical vacancy (downtime)", unit: "usd_m", values: col("downtimeLoss").map((x) => -x), indent: 1 },
          { key: "genVac", label: "General vacancy", unit: "usd_m", values: col("genVac").map((x) => -x), indent: 1 },
          { key: "concessions", label: "Concessions (free rent)", unit: "usd_m", values: col("concessions").map((x) => -x), indent: 1 },
          { key: "badDebt", label: "Bad debt", unit: "usd_m", values: col("badDebt").map((x) => -x), indent: 1 },
          { key: "other", label: "Other income", unit: "usd_m", values: col("other"), indent: 1 },
          { key: "egi", label: "Effective gross income", unit: "usd_m", values: col("egi") },
          { key: "opex", label: "Operating expenses", unit: "usd_m", values: col("opex").map((x) => -x) },
          { key: "noi", label: "NOI", unit: "usd_m", values: col("noi"), emphasis: true },
          { key: "tiCost", label: "Tenant improvements", unit: "usd_m", values: col("tiCost").map((x) => -x), indent: 1 },
          { key: "lcCost", label: "Leasing commissions", unit: "usd_m", values: col("lcCost").map((x) => -x), indent: 1 },
          { key: "renoCost", label: "Renovation", unit: "usd_m", values: col("renoCost").map((x) => -x), indent: 1 },
          { key: "reserve", label: "Capital reserve", unit: "usd_m", values: col("reserve").map((x) => -x), indent: 1 },
          { key: "cfu", label: "Unlevered cash flow", unit: "usd_m", values: col("cfu"), emphasis: true },
          { key: "ds", label: "Debt service", unit: "usd_m", values: col("ds").map((x) => -x) },
          { key: "cfl", label: "Levered cash flow", unit: "usd_m", values: col("cfl"), emphasis: true },
          { key: "endBal", label: "Loan balance", unit: "usd_m", values: col("endBal") },
          { key: "occupancy", label: "Physical occupancy", unit: "pct", values: col("occupancy") },
        ],
        chart: [
          { key: "noi", label: "NOI", type: "bar" },
          { key: "cfl", label: "Levered cash flow", type: "bar" },
          { key: "occupancy", label: "Occupancy", type: "line" },
        ],
      },
      warnings,
      reconciliations: [
        { label: "Sources = uses", ok: Math.abs(m.loan + m.equity0 - (m.price + m.closing + m.loan * get(i, "loanFee"))) < 1e-9, detail: `${n(m.loan)} loan + ${n(m.equity0)} equity = price + closing + loan fee` },
        { label: "Debt deducted once at sale", ok: Math.abs(m.sale.net - m.balance - m.sale.equity) < 1e-9, detail: `${n(m.sale.net)} net sale − ${n(m.balance)} loan = ${n(m.sale.equity)}` },
        ...(wf ? [{ label: "Waterfall reconciles", ok: wf.lp.every((x, k) => Math.abs(x + wf.gp[k] - m.lev[k]) < 1e-9), detail: "LP + GP = project levered cash flow each year" }] : []),
      ],
      flows: [
        { id: "levered", label: "Equity (levered)", values: m.lev },
        { id: "unlevered", label: "Asset (unlevered)", values: m.unlev },
      ],
      tables: [
        {
          id: "rentroll",
          title: "Rent roll as modeled",
          columns: ["Line", "Size", "In-place rent ($/unit/yr)", "Market rent ($/unit/yr)", "Rolls in year", "Renovate"],
          rows: ((data?.rentRoll as RentLine[]) ?? []).map((l) => [l.label, l.size, l.rent, l.market, l.roll === 0 ? "Vacant now" : l.roll, l.renovate ? "Yes" : "No"]),
          units: ["text", "count", "usd", "usd", "text", "text"],
        },
      ],
    };
  },
};
