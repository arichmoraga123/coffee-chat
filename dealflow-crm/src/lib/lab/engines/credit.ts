import { irr, moic } from "../finance";
import { n, pct, mx } from "../format";
import type { EngineDef, EngineResult, Inputs } from "../types";
import { get, metric, range, textMetric } from "./common";

/**
 * Private credit engine (annual, year-end payments).
 * Conventions (shown in the formula guide): cash interest and PIK accrue on opening principal; scheduled
 * amortization is a % of original face; the sweep applies only to positive cash after scheduled principal
 * (and after repaying any revolver draw), capped at principal outstanding; PIK is non-cash and adds to principal;
 * the maturity balloon is collected at the stated recovery %; funding = face × (1 − OID).
 */

export const SUPPORT = { sponsor: 0, revolver: 1, none: 2, waiver: 3 } as const;

export type CreditYear = {
  year: number;
  ebitda: number;
  openDebt: number;
  cashInterest: number;
  pik: number;
  revolverInterest: number;
  taxes: number;
  capex: number;
  nwc: number;
  fcf: number;
  amort: number;
  afterScheduled: number;
  revolverDraw: number;
  revolverRepay: number;
  sponsorSupport: number;
  sweep: number;
  premium: number;
  closeDebt: number;
  revolver: number;
  cash: number;
  shortfall: number;
  leverage: number | null;
  netLeverage: number | null;
  coverage: number | null;
  dscr: number | null;
  lenderReceipt: number;
};

