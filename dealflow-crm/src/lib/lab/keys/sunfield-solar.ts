import type { CaseKey } from "../types";
import { fmt } from "../format";
import { sunfieldSolar } from "../cases/sunfield-solar";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const SUNFIELD_EVENT: CaseKey["event"] = {
  id: "grid-delay",
  date: "2026-11-04",
  title: "Grid upgrade slips two years",
  body:
    "4 November 2026: the regional utility tells Sunfield that the substation upgrade the project needs is now scheduled for Q3 2029, not Q3 2027. Commercial operation moves from January 2028 to January 2030.\n\nThe PPA still expires on 31 December 2045, so the project will have 16 contracted years, not 18. Extra standby, insurance and interest during construction add 0.2% of cost for each month of delay. Sunfield asks Northgate to keep the $164M loan.",
  changes: { delayMonths: 24, capacityFactor: 0.225 },
  changeNotes: ["Construction is 24 months late: two PPA years are lost and the project cost rises 4.8%.", "Coverage is tested on the P90 yield: Northgate's sizing case."],
  question: "Contracted revenue just shrank while the loan stayed the same. Support, resize or pass?",
  paths: [
    { id: "resize", label: "Resize the loan and require sponsor equity", consequence: "Coverage stays above the lock-up level; the sponsor funds the delay cost." },
    { id: "support", label: "Keep the loan as signed", consequence: "Coverage drops below 1.20x and equity distributions lock up for years." },
    { id: "pass", label: "Withdraw", consequence: "Defensible if the sponsor can't fund more equity, but the asset still covers a smaller loan." },
  ],
};

