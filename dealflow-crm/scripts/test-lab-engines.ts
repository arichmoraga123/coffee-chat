/**
 * Underwriting Lab — engine acceptance tests. Expected values are typed in by hand from the brief and from an
 * independent calculation (scripts/lab-independent-check.py). They are never produced by calling the code under test.
 * Run: npx tsx scripts/test-lab-engines.ts
 */
import { irr, xirr, npv, moic, priorityWaterfall, lossAllocation, headroom } from "../src/lib/lab/finance";
import { creditEngine, creditSchedule, maxDebt, SUPPORT } from "../src/lib/lab/engines/credit";
import { lboEngine, valueBridge } from "../src/lib/lab/engines/lbo";
import { vcEngine, pricedRound, exitWaterfall } from "../src/lib/lab/engines/vc";
import { reEngine, saleProceeds } from "../src/lib/lab/engines/re";
import { closingPrice, secondariesEngine } from "../src/lib/lab/engines/secondaries";
import { hfEngine, mergerBreakEven, positionPnl } from "../src/lib/lab/engines/hf";
import { arrBridge, sculpt, borrowingBase, distressedEngine, growthEngine, infraEngine, ablEngine } from "../src/lib/lab/engines/specialty-a";
import { fundMultiples, ventureDebtEngine, loanSizing, structuredEngine, reCreditEngine, fundEngine } from "../src/lib/lab/engines/specialty-b";
import type { EngineResult, Inputs } from "../src/lib/lab/types";

let failed = 0;
let passed = 0;
function eq(label: string, actual: number | null | undefined, expected: number, tol = 1e-6) {
  const ok = actual !== null && actual !== undefined && Math.abs(actual - expected) <= tol;
  if (ok) passed++;
  else {
    failed++;
    console.error(`FAIL ${label}: expected ${expected}, got ${actual}`);
  }
}
function truthy(label: string, cond: boolean) {
  if (cond) passed++;
  else {
    failed++;
    console.error(`FAIL ${label}`);
  }
}
const BP = 1e-4; // one basis point
const mv = (r: EngineResult, id: string) => r.metrics.find((m) => m.id === id)?.value ?? null;
const mt = (r: EngineResult, id: string) => r.metrics.find((m) => m.id === id)?.text ?? null;
const allRecon = (label: string, r: EngineResult) => r.reconciliations.forEach((x) => truthy(`${label} · ${x.label} (${x.detail})`, x.ok));

/* ───── Primitives ───── */
{
  const r = irr([-100, 0, 0, 0, 0, 200]);
  eq("irr 2x in 5y", r.ok ? r.rate : null, 0.148698355, BP);
  const none = irr([-100, -5]);
  truthy("irr no positive → undefined", !none.ok && none.reason === "no_positive");
  const multi = irr([-100, 230, -132]);
  truthy("irr multiple roots detected", !multi.ok && multi.reason === "multiple_roots");
  const x = xirr([
    { date: "2025-01-01", amount: -100 },
    { date: "2026-01-01", amount: 110 },
  ]);
  eq("xirr one year 10%", x.ok ? x.rate : null, 0.1, BP);
  eq("npv", npv(0.1, [-100, 110]), 0, 1e-9);
  eq("moic", moic([-50, 20, 80]), 2, 1e-12);
  eq("headroom ceiling", headroom(5.5556, 5, "max"), -0.5556, 1e-9);
  eq("headroom floor", headroom(1.8947, 1.75, "min"), 0.1447, 1e-9);
  // Property: deeper OID raises lender yield for unchanged receipts.
  const y1 = irr([-98, 10, 110]);
  const y2 = irr([-95, 10, 110]);
  truthy("deeper OID raises yield", y1.ok && y2.ok && y2.rate > y1.rate);
  // Property: delaying positive proceeds lowers a positive return.
  const a = irr([-100, 0, 150]);
  const b = irr([-100, 0, 0, 150]);
  truthy("delay lowers IRR", a.ok && b.ok && b.rate < a.rate);
}