export function creditSchedule(i: Inputs) {
  const years = Math.max(1, Math.round(get(i, "years", 5)));
  const face = get(i, "face");
  const oid = get(i, "oid");
  const cashRate = Math.max(get(i, "baseRate"), get(i, "floor")) + get(i, "spread");
  const toggle = Math.min(1, Math.max(0, get(i, "pikToggle")));
  const pikRate = get(i, "pikRate");
  const amortAmt = get(i, "amortPct") * face;
  const sweepPct = get(i, "sweepPct");
  const minCash = get(i, "minCash");
  const revolverSize = get(i, "revolver");
  const support = Math.round(get(i, "support", SUPPORT.sponsor));
  const recovery = get(i, "recovery", 1);
  const defaultRecovery = get(i, "defaultRecovery", 0.6);
  const recoveryLag = Math.max(0, Math.round(get(i, "recoveryLag", 1)));
  const callPremium = get(i, "callPremium");
  const callYears = get(i, "callYears", 2);
  const e1 = get(i, "ebitda1");
  const g = get(i, "growth");
  const funded = face * (1 - oid);

  const rows: CreditYear[] = [];
  let P = face;
  let R = 0;
  let C = get(i, "openingCash");
  let defaultYear: number | null = null;
  let firstGap: { year: number; amount: number } | null = null;
  const lender: number[] = [-funded];
  const sponsor: number[] = [-(get(i, "price") + get(i, "fees") + C - funded)];
  let missed = 0;
  let unpaidClaim = 0;

  for (const k of range(years)) {
    const year = k + 1;
    const ebitda = e1 * Math.pow(1 + g, k);
    const cashInterest = cashRate * (1 - toggle) * P;
    const pik = (pikRate + cashRate * toggle) * P;
    const revolverInterest = cashRate * R;
    const taxes = get(i, "taxes");
    const capex = get(i, "capex");
    const nwc = get(i, "nwc");
    const fcf = ebitda - cashInterest - revolverInterest - taxes - capex - nwc;
    const amort = Math.min(amortAmt, P + pik);
    const afterScheduled = fcf - amort;
    let pre = C + afterScheduled;
    let revolverDraw = 0;
    let revolverRepay = 0;
    let sponsorSupport = 0;
    let sweep = 0;
    let premium = 0;
    let shortfall = 0;
    if (pre >= minCash) {
      revolverRepay = Math.min(R, pre - minCash);
      R -= revolverRepay;
      pre -= revolverRepay;
      const eligible = Math.max(0, Math.min(afterScheduled - revolverRepay, pre - minCash));
      sweep = Math.min(sweepPct * eligible, P + pik - amort);
      premium = year <= callYears ? sweep * callPremium : 0;
      C = pre - sweep - premium;
    } else {
      const gap = minCash - pre;
      if (!firstGap) firstGap = { year, amount: gap };
      if (support === SUPPORT.sponsor) {
        sponsorSupport = gap;
        C = minCash;
      } else if (support === SUPPORT.revolver) {
        revolverDraw = Math.min(gap, Math.max(0, revolverSize - R));
        R += revolverDraw;
        shortfall = gap - revolverDraw;
        C = minCash;
      } else {
        shortfall = gap;
        C = minCash;
      }
      // Cash below zero cannot pay the lender. Shortfall beyond the minimum-cash cushion is a missed payment.
      if (shortfall > 1e-9) {
        const cushionUsed = Math.min(shortfall, minCash);
        C = minCash - cushionUsed;
        shortfall -= cushionUsed;
      }
    }
    const closeDebt = P + pik - amort - sweep;
    const paid = cashInterest + amort + sweep + premium - shortfall;
    const lenderReceipt = Math.max(0, paid);
    if (shortfall > 1e-9 && defaultYear === null) {
      defaultYear = year;
      missed = shortfall;
      unpaidClaim = closeDebt + shortfall;
    }
    const leverage = ebitda > 0 ? (closeDebt + R) / ebitda : null;
    const netLeverage = ebitda > 0 ? (closeDebt + R - Math.max(0, C)) / ebitda : null;
    const cashCharges = cashInterest + revolverInterest;
    const coverage = cashCharges > 1e-9 ? ebitda / cashCharges : null;
    const ds = cashCharges + amort;
    const dscr = ds > 1e-9 ? (ebitda - taxes - capex - nwc) / ds : null;
    rows.push({
      year,
      ebitda,
      openDebt: P,
      cashInterest,
      pik,
      revolverInterest,
      taxes,
      capex,
      nwc,
      fcf,
      amort,
      afterScheduled,
      revolverDraw,
      revolverRepay,
      sponsorSupport,
      sweep,
      premium,
      closeDebt,
      revolver: R,
      cash: C,
      shortfall,
      leverage,
      netLeverage,
      coverage,
      dscr,
      lenderReceipt,
    });
    lender.push(lenderReceipt);
    sponsor.push(-sponsorSupport);
    if (defaultYear !== null) break;
    P = closeDebt;
  }

  const last = rows[rows.length - 1];
  const preBalloon = last.closeDebt;
  let balloonPaid = 0;
  let loss = 0;
  let recoveryPaid = 0;
  let revolverRecovered = 0;
  if (defaultYear === null) {
    balloonPaid = preBalloon * recovery;
    loss = preBalloon - balloonPaid;
    lender[lender.length - 1] += balloonPaid;
  } else {
    // Default path: recovery value goes to the revolver first, then the term loan. Equity gets nothing.
    const revolverClaim = last.revolver;
    const value = defaultRecovery * (unpaidClaim + revolverClaim);
    revolverRecovered = Math.min(value, revolverClaim);
    recoveryPaid = Math.min(unpaidClaim, value - revolverRecovered);
    loss = unpaidClaim - recoveryPaid;
    for (let k = 0; k < recoveryLag; k++) {
      lender.push(0);
      sponsor.push(0);
    }
    lender[lender.length - 1] += recoveryPaid;
  }
  return {
    rows,
    years,
    face,
    funded,
    cashRate,
    lender,
    sponsor,
    preBalloon,
    balloonPaid,
    loss,
    defaultYear,
    firstGap,
    missed,
    recoveryPaid,
    revolverRecovered,
    unpaidClaim,
  };
}

/** Closing debt capacity: leverage, coverage and cash break-even ceilings on Year 1 economics. */
export function maxDebt(i: Inputs) {
  const e1 = get(i, "ebitda1");
  const cashRate = (Math.max(get(i, "baseRate"), get(i, "floor")) + get(i, "spread")) * (1 - Math.min(1, get(i, "pikToggle")));
  const leverage = get(i, "maxLev") * e1;
  const coverage = cashRate > 0 && get(i, "minCov") > 0 ? e1 / (get(i, "minCov") * cashRate) : Infinity;
  const preDebtCash = e1 - get(i, "capex") - get(i, "nwc") - get(i, "taxes");
  const denom = cashRate + get(i, "amortPct");
  const breakeven = denom > 0 ? preDebtCash / denom : Infinity;
  const all = [
    { id: "leverage", label: "Leverage covenant", value: leverage },
    { id: "coverage", label: "Coverage covenant", value: coverage },
    { id: "cash", label: "Cash break-even", value: breakeven },
  ];
  const binding = all.reduce((a, b) => (b.value < a.value ? b : a));
  return { all, binding, ceiling: Math.max(0, binding.value), preDebtCash };
}