export const sunfieldSolarKey: CaseKey = {
  caseId: "sunfield-solar",
  checkpoints: {
    caseChoice: { kind: "choice", correct: ["p90"], feedback: { p50: "P50 is missed half the time. Debt has to be paid in poor years, and Northgate's policy is P90.", p99: "P99 is a stress test, not the sizing case. Sizing on it would make the loan uncompetitive.", avg: "There's no basis for averaging. Policy is the one-year P90." }, worked: "Size on the one-year P90 (22.5%), which the project beats nine years in ten. P50 (24.5%) is the equity investors' case.", hints: ["Which case is the project expected to beat in nine years out of ten?", "Read Northgate's credit policy.", "The one-year P90."] },
    evidence: { kind: "evidence", required: ["policy:sizing"], alternatives: [["request:sizing"], ["yield:fn0"]], accepted: ["policy:sizing", "request:sizing", "yield:fn0", "yield:p90", "yield:p50"], worked: "The policy row 'Sizing DSCR 1.30x on the one-year P90', against the request's 'Sizing basis: 1.30x DSCR on P50'.", hints: ["Compare the request with the policy.", "Look for the sizing basis.", "Pin the policy sizing row or the request's sizing basis."] },
    gen: { kind: "numeric", answer: 394.2, tolerance: { abs: 0.5 }, mistakes: [{ value: 429.24, code: "stale", message: "That's the P50. Use the one-year P90 (22.5%)." }, { value: 394200, code: "unit", message: "Answer in thousand MWh: 394,200 MWh = 394.2." }, { value: 359.16, code: "wrong", message: "That's the P99." }], worked: "200 MW × 8,760 hours × 22.5% = 394,200 MWh = 394.2 thousand MWh.", hints: ["Generation = capacity × hours × capacity factor.", "8,760 hours a year.", "200 × 8.76 × 0.225."] },
    cfads: { kind: "numeric", answer: 20.623, tolerance: { abs: 0.05 }, mistakes: [{ value: 22.9006, code: "stale", message: "That uses P50 generation. Use P90." }, { value: 25.623, code: "wrong", message: "Deduct operating costs: CFADS is after opex." }, { value: 12.6144, code: "wrong", message: "Use the PPA price ($65), not the merchant price." }], worked: "394.2 thousand MWh × $65 = $25.62M of revenue. Less $5.0M opex = $20.62M CFADS.", hints: ["Revenue = generation × PPA price.", "Mind the units: thousand MWh × $/MWh = $ thousands.", "25.62 − 5.0."] },
    capacity: { kind: "numeric", answer: 150.875, tolerance: { abs: 0.5 }, mistakes: [{ value: 164, code: "stale", message: "That's the P50 request, capped at 80% gearing. On P90 at 1.30x, coverage binds first." }, { value: 165.5, code: "wrong", message: "Don't size on year-1 CFADS × an annuity factor: CFADS falls as panels degrade and costs rise. Sculpt to each year's CFADS." }], worked: "Debt = Σ (CFADS_t ÷ 1.30) ÷ 1.065^t over 18 years ≈ $150.9M on P90. On P50 coverage would allow more, but 80% gearing caps it at $164M.", hints: ["Use the 'Debt capacity at target DSCR' metric on the base (P90) case.", "Each year's debt service = CFADS ÷ 1.30, discounted at 6.5%.", "About $151M."] },
    predict: { kind: "prediction", answer: 1.0559, tolerance: { abs: 0.1 }, worked: "A P99 year cuts revenue about 9% against the P90 sizing case, while debt service is fixed by the $164M loan. Coverage falls to about 1.06x: barely above 1.0, with no margin for opex surprises.", hints: ["The loan was sized above P90 capacity to start with.", "A P99 year is another 9% less generation.", "Just above 1.0x."] },
    terms: { kind: "terms", worked: "Lend about $150–155M over 18 years with a 6-month reserve: sized at 1.30x on P90 ($150.9M), coverage after the 24-month delay is 1.25x at $150.9M and 1.21x at $155M. The most that keeps 1.20x after the delay is about $156.8M. The developer's $164M falls to 1.15x.", grade: mandateGrader(sunfieldSolar.tests, { passDecisions: ["none"], bonus: (ctx) => ((ctx.inputs.tenor ?? 18) > 18 ? { points: -0.15, note: "A tenor beyond the PPA puts merchant years inside the loan, against policy." } : (ctx.inputs.dsraMonths ?? 6) >= 6 ? { points: 0.05, note: "You kept a six-month debt service reserve." } : null) }), hints: ["Size on P90, then test the delay.", "Use the solver for the largest loan that keeps 1.20x.", "About $150–156M."] },
    eventDscr: { kind: "numeric", answer: 1.1474, tolerance: { abs: 0.01 }, mistakes: [{ value: 1.196, code: "stale", message: "That's before the delay. Use the 'After event' scenario." }, { value: 1.3, code: "wrong", message: "Sculpting holds coverage at the target only if the loan shrinks. A signed $164M doesn't." }], worked: "Two contracted years are lost, so the PV of CFADS over the tenor falls. With the loan fixed at $164M, coverage drops to about 1.15x: below the 1.20x lock-up.", hints: ["Open the 'After event' scenario on the developer's $164M.", "Read the minimum DSCR.", "About 1.15x."] },
    revised: { kind: "choice", correct: ["resize"], feedback: { support: "At $164M coverage falls to about 1.15x after the delay, below the lock-up. 'Sponsor support' isn't in the documents.", tenor: "Extending past 2045 puts merchant revenue inside the loan, against policy, and it's the riskiest cash flow.", pass: "Too strong: the project still supports about $145–157M. Resize instead." }, worked: "Resize the loan to about $150–156M so coverage stays above 1.20x after the delay, and require the sponsor to fund the delay cost (about 4.8% of $205M ≈ $9.8M) as equity.", hints: ["What is the largest loan that keeps 1.20x after the delay?", "Who should fund the extra construction cost?", "Resize and require equity."] },
    defend: { kind: "text", sample: "We lend $152M over 18 years with a six-month reserve. I sized on the P90 yield, as our policy requires: at 1.30x on P90 the project supports $150.9M, not the $164M the developer sized on P50. The grid delay costs two contracted years because the PPA ends on a fixed date in 2045; after it, minimum DSCR on $152M is 1.24x, above our 1.20x lock-up. At $164M it would be 1.15x. The sponsor funds the roughly $10M delay cost as equity, and the construction contract's delay damages are assigned to us.", worked: "Self-assessed against the rubric.", hints: ["Lead with the amount and the sizing case.", "Explain the fixed PPA end date.", "Give the stressed DSCR and the sponsor requirement."] },
  },
  diligence: {
    grid: { id: "grid", kind: "risk", response: "The utility's letter says the upgrade is 'planned for Q3 2027, subject to regulatory approval and equipment availability'. Nothing is committed.", why: "The grid date is the biggest schedule risk, and it's outside the developer's control." },
    ppaDelay: { id: "ppaDelay", kind: "risk", response: "No. Section 3.2: the term ends on 31 December 2045 regardless of the commercial operation date.", why: "Every month of delay is a month of contracted revenue lost forever." },
    offtaker: { id: "offtaker", kind: "data", response: "Crestline is rated A− and has 30 years of rate-regulated revenue.", why: "Offtaker credit is solid: the risk is volume and timing, not payment." },
    epc: { id: "epc", kind: "data", response: "The construction contractor pays delay damages of $50,000 a day, capped at 10% of the contract price, but not for delays caused by the utility.", why: "A grid delay isn't covered: the sponsor bears it." },
    curtail: { id: "curtail", kind: "data", response: "The node was curtailed 1.2% of hours last year; the yield report deducts 1.5%.", why: "Curtailment is already in the P90." },
    merchant: { id: "merchant", kind: "unavailable", response: "The market adviser won't publish a P90 merchant price beyond 2040.", why: "The merchant tail is too uncertain to lend against: keep it outside the tenor." },
    sponsor: { id: "sponsor", kind: "data", response: "Sunfield Renewables has $40M of corporate liquidity and a parent guarantee facility for construction overruns.", why: "The sponsor can fund a delay cost of about $10M." },
  },
  topDiligence: ["ppaDelay", "grid", "epc"],
  discrepancy: { title: "The developer sized the loan on P50; Northgate sizes on P90", resolution: "On the one-year P90 the project supports $150.9M at 1.30x, not $164M. The $164M loan starts at 1.20x on P90 and falls to 1.15x if the grid connection is two years late, because the PPA ends on a fixed date. Lend about $150–156M.", exhibit: "request" },
  adjustments: { p50: "Not supported: Northgate's policy sizes on the one-year P90. P50 is missed half the time." },
  negotiate: negotiator([
    { when: (t) => (t.debtRequest ?? 164) < 145, outcome: "reject", message: "Below $145M the equity return doesn't work. We'll take another bank's P50 terms.", why: "The developer's walk-away is $145M." },
    { when: (t) => (t.tenor ?? 18) < 16, outcome: "counter", message: "A short tenor kills the equity return. We need to match the PPA.", counter: (t) => ({ ...t, tenor: 18 }), why: "The developer needs the tenor to match the PPA." },
    { when: (t) => (t.dsraMonths ?? 6) > 6, outcome: "counter", message: "Six months of reserve is market. We won't trap more cash.", counter: (t) => ({ ...t, dsraMonths: 6 }), why: "Market standard reserve." },
    { when: (t) => (t.debtRequest ?? 164) < 160, outcome: "accept", message: "Fine. We'll fund the gap with equity if we have to.", why: "Above the developer's $145M floor." },
  ], "Agreed at that amount.", "The developer accepts any loan of at least $145M with an 18-year tenor."),
  event: SUNFIELD_EVENT,
  challenges: [
    metricChallenge({ id: "dscr", persona: "ic", when: () => true, metric: "minDscr", which: "stress", unit: "x", tol: { abs: 0.01 }, prompt: () => "After the 24-month delay, what is the minimum DSCR on your frozen loan?", guide: (c) => `${fmt(c.metric("minDscr", "stress"), "x")} against the 1.20x lock-up.` }),
    metricChallenge({ id: "contracted", persona: "am", when: () => true, metric: "contractedYears", which: "stress", unit: "years", tol: { abs: 0.05 }, prompt: () => "How many contracted years does the project have after the delay?", guide: (c) => `${fmt(c.metric("contractedYears", "stress"), "years")}: the PPA end date doesn't move.` }),
    textChallenge({ id: "p50", persona: "ic", when: (c) => (c.adjustments.p50 ?? "accept") === "accept", prompt: "You sized on the P50. How often does the project miss it?", guide: "Half the time. Debt must be paid in poor years, so policy sizes on the one-year P90." }),
    textChallenge({ id: "merchant", persona: "capital", when: () => true, prompt: "Why not extend the tenor to 20 years and use the merchant tail?", guide: "Merchant revenue after 2045 is uncontracted and the adviser won't give a P90 for it. Policy keeps it outside the loan." }),
  ],
  fallbackChallenges: [
    { id: "delayCost", persona: "am", prompt: "How much does a 24-month delay add to the project cost?", answer: { value: 9.84, unit: "usd_m", tolerance: { abs: 0.05 } }, guide: "$205M × 0.2% × 24 = $9.84M, to be funded as sponsor equity." },
    { id: "llcr", persona: "capital", prompt: "Why are the minimum DSCR and the loan-life coverage ratio the same here?", guide: "Debt service is sculpted to CFADS, so every year has the same coverage; the PV of CFADS ÷ debt equals that ratio." },
  ],
  interview: [
    { q: "What is CFADS?", a: "Cash flow available for debt service: revenue less operating costs and taxes, before any debt payments. It's what the lender is repaid from." },
    { q: "What is sculpted debt?", a: "Debt service set each year to CFADS ÷ the target DSCR, so repayments rise and fall with cash flow. Debt size is the PV of that service at the loan rate." },
    { q: "Why do lenders size on P90 and equity on P50?", a: "Lenders have capped upside and need to be repaid in poor years, so they use a case the project beats nine years in ten. Equity gets the upside and uses the median." },
    { q: "What is loan-life coverage (LLCR)?", a: "The NPV of CFADS over the remaining loan life divided by outstanding debt. It shows the cushion over the whole loan, not just one year." },
    { q: "Why does a construction delay hurt a contracted project?", a: "If the contract ends on a fixed date, each month of delay is a month of contracted revenue lost, and costs rise during the delay." },
  ],
  defensible: [
    { decision: "Lend about $150–156M on P90 with an 18-year tenor", when: "Minimum DSCR stays above 1.20x after the 24-month delay and gearing is well under 80%." },
    { decision: "Pass", when: "If the developer insists on $160M or more, or won't fund the delay cost as equity." },
  ],
  drills: {},
  fixtures: [
    { label: "Year-1 P90 generation (k MWh)", value: 394.2, unit: "mwh_k" },
    { label: "Year-1 P90 CFADS", value: 20.623, unit: "usd_m" },
    { label: "P90 debt capacity at 1.30x", value: 150.8751, unit: "usd_m", check: { scenario: "base", metric: "capacity", set: { capacityFactor: 0.225 }, tol: 1e-3 } },
    { label: "P50 debt capacity (gearing-capped)", value: 164, unit: "usd_m", check: { scenario: "base", metric: "capacity", set: { capacityFactor: 0.245 }, tol: 1e-6 } },
    { label: "Min DSCR at $164M on P90", value: 1.196, unit: "x", check: { scenario: "base", metric: "minDscr", set: { capacityFactor: 0.225 }, tol: 1e-3 } },
    { label: "Min DSCR at $164M on P50", value: 1.336, unit: "x", check: { scenario: "base", metric: "minDscr", set: { capacityFactor: 0.245 }, tol: 1e-3 } },
    { label: "Downside min DSCR at $164M", value: 1.0559, unit: "x", check: { scenario: "downside", metric: "minDscr", set: { capacityFactor: 0.205 }, tol: 1e-3 } },
    { label: "Min DSCR at $164M after the delay", value: 1.1474, unit: "x", check: { scenario: "event", metric: "minDscr", tol: 1e-3 } },
    { label: "Min DSCR at $150.875M after the delay", value: 1.2472, unit: "x", check: { scenario: "event", metric: "minDscr", set: { debtRequest: 150.875 }, tol: 1e-3 } },
    { label: "Contracted years after the delay", value: 16, unit: "years", check: { scenario: "event", metric: "contractedYears", tol: 1e-9 } },
  ],
};