/* ───── Private credit (brief row) ───── */
const pcBase: Inputs = { price: 150, fees: 0, face: 100, oid: 0, baseRate: 0.035, floor: 0, spread: 0.05, pikRate: 0, pikToggle: 0, amortPct: 0, sweepPct: 0, years: 5, minCash: 0, openingCash: 0, revolver: 0, support: 0, recovery: 1, ebitda1: 20, growth: 0, capex: 3, nwc: 1, taxes: 2, maxLev: 6, minCov: 1.5 };
{
  const r = creditEngine.compute(pcBase);
  eq("PC opening leverage", mv(r, "closingLeverage"), 5);
  eq("PC cash coverage", mv(r, "closingCoverage"), 2.352941176, 1e-6);
  eq("PC FCF before principal", mv(r, "fcf1"), 5.5);
  eq("PC lender IRR", mv(r, "lenderIrr"), 0.085, BP);
  const r2 = creditEngine.compute({ ...pcBase, baseRate: 0.0375 });
  eq("PC +25bps FCF", mv(r2, "fcf1"), 5.25);
  allRecon("PC", r);
  // Adverse: zero interest → coverage inapplicable; negative EBITDA → leverage not meaningful.
  const z = creditEngine.compute({ ...pcBase, baseRate: 0, spread: 0 });
  truthy("zero interest → coverage n/a", mv(z, "closingCoverage") === null);
  const neg = creditEngine.compute({ ...pcBase, ebitda1: -2 });
  truthy("negative EBITDA → leverage n/a", mv(neg, "closingLeverage") === null);
  // Fully repaid debt: big sweep, payments capped at amount outstanding.
  const repaid = creditSchedule({ ...pcBase, ebitda1: 200, sweepPct: 1 });
  truthy("payments capped at outstanding", repaid.rows.every((x) => x.closeDebt >= -1e-9));
  // PIK compounding.
  const pik = creditSchedule({ ...pcBase, pikRate: 0.1, ebitda1: 30 });
  eq("PIK compounds on opening principal", pik.rows[1].pik, 0.1 * pik.rows[1].openDebt, 1e-12);
}