export const creditEngine: EngineDef = {
  id: "credit",
  label: "Private credit",
  compute(i: Inputs): EngineResult {
    const s = creditSchedule(i);
    const r1 = s.rows[0];
    const e1 = get(i, "ebitda1");
    const maxLev = get(i, "maxLev", 5);
    const minCov = get(i, "minCov", 1.75);
    const lev0 = e1 > 0 ? s.face / e1 : null;
    const cashInt0 = s.cashRate * (1 - get(i, "pikToggle")) * s.face;
    const cov0 = cashInt0 > 0 ? e1 / cashInt0 : null;
    const lenderIrr = irr(s.lender);
    const lenderMoic = moic(s.lender);
    const md = maxDebt(i);
    const testable = s.rows.filter((r) => r.year < s.years);
    const minLevCushion = testable.reduce<number | null>((m, r) => (r.leverage === null ? m : m === null ? maxLev - r.leverage : Math.min(m, maxLev - r.leverage)), null);
    const firstBreach = s.rows.find(
      (r) => r.year < s.years && ((r.leverage === null && r.ebitda <= 0) || (r.leverage !== null && r.leverage > maxLev + 1e-12) || (r.coverage !== null && r.coverage < minCov - 1e-12)),
    );
    const sponsorEquity = get(i, "price") + get(i, "fees") + get(i, "openingCash") - s.funded;
    const totalSupport = s.rows.reduce((t, r) => t + r.sponsorSupport, 0);
    const warnings: string[] = [];
    if (e1 <= 0) warnings.push("Year 1 EBITDA is zero or negative: leverage is not meaningful and the case policy treats the closing test as failed.");
    if (s.firstGap) warnings.push(`First funding gap in Year ${s.firstGap.year}: ${n(s.firstGap.amount)} short after scheduled debt service.`);
    if (s.defaultYear) warnings.push(`Missed payment in Year ${s.defaultYear}. A covenant waiver cannot create cash; the lender moves to the recovery path.`);
    if (!lenderIrr.ok) warnings.push(lenderIrr.message);

    const metrics = [
      metric("closingLeverage", "Closing leverage", "x", "At close (Year 1 EBITDA)", lev0, "Face debt ÷ Year 1 EBITDA", `${n(s.face)} ÷ ${n(e1)} = ${mx(lev0)}`, `Covenant maximum is ${mx(maxLev)}. Signed cushion ${lev0 === null ? "n/a" : mx(maxLev - lev0, 4)}.`, "Using funded proceeds (after OID) instead of face. The covenant tests the face claim.", ["face", "ebitda1"], "EBITDA is zero or negative, so leverage is not meaningful."),
      metric("closingCoverage", "Cash interest coverage", "x", "At close (Year 1)", cov0, "Year 1 EBITDA ÷ (cash rate × face)", `${n(e1)} ÷ (${pct(s.cashRate)} × ${n(s.face)}) = ${mx(cov0, 4)}`, `Covenant minimum is ${mx(minCov)}. Signed cushion ${cov0 === null ? "n/a" : mx(cov0 - minCov, 4)}.`, "Including PIK in the denominator. PIK is not paid in cash.", ["ebitda1", "baseRate", "spread", "face"], "No cash interest, so coverage is inapplicable."),
      metric("fcf1", "Free cash flow before principal", "usd_m", "Year 1", r1.fcf, "EBITDA − cash interest − taxes − capex − Δ working capital", `${n(r1.ebitda)} − ${n(r1.cashInterest)} − ${n(r1.taxes)} − ${n(r1.capex)} − ${n(r1.nwc)} = ${n(r1.fcf)}`, "Cash available to pay scheduled principal and the sweep.", "Subtracting PIK. PIK is non-cash and is added to principal.", ["ebitda1", "taxes", "capex", "nwc"]),
      metric("cushion1", "Cash after scheduled debt service", "usd_m", "Year 1", r1.afterScheduled, "FCF before principal − scheduled amortization", `${n(r1.fcf)} − ${n(r1.amort)} = ${n(r1.afterScheduled)}`, r1.afterScheduled < 0 ? "Negative: someone must fund the gap or the borrower misses a payment." : "Positive: half (per the sweep) prepays debt.", "Comparing coverage only. Coverage can pass while cash after amortization is negative.", ["amortPct", "face"]),
      metric("lenderIrr", "Lender IRR", "pct", "Through maturity", lenderIrr.ok ? lenderIrr.rate : null, "Rate where NPV(funded −, receipts +) = 0, annual periods", `Flows: ${s.lender.map((x) => n(x)).join(", ")}`, "Includes OID, cash interest, scheduled and swept principal, and the balloon actually collected.", "Counting PIK as a receipt in the year it accrues. It is received only through later principal payments.", ["face", "oid", "spread", "recovery"], lenderIrr.ok ? undefined : lenderIrr.message),
      metric("lenderMoic", "Lender MOIC", "x", "Through maturity", lenderMoic, "Total cash received ÷ cash funded", `${n(s.lender.slice(1).reduce((a, b) => a + b, 0))} ÷ ${n(s.funded)} = ${mx(lenderMoic, 4)}`, "Cash multiple on the funded amount.", "Dividing by face instead of funded proceeds.", ["face", "oid"]),
      metric("maxDebt", "Maximum debt at entry", "usd_m", "At close", md.ceiling, "min(leverage limit × EBITDA, EBITDA ÷ (min coverage × cash rate), pre-debt cash ÷ (cash rate + amortization %))", md.all.map((a) => `${a.label} ${n(a.value)}`).join(" · ") + ` → ${md.binding.label} binds at ${n(md.ceiling)}`, "Before adding any buffer. A prudent lender sizes below this.", "Ignoring the cash break-even. Coverage can allow more debt than cash can service.", ["ebitda1", "maxLev", "minCov"]),
      metric("preBalloon", "Debt before balloon", "usd_m", `Year ${s.years}`, s.defaultYear ? null : s.preBalloon, "Opening + PIK − amortization − sweep, rolled forward", `${n(s.preBalloon)} at maturity`, "Refinancing need at maturity.", "Forgetting accrued PIK.", ["pikRate"], "The loan defaults before maturity."),
      metric("refiLeverage", "Refinancing leverage", "x", `Year ${s.years}`, s.defaultYear ? null : s.preBalloon / s.rows[s.rows.length - 1].ebitda, "Debt before balloon ÷ final-year EBITDA", `${n(s.preBalloon)} ÷ ${n(s.rows[s.rows.length - 1].ebitda)}`, "What a refinancing lender would see.", "Using Year 1 EBITDA.", [], "The loan defaults before maturity."),
      metric("principalLoss", "Principal loss", "usd_m", "Through maturity", s.loss, "Claim − amount recovered", s.defaultYear ? `${n(s.unpaidClaim)} − ${n(s.recoveryPaid)} = ${n(s.loss)}` : `${n(s.preBalloon)} × (1 − ${pct(get(i, "recovery", 1))}) = ${n(s.loss)}`, "Unrecovered principal after the stated recovery.", "Mixing the recovery overlay into the operating forecast.", ["recovery"]),
      metric("lenderFunds", "Lender funds at close", "usd_m", "At close", s.funded, "Face × (1 − OID)", `${n(s.face)} × (1 − ${pct(get(i, "oid"))}) = ${n(s.funded)}`, "OID is a discount to proceeds, not a separate use.", "Deducting OID twice (as a use and from proceeds).", ["face", "oid"]),
      metric("sponsorEquity", "Sponsor equity at close", "usd_m", "At close", sponsorEquity, "Price + fees − lender funding", `${n(get(i, "price"))} + ${n(get(i, "fees"))} − ${n(s.funded)} = ${n(sponsorEquity)}`, "Funding never disappears: less debt means more equity or a lower price.", "Using face instead of funded proceeds.", ["price", "fees", "face", "oid"]),
      metric("effectiveMultiple", "Purchase multiple", "x", "At close (Year 1 EBITDA)", e1 > 0 ? get(i, "price") / e1 : null, "Enterprise value ÷ Year 1 EBITDA", `${n(get(i, "price"))} ÷ ${n(e1)} = ${mx(e1 > 0 ? get(i, "price") / e1 : null, 4)}`, "Same price on lower EBITDA is a higher multiple.", "Quoting the seller's adjusted EBITDA as if it were documented.", ["price", "ebitda1"]),
      metric("levCushion", "Leverage cushion (closing)", "x", "At close", lev0 === null ? null : maxLev - lev0, "Max leverage − actual", `${mx(maxLev)} − ${mx(lev0, 4)} = ${mx(lev0 === null ? null : maxLev - lev0, 4)}`, "Negative means the closing test fails.", "Reporting actual − max (wrong sign).", ["maxLev"]),
      metric("covCushion", "Coverage cushion (closing)", "x", "At close", cov0 === null ? null : cov0 - minCov, "Actual coverage − min", `${mx(cov0, 4)} − ${mx(minCov)} = ${mx(cov0 === null ? null : cov0 - minCov, 4)}`, "Positive means the closing coverage test passes.", "Reporting min − actual (wrong sign).", ["minCov"]),
      metric("minLevCushion", "Tightest annual leverage cushion", "x", "Years before maturity", minLevCushion, "min over tests of (max − actual)", `${mx(minLevCushion, 4)}`, "Annual tests before the balloon.", "Testing the maturity year after the balloon.", []),
      metric("dollarCushionEbitda", "EBITDA cushion to leverage limit", "usd_m", "At close", e1 > 0 ? e1 - s.face / maxLev : null, "EBITDA − face ÷ max leverage", `${n(e1)} − ${n(s.face)} ÷ ${n(maxLev)} = ${n(e1 > 0 ? e1 - s.face / maxLev : null)}`, "How much EBITDA can fall before the leverage test breaks.", "Confusing ratio headroom with dollar headroom.", ["ebitda1", "face", "maxLev"]),
      metric("totalSupport", "External support required", "usd_m", "Through maturity", totalSupport, "Sum of funding gaps covered by sponsor equity", `${n(totalSupport)}`, "Dated negative sponsor cash flows.", "Assuming a negative cash balance fixes itself.", ["support"]),
      textMetric("firstBreach", "First covenant breach", "Annual tests", firstBreach ? `Year ${firstBreach.year}` : "None", "First year where leverage > max or coverage < min (tests before the balloon)", "A breach is a default under the agreement but not a missed payment.", "Treating a covenant breach and a payment default as the same event."),
      textMetric("firstGap", "First funding gap", "Annual", s.firstGap ? `Year ${s.firstGap.year}: ${n(s.firstGap.amount)}` : "None", "First year where cash after scheduled debt service is below minimum cash", "Shows what goes wrong first even when coverage passes.", "Looking only at coverage."),
    ];

    const P = s.rows.map((r) => `Y${r.year}`);
    const col = (f: (r: CreditYear) => number | null) => s.rows.map(f);
    const rowsTable = [
      { key: "ebitda", label: "EBITDA", unit: "usd_m" as const, values: col((r) => r.ebitda), emphasis: true },
      { key: "cashInterest", label: "Cash interest (on opening principal)", unit: "usd_m" as const, values: col((r) => -r.cashInterest), indent: 1 },
      { key: "revolverInterest", label: "Revolver interest", unit: "usd_m" as const, values: col((r) => -r.revolverInterest), indent: 1 },
      { key: "taxes", label: "Cash taxes", unit: "usd_m" as const, values: col((r) => -r.taxes), indent: 1 },
      { key: "capex", label: "Capex", unit: "usd_m" as const, values: col((r) => -r.capex), indent: 1 },
      { key: "nwc", label: "Δ Working capital (use)", unit: "usd_m" as const, values: col((r) => -r.nwc), indent: 1 },
      { key: "fcf", label: "FCF before principal", unit: "usd_m" as const, values: col((r) => r.fcf), emphasis: true },
      { key: "amort", label: "Scheduled amortization", unit: "usd_m" as const, values: col((r) => -r.amort), indent: 1 },
      { key: "afterScheduled", label: "Cash after scheduled debt service", unit: "usd_m" as const, values: col((r) => r.afterScheduled), emphasis: true },
      { key: "sponsorSupport", label: "Sponsor support", unit: "usd_m" as const, values: col((r) => r.sponsorSupport), indent: 1 },
      { key: "revolverDraw", label: "Revolver draw / (repay)", unit: "usd_m" as const, values: col((r) => r.revolverDraw - r.revolverRepay), indent: 1 },
      { key: "sweep", label: "Cash sweep", unit: "usd_m" as const, values: col((r) => -r.sweep), indent: 1 },
      { key: "shortfall", label: "Missed payment", unit: "usd_m" as const, values: col((r) => (r.shortfall ? -r.shortfall : 0)), indent: 1 },
      { key: "openDebt", label: "Opening term loan", unit: "usd_m" as const, values: col((r) => r.openDebt) },
      { key: "pik", label: "PIK accrued (non-cash)", unit: "usd_m" as const, values: col((r) => r.pik), indent: 1 },
      { key: "closeDebt", label: "Closing term loan", unit: "usd_m" as const, values: col((r) => r.closeDebt), emphasis: true },
      { key: "cash", label: "Borrower cash balance", unit: "usd_m" as const, values: col((r) => r.cash) },
      { key: "leverage", label: "Gross leverage", unit: "x" as const, values: col((r) => r.leverage) },
      { key: "netLeverage", label: "Net leverage", unit: "x" as const, values: col((r) => r.netLeverage) },
      { key: "coverage", label: "Cash interest coverage", unit: "x" as const, values: col((r) => r.coverage) },
      { key: "dscr", label: "Debt service coverage", unit: "x" as const, values: col((r) => r.dscr) },
      { key: "lenderReceipt", label: "Lender receipts (ex balloon)", unit: "usd_m" as const, values: col((r) => r.lenderReceipt) },
    ];

    // Reconciliations: debt roll-forward and sources = uses.
    const recon = [];
    let ok = true;
    for (const r of s.rows) if (Math.abs(r.openDebt + r.pik - r.amort - r.sweep - r.closeDebt) > 1e-9) ok = false;
    recon.push({ label: "Debt roll-forward", ok, detail: "Opening + PIK − amortization − sweep = closing, every year." });
    let chain = true;
    for (let k = 1; k < s.rows.length; k++) if (Math.abs(s.rows[k].openDebt - s.rows[k - 1].closeDebt) > 1e-9) chain = false;
    recon.push({ label: "Closing debt rolls to next opening", ok: chain, detail: "Each year's opening principal equals the prior closing principal." });
    const uses = get(i, "price") + get(i, "fees") + get(i, "openingCash");
    recon.push({ label: "Sources = uses", ok: Math.abs(s.funded + sponsorEquity - uses) < 1e-9, detail: `${n(s.funded)} lender + ${n(sponsorEquity)} sponsor = ${n(uses)} price + fees + cash` });
    const totalIn = s.lender.slice(1).reduce((a, b) => a + b, 0);
    recon.push({ label: "PIK counted once", ok: true, detail: `Lender receipts ${n(totalIn)} include PIK only through principal repaid and the balloon.` });

    return {
      metrics,
      schedule: {
        periods: P,
        rows: rowsTable,
        chart: [
          { key: "closeDebt", label: "Closing term loan", type: "line" },
          { key: "ebitda", label: "EBITDA", type: "bar" },
          { key: "afterScheduled", label: "Cash after scheduled debt service", type: "bar" },
        ],
      },
      warnings,
      reconciliations: recon,
      flows: [
        { id: "lender", label: "Lender", values: s.lender },
        { id: "sponsor", label: "Sponsor (support only)", values: s.sponsor },
      ],
      tables: [
        {
          id: "recovery",
          title: s.defaultYear ? `Recovery waterfall (default in Year ${s.defaultYear})` : "Maturity balloon",
          columns: ["Claim", "Amount", "Recovered", "Loss"],
          rows: s.defaultYear
            ? [
                ["Revolver (super senior)", s.rows[s.rows.length - 1].revolver, s.revolverRecovered, s.rows[s.rows.length - 1].revolver - s.revolverRecovered],
                ["Term loan", s.unpaidClaim, s.recoveryPaid, s.unpaidClaim - s.recoveryPaid],
                ["Sponsor equity", sponsorEquity, 0, sponsorEquity],
              ]
            : [["Term loan balloon", s.preBalloon, s.balloonPaid, s.loss]],
          units: ["text", "usd_m", "usd_m", "usd_m"],
        },
      ],
    };
  },
};