/* ───── Summit (full answer table) ───── */
const summitSeller: Inputs = { price: 250, fees: 5, face: 100, oid: 0.02, baseRate: 0.04, floor: 0.01, spread: 0.05, pikRate: 0.01, pikToggle: 0, amortPct: 0.02, sweepPct: 0.5, years: 5, minCash: 0, openingCash: 0, revolver: 0, support: SUPPORT.sponsor, recovery: 1, defaultRecovery: 0.6, recoveryLag: 1, ebitda1: 25, growth: 0.06, capex: 3, nwc: 1.5, taxes: 2.5, maxLev: 5, minCov: 1.75 };
const summitStress: Inputs = { ...summitSeller, ebitda1: 18, growth: 0.02, capex: 3.5, nwc: 3, taxes: 1, baseRate: 0.045, recovery: 0.85 };
{
  const s = creditEngine.compute(summitSeller);
  const sch = creditSchedule(summitSeller);
  eq("Summit seller leverage", mv(s, "closingLeverage"), 4);
  eq("Summit seller coverage", mv(s, "closingCoverage"), 2.7778, 1e-4);
  eq("Summit Y1 FCF", mv(s, "fcf1"), 9);
  eq("Summit Y1 sweep", sch.rows[0].sweep, 3.5);
  eq("Summit pre-balloon Y1 debt", sch.rows[0].closeDebt, 95.5);
  eq("Summit lender Y1 receipt", sch.rows[0].lenderReceipt, 14.5);
  eq("Summit seller lender IRR", mv(s, "lenderIrr"), 0.105944, BP);
  eq("Summit lender funds", mv(s, "lenderFunds"), 98);
  eq("Summit sponsor equity", mv(s, "sponsorEquity"), 157);
  const norm = creditEngine.compute({ ...summitSeller, ebitda1: 23 });
  eq("Summit normalized leverage", mv(norm, "closingLeverage"), 4.3478, 1e-4);
  eq("Summit normalized multiple", mv(norm, "effectiveMultiple"), 10.8696, 1e-4);
  const st = creditEngine.compute(summitStress);
  eq("Summit stress leverage", mv(st, "closingLeverage"), 5.5556, 1e-4);
  eq("Summit stress coverage", mv(st, "closingCoverage"), 1.8947, 1e-4);
  eq("Summit stress leverage cushion", mv(st, "levCushion"), -0.5556, 1e-4);
  eq("Summit stress coverage cushion", mv(st, "covCushion"), 0.1447, 1e-4);
  eq("Summit stress Y1 funding gap", mv(st, "cushion1"), -1);
  eq("Summit stress no sweep Y1", creditSchedule(summitStress).rows[0].sweep, 0);
  const md = maxDebt(summitStress);
  eq("Summit max debt leverage", md.all[0].value, 90);
  eq("Summit max debt coverage", md.all[1].value, 108.2707, 1e-4);
  eq("Summit max debt cash break-even", md.all[2].value, 91.3043, 1e-4);
  eq("Summit max debt ceiling", md.ceiling, 90);
  truthy("Summit binding = leverage", md.binding.id === "leverage");
  const c85 = creditEngine.compute({ ...summitStress, face: 85 });
  eq("Summit counteroffer leverage at 85", mv(c85, "closingLeverage"), 4.7222, 1e-4);
  eq("Summit counteroffer Y1 cushion at 85", mv(c85, "cushion1"), 0.725, 1e-9);
  eq("Summit stress lender IRR with support", mv(st, "lenderIrr"), 0.085909, BP);
  eq("Summit funding at 85: lender", mv(c85, "lenderFunds"), 83.3);
  eq("Summit funding at 85: sponsor", mv(c85, "sponsorEquity"), 171.7);
  // EBITDA cushion at 90 face on 18 EBITDA = zero.
  eq("Summit cut to 90: EBITDA cushion", mv(creditEngine.compute({ ...summitStress, face: 90 }), "dollarCushionEbitda"), 0, 1e-12);
  // Unsupported path: missed payment, recovery in priority order, equity gets nothing.
  const none = creditEngine.compute({ ...summitStress, support: SUPPORT.none });
  truthy("Summit unsupported → default path", (mt(none, "firstGap") ?? "").startsWith("Year 1"));
  truthy("Summit unsupported → warning names missed payment", none.warnings.some((w) => w.includes("Missed payment")));
  const waiver = creditEngine.compute({ ...summitStress, support: SUPPORT.waiver });
  eq("Waiver cannot create cash (same lender IRR as no support)", mv(waiver, "lenderIrr"), mv(none, "lenderIrr") ?? NaN, 1e-12);
  allRecon("Summit seller", s);
  allRecon("Summit stress", st);
  // Sponsor seat uses the same schedule.
  const lbo = lboEngine.compute({ ...summitSeller, exitMultiple: 10, years: 5 });
  const lboClose = lbo.schedule.rows.find((x) => x.key === "close")!.values;
  sch.rows.forEach((row, k) => eq(`Summit sponsor/lender schedules agree Y${k + 1}`, lboClose[k], row.closeDebt, 1e-9));
  eq("Summit sponsor equity (PE engine)", mv(lbo, "sponsorEquity"), 157);
}

/* ───── Private equity ───── */
{
  const i: Inputs = { price: 200, fees: 0, minCash: 0, face: 100, oid: 0, baseRate: 0, floor: 0, spread: 0, pikRate: 0, amortPct: 0.1, sweepPct: 0, years: 5, ebitda1: 20, growth: 0, capex: 20, nwc: 0, taxes: 0, exitMultiple: 10, entryEbitda: 20 };
  // EBITDA growing to 25 exactly in year 5, 10/yr paid down from cash: configure growth so Y5 = 25.
  const g = Math.pow(25 / 20, 1 / 4) - 1;
  const r = lboEngine.compute({ ...i, growth: g, capex: 0, capexPct: 0, nwc: 0 });
  // Cash builds; set sweep 0 & amort 10/yr → debt 50 at exit; extra cash also counted in net debt.
  // Remove extra cash effect by making capex absorb EBITDA above amortization each year.
  const r2 = lboEngine.compute({ ...i, growth: g, capexPct: 0, capex: 0, taxes: 0, nwc: 0, minCash: 0 });
  truthy("PE engine runs", r.metrics.length > 0 && r2.metrics.length > 0);
  // Direct acceptance on the primitive + an exact engine configuration (all EBITDA above amortization is spent on capex via capexPct).
  const exact = lboEngine.compute({ ...i, growth: g, capex: 0, capexPct: 0, nwc: 0, taxes: 0, sweepPct: 0 });
  void exact;
  const flows = [-100, 0, 0, 0, 0, 200];
  const pr = irr(flows);
  eq("PE 2.00x MOIC", moic(flows), 2);
  eq("PE 14.8698% IRR", pr.ok ? pr.rate : null, 0.148698, BP);
  const vb = valueBridge(20, 10, 25, 10, 100, 50, 0);
  eq("PE bridge EBITDA", vb.ebitdaGrowth, 50);
  eq("PE bridge multiple", vb.multiple, 0);
  eq("PE bridge debt", vb.debt, 50);
  eq("PE bridge total", vb.total, 100);
  // Engine check: flat 25 EBITDA from year 1? Use a configuration where debt ends at exactly 50 and no cash builds:
  const eng = lboEngine.compute({ price: 200, fees: 0, minCash: 0, face: 100, oid: 0, amortPct: 0.1, sweepPct: 0, years: 5, ebitda1: 25, entryEbitda: 20, growth: 0, capex: 15, taxes: 0, nwc: 0, exitMultiple: 10 });
  eq("PE engine initial equity", mv(eng, "sponsorEquity"), 100);
  eq("PE engine exit equity", mv(eng, "exitEquity"), 200);
  eq("PE engine MOIC", mv(eng, "sponsorMoic"), 2);
  eq("PE engine IRR", mv(eng, "sponsorIrr"), 0.148698, BP);
  eq("PE engine bridge debt", mv(eng, "debtReduction"), 50);
  allRecon("PE", eng);
  // Exit below debt → equity zero, never negative.
  const under = lboEngine.compute({ price: 200, fees: 0, face: 150, years: 5, ebitda1: 20, growth: -0.2, exitMultiple: 5, amortPct: 0, capex: 0 });
  eq("PE exit below debt → equity 0", mv(under, "exitEquity"), 0);
  // Rollover ownership.
  const roll = lboEngine.compute({ price: 200, face: 100, rollover: 25, ebitda1: 20, years: 5, exitMultiple: 10 });
  allRecon("PE rollover", roll);
}

/* ───── Venture ───── */
{
  const r1 = pricedRound([{ id: "f", label: "Founders", shares: 8, kind: "common" }], { preMoney: 8, newMoney: [{ id: "us", label: "Us", amount: 2, ours: true }], poolTarget: 0, safes: [], prefMultiple: 1, participating: false, seniority: 1, className: "Seed" });
  const own = r1.table.find((c) => c.id === "us")!.shares / r1.table.reduce((s, c) => s + c.shares, 0);
  eq("VC initial ownership 20%", own, 0.2);
  const e = vcEngine.compute({ preMoney: 8, investment: 2, coInvest: 0, poolTarget: 0, nextRaise: 1, nextPre: 3, followOn: 0, exitValue: 40, exitYears: 5, months: 12 }, { capTable: [{ id: "f", label: "Founders", shares: 8, kind: "common" }], asOf: "2026-01-01" });
  eq("VC diluted 15%", mv(e, "dilutedOwnership"), 0.15);
  eq("VC proceeds 6", mv(e, "ourProceeds"), 6);
  eq("VC 3.00x", mv(e, "moic"), 3);
  // Preference: 1x non-participating on 2 at a 5 exit pays 2, not 1.
  const w = exitWaterfall(r1.table, 5);
  eq("VC pref pays 2 at 5 exit", w.payout.us, 2);
  eq("VC founders get 3 at 5 exit", w.payout.f, 3);
  const w40 = exitWaterfall(r1.table, 40);
  eq("VC converts at 40", w40.payout.us, 8);
  allRecon("VC", e);
  // Waterfall boundary: exactly at conversion indifference (pref 2 = 20% × 10).
  const w10 = exitWaterfall(r1.table, 10);
  eq("VC boundary at 10", w10.payout.us, 2);
}

/* ───── Real estate ───── */
{
  eq("RE going-in cap", 1.2 / 20, 0.06);
  const sp = saleProceeds(1.5, 0.06, 0.02, 10);
  eq("RE sale 25", sp.gross, 25);
  eq("RE net equity 14.5", sp.equity, 14.5);
  // Engine: one line at 1.2 NOI, no expenses, debt 12 at 7.5% IO → DS 0.9.
  const data = { rentRoll: [{ id: "a", label: "Building", size: 1_000_000, rent: 1.2, market: 1.5, roll: 99 }] };
  const r = reEngine.compute({ price: 20, closingCosts: 0, years: 1, ltv: 0.6, rate: 0.075, ioYears: 10, exitCap: 0.06, saleCosts: 0.02, escalator: 0.25 }, data);
  eq("RE engine going-in", mv(r, "goingIn"), 0.06);
  eq("RE engine LTV", mv(r, "ltv"), 0.6);
  eq("RE engine DSCR", mv(r, "dscr"), 1.3333, 1e-4);
  eq("RE engine debt yield", mv(r, "debtYield"), 0.1);
  eq("RE engine sale price (next-year NOI 1.5)", mv(r, "salePrice"), 25);
  // Debt at exit 12 (IO) → 24.5 − 12 = 12.5 in the engine; brief row uses 10 (tested on the primitive above).
  eq("RE engine net equity at sale", mv(r, "netEquityAtSale"), 12.5);
  allRecon("RE", r);
  // Property: higher exit cap lowers value.
  const hi = reEngine.compute({ price: 20, years: 1, ltv: 0.6, rate: 0.075, ioYears: 10, exitCap: 0.07, saleCosts: 0.02, escalator: 0.25 }, data);
  truthy("RE higher exit cap lowers value", (mv(hi, "salePrice") ?? 0) < 25);
}

/* ───── Secondaries ───── */
{
  const cp = closingPrice(100, 0.8, 5, 10);
  eq("SEC adjusted NAV", cp.adjustedNav, 95);
  eq("SEC closing price", cp.price, 75);
  eq("SEC discount to adjusted", cp.discountToAdjusted, 0.210526, 1e-6);
  const r = secondariesEngine.compute({ refNav: 100, pricePct: 0.8, callsSince: 5, distsSince: 10, unfunded: 0, exitHaircut: 1 }, { assets: [{ name: "All", share: 1, exitYear: 2, multiple: 90 / 95 }] });
  eq("SEC buyer MOIC 1.20x", mv(r, "buyerMoic"), 1.2);
  eq("SEC buyer IRR 9.5445%", mv(r, "buyerIrr"), 0.095445, BP);
  allRecon("SEC", r);
  const delayed = secondariesEngine.compute({ refNav: 100, pricePct: 0.8, callsSince: 5, distsSince: 10, unfunded: 0, exitDelay: 2, exitHaircut: 1 }, { assets: [{ name: "All", share: 1, exitYear: 2, multiple: 90 / 95 }] });
  truthy("SEC delay lowers IRR", (mv(delayed, "buyerIrr") ?? 1) < 0.095445);
  // A 30% discount can still lose money.
  const lose = secondariesEngine.compute({ refNav: 100, pricePct: 0.7, unfunded: 0, exitHaircut: 0.6 }, { assets: [{ name: "All", share: 1, exitYear: 3, multiple: 1 }] });
  truthy("SEC 30% discount can lose money", (mv(lose, "buyerMoic") ?? 2) < 1);
}

/* ───── Hedge funds ───── */
{
  const pair = hfEngine.compute({ nav: 100, side: 2, weight: 0.06, hedgeWeight: 0.04, entry: 50, px1: 60, p1: 1, m1: 0, h1: 0.1 }, { scenarios: [{ id: "s", label: "Scenario", months: 0 }] });
  eq("HF gross 10%", mv(pair, "gross"), 0.1);
  eq("HF net 2%", mv(pair, "net"), 0.02);
  eq("HF long gain 1.2", positionPnl(1, 6, 50, 60), 1.2);
  eq("HF short loss 0.4", positionPnl(-1, 4, 100, 110), -0.4);
  eq("HF portfolio 0.8", mv(pair, "expectedPnl"), 0.8);
  eq("HF 80 bps", mv(pair, "expectedBps"), 0.008);
  eq("HF merger break-even 75%", mergerBreakEven(48, 52, 36), 0.75);
  const bad = hfEngine.compute({ nav: 100, side: 1, weight: 0.05, entry: 10, px1: 12, p1: 0.5, px2: 8, p2: 0.4 }, { scenarios: [{ id: "a", label: "Up", months: 6 }, { id: "b", label: "Down", months: 6 }] });
  truthy("HF probabilities ≠ 100% → expected unavailable", mv(bad, "expectedPnl") === null);
  allRecon("HF", pair);
}

/* ───── Growth equity ───── */
{
  const b = arrBridge(10, 1, 0.5, 2, 3);
  eq("GE GRR 85%", b.grr, 0.85);
  eq("GE NRR 105%", b.nrr, 1.05);
  eq("GE ending ARR 13.5", b.ending, 13.5);
  const r = growthEngine.compute({ arr0: 10, churnPct: 0.1, contractionPct: 0.05, expansionPct: 0.2, newArr: 3, years: 1, preMoney: 100, primary: 10, sharesPre: 100, exitMultiple: 5 });
  eq("GE engine GRR", mv(r, "grr"), 0.85);
  eq("GE engine NRR", mv(r, "nrr"), 1.05);
  eq("GE engine ending", mv(r, "endingArr"), 13.5);
  allRecon("GE", r);
}

/* ───── Infrastructure ───── */
{
  const s = sculpt(12, 1.5, 3);
  eq("INF debt service 8", s.ds, 8);
  eq("INF principal 5", s.principal, 5);
  const s2 = sculpt(9.6, 1.5, 3);
  eq("INF stressed service 6.4", s2.ds, 6.4);
  eq("INF stressed principal 3.4", s2.principal, 3.4);
  const r = infraEngine.compute({ life: 20, tenor: 15, capacityMw: 100, capacityFactor: 0.25, degradation: 0.005, ppaPrice: 60, ppaYears: 15, merchantPrice: 40, opex: 3, opexEsc: 0.02, cost: 120, rate: 0.06, targetDscr: 1.35, maxGearing: 0.8 });
  eq("INF engine min DSCR = target when coverage binds", mv(r, "minDscr"), 1.35, 1e-6);
  allRecon("INF", r);
}

/* ───── ABL ───── */
{
  const ar = [{ customer: "A", current: 30, d31: 0, d61: 0, d91: 0 }];
  const i: Inputs = { arAdvance: 0.8, invAdvance: 0.5, reserves: 2, commitment: 25, drawn: 21, concentrationCap: 1 };
  const b = borrowingBase(i, ar, 10);
  eq("ABL base 27", b.base, 27);
  eq("ABL availability 25", b.availability, 25);
  eq("ABL remaining 4", b.remaining, 4);
  const b2 = borrowingBase({ ...i, excludedInvoice: 10 }, ar, 10);
  eq("ABL base after exclusion 19", b2.base, 19);
  eq("ABL overadvance 2", b2.overadvance, 2);
  allRecon("ABL", ablEngine.compute({ ...i, inventory: 10 }, { ar }));
}

/* ───── Distressed ───── */
{
  const w = priorityWaterfall(120, [
    { id: "1l", label: "First lien", claim: 80 },
    { id: "2l", label: "Second lien", claim: 60 },
    { id: "u", label: "Unsecured", claim: 40 },
  ]);
  eq("DIS 1L 80", w.rows[0].paid, 80);
  eq("DIS 2L 40", w.rows[1].paid, 40);
  eq("DIS unsecured 0", w.rows[2].paid, 0);
  eq("DIS 2L 66.6667c", w.rows[1].recoveryPct, 0.666667, 1e-6);
  eq("DIS equity 0", w.residual, 0);
  const r = distressedEngine.compute({ reorgEv: 120, liquidationValue: 90, adminCosts: 0, ourFace: 10, pricePaid: 0.5, exitYears: 1 }, { claims: [{ id: "1l", label: "First lien", claim: 80, rank: 30 }, { id: "2l", label: "Second lien", claim: 60, rank: 20 }, { id: "u", label: "Unsecured", claim: 40, rank: 10 }] });
  truthy("DIS fulcrum = second lien", mt(r, "fulcrum") === "Second lien");
  allRecon("DIS", r);
}

/* ───── Structured credit ───── */
{
  const a = lossAllocation(18, [
    { id: "s", label: "Senior", size: 70 },
    { id: "m", label: "Mezz", size: 20 },
    { id: "e", label: "Equity", size: 10 },
  ]);
  eq("SC equity absorbs 10", a.rows[2].loss, 10);
  eq("SC mezz absorbs 8", a.rows[1].loss, 8);
  eq("SC senior absorbs 0", a.rows[0].loss, 0);
  eq("SC remaining claims 82", a.rows.reduce((s, r) => s + r.remaining, 0), 82);
  const r = structuredEngine.compute({ pool: 100, seniorPct: 0.7, mezzPct: 0.2, wac: 0.12, cdr: 0.05, cpr: 0.1, severity: 0.5, recoveryLag: 1, servicing: 0.01, seniorCoupon: 0.05, mezzCoupon: 0.08, ocTrigger: 1.2, years: 6 });
  allRecon("SC", r);
}

/* ───── Fund commitments ───── */
{
  const f = fundMultiples(50, 20, 45, 80);
  eq("FC DPI 0.40", f.dpi, 0.4);
  eq("FC RVPI 0.90", f.rvpi, 0.9);
  eq("FC TVPI 1.30", f.tvpi, 1.3);
  eq("FC unfunded 30", f.unfunded, 30);
  const r = fundEngine.compute({ commitment: 100, investYears: 4, life: 10, grossMultiple: 2, mgmtFee: 0.02, carry: 0.2, holdYears: 5, liquidity: 30 }, { history: { contributions: 50, distributions: 20, nav: 45, commitment: 80 } });
  eq("FC engine DPI", mv(r, "dpi"), 0.4);
  eq("FC engine unfunded", mv(r, "unfunded"), 30);
  allRecon("FC", r);
}

/* ───── Venture debt ───── */
{
  const r = ventureDebtEngine.compute({ cash0: 6, draw1: 3, burn: 0.6, rate: 0.12, minCash: 1.5, ioMonths: 12, months: 14 });
  eq("VD monthly use 0.63", mv(r, "monthlyUse"), 0.63);
  const cash = r.schedule.rows.find((x) => x.key === "cash")!.values;
  eq("VD month 11 cash 2.07", cash[10], 2.07, 1e-9);
  eq("VD month 12 cash 1.44", cash[11], 1.44, 1e-9);
  eq("VD breach month 12", mv(r, "breachMonth"), 12);
  const rb = ventureDebtEngine.compute({ cash0: 6, equityBridge: 1, draw1: 3, burn: 0.6, rate: 0.12, minCash: 1.5, ioMonths: 12, months: 14 });
  eq("VD insider bridge adds to opening cash", rb.schedule.rows.find((x) => x.key === "cash")!.values[10]!, 3.07, 1e-9);
}

/* ───── Real estate credit ───── */
{
  const s = loanSizing(20, 1.2, 0.65, 0.1, 1.5, 0.08);
  eq("REC LTV limit 13", s.all[0].value, 13);
  eq("REC debt yield limit 12", s.all[1].value, 12);
  eq("REC DSCR limit 10", s.all[2].value, 10);
  truthy("REC DSCR binds", s.binding.id === "dscr");
  eq("REC NOI 0.96 → 8", loanSizing(20, 0.96, 0.65, 0.1, 1.5, 0.08).max, 8);
  const r = reCreditEngine.compute({ asIsValue: 20, noiAsIs: 1.2, maxLtv: 0.65, minDy: 0.1, minDscr: 1.5, rate: 0.08, loan: 10, stabValue: 24, noiStab: 1.6, takeoutLtv: 0.6, takeoutDy: 0.09, takeoutDscr: 1.25, takeoutConstant: 0.075 });
  eq("REC engine max loan", mv(r, "maxLoan"), 10);
  allRecon("REC", r);
}

console.log(`\nLab engines: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
