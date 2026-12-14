import type { CaseKey } from "../types";
import { fmt } from "../format";
import { pier8Bridge } from "../cases/pier8-bridge";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const PIER8_BRIDGE_EVENT: CaseKey["event"] = {
  id: "harbor-leaves",
  date: "2026-05-05",
  title: "Harbor Freight's notice",
  body:
    "From Harbor Freight Systems' real estate team to the seller, copied to bidders and their lenders, 5 May 2026:\n\nWe will not exercise our renewal option for Building A and will vacate at expiry in January 2027.\n\nCorbin Industrial, the leasing broker, expects a full year to re-lease the building, at about $9.00/SF net effective after free rent, with $6.00/SF of tenant improvements. Building A's $1.4M of rent stops in January.",
  changes: { noiShock: 1.4 / 3.08, noiStab: 3.48, stabValue: 3.48 / 0.0575 },
  changeNotes: ["Building A's $1.4M of NOI stops: as-is NOI falls 45% to $1.68M.", "Building A re-leases at $9.00: stabilized NOI $3.48M, value $60.5M at a 5.75% cap."],
  question: "How much of your loan can a perm lender still repay?",
  paths: [
    { id: "takeout", label: "Size to the takeout", consequence: "Takeout capacity falls to $36.3M. A fully funded loan of about $36.25M needs no paydown." },
    { id: "request", label: "Fund Kessler's $43.0M", consequence: "At maturity Kessler must find $6.7M of new equity to refinance, or Calder owns a half-empty park." },
    { id: "asis", label: "Keep the as-is sizing ($38.5M)", consequence: "Still $2.2M short at maturity." },
  ],
};

export const pier8BridgeKey: CaseKey = {
  caseId: "pier8-bridge",
  checkpoints: {
    stabPick: { kind: "choice", correct: ["signed"], feedback: { sponsor: "B and C are leased to 2033–34; a perm lender won't credit rent they can't charge for seven years.", asis: "The purchase price is today's value with Harbor at $7.00. The takeout comes after Building A is re-leased.", inplace: "That ignores the re-leasing of Building A, which is the point of the bridge." }, worked: "Only Building A rolls before maturity: NOI 3.08 + 200,000 × ($9.50 − $7.00) = $3.58M, ÷ 5.75% = $62.3M. The $67.9M marks B and C too.", hints: ["Which leases expire during the loan?", "Read the perm lender's note on value.", "3.58 ÷ 5.75%."] },
    evidence: { kind: "evidence", required: ["rentroll:b"], alternatives: [["rentroll:c"], ["takeout:ltv"], ["plan:stabNoi"]], accepted: ["rentroll:b", "rentroll:c", "takeout:ltv", "takeout:cap", "plan:stabNoi", "plan:stabValue"], worked: "Buildings B and C are leased until 2034 and 2033 (rent roll), and the perm lender values signed leases, not future marks.", hints: ["Compare the lease expiries with the loan term.", "What does the perm lender say about value?", "Pin Building B or C, or the perm LTV note."] },
    size: { kind: "numeric", answer: 38.5, tolerance: { abs: 0.05 }, mistakes: [{ value: 39.9, code: "wrong", message: "That's the LTV limit. Debt yield is tighter." }, { value: 38.62069, code: "wrong", message: "That's the DSCR limit. Debt yield is slightly tighter." }, { value: 37.05, code: "wrong", message: "That's the 65% fully funded limit. The question asks for the three as-is tests." }], worked: "LTV 70% × 57 = $39.9M. Debt yield 3.08 ÷ 8% = $38.5M. DSCR 3.08 ÷ (1.10 × 7.25%) = $38.62M. The smallest is $38.5M: debt yield binds.", hints: ["Compute all three limits.", "Debt yield limit = NOI ÷ minimum debt yield.", "The smallest wins: 38.5."] },
    bind: { kind: "choice", correct: ["dy"], feedback: { ltv: "LTV allows $39.9M, more than debt yield.", dscr: "DSCR allows $38.62M, just above the debt-yield limit.", none: "Kessler's $41.0M exceeds all three." }, worked: "Debt yield binds at $38.5M; DSCR is close behind at $38.62M.", hints: ["Compare the three limits.", "Which is smallest?", "Debt yield."] },
    take: { kind: "numeric", answer: 37.356521739130436, tolerance: { abs: 0.05 }, mistakes: [{ value: 40.7478, code: "stale", message: "That's 60% of Kessler's $67.9M. Use $62.3M." }, { value: 44.75, code: "wrong", message: "That's the perm debt-yield limit. LTV binds for the takeout." }], worked: "Perm limits on $3.58M NOI and $62.26M value: LTV 60% = $37.36M, debt yield 8% = $44.75M, DSCR 3.58 ÷ (1.25 × 6.5%) = $44.06M. LTV binds: $37.36M.", hints: ["Run the perm lender's three tests.", "LTV uses the stabilized value.", "60% × 62.26."] },
    predict: { kind: "prediction", answer: 36.313043478260866, tolerance: { abs: 1.5 }, worked: "At $9.00, stabilized NOI is $3.48M and value $60.52M: 60% LTV gives $36.31M of takeout, $1.04M less.", hints: ["Each $0.50/SF on 200,000 SF is $0.1M of NOI.", "At a 5.75% cap that's $1.74M of value.", "60% of $60.5M."] },
    terms: { kind: "terms", worked: "Lend $34.75M at closing plus $1.5M of future funding: $36.25M fully funded, 63.6% of as-is value, and within the $36.31M takeout even with Building A at $9.00. Kessler's $43.0M needs $6.7M of new equity at maturity; the as-is maximum of $38.5M needs $2.2M.", grade: mandateGrader(pier8Bridge.tests, { passDecisions: ["pass"], bonus: (ctx) => (ctx.decision === "lend" && (ctx.inputs.loan ?? 41) > 38.5 + 1e-9 ? { points: -0.1, note: "Your initial loan also breaks the 8% debt-yield test on in-place NOI." } : null) }), hints: ["Size the as-is loan, then check the takeout.", "Stress the re-leasing rent.", "About $36.25M fully funded."] },
    eventPaydown: { kind: "numeric", answer: 6.686956521739134, tolerance: { abs: 0.05 }, mistakes: [{ value: 5.643478, code: "stale", message: "That's before the event, with Building A at $9.50. Use the 'After event' scenario." }, { value: 2.186957, code: "wrong", message: "That's the paydown on a $38.5M loan. Kessler asked for $43.0M fully funded." }], worked: "Takeout capacity after the event: 60% × $60.52M = $36.31M. $43.0M − $36.31M = $6.69M of new equity Kessler must bring at maturity.", hints: ["Fully funded loan minus takeout capacity.", "Takeout after the event is $36.31M.", "43.0 − 36.31."] },
    revised: { kind: "choice", correct: ["takeout"], feedback: { asis: "The as-is test was met at closing, but a perm lender won't lend $38.5M after re-leasing at $9.00.", dark: "Sizing to a dark building would make the bridge pointless; the takeout is what repays you.", price: "65% of the price is a cap, not the answer: the takeout is lower." }, worked: "The takeout binds: the fully funded loan must fit within $36.31M. $34.75M plus $1.5M of future funding fits.", hints: ["What repays a bridge loan?", "Compare takeout capacity with the as-is limits.", "About $36.3M."] },
    defend: { kind: "text", sample: "We lend $34.75M at closing plus $1.5M for Building A's TI and leasing: $36.25M fully funded, 64% of the $57M price. On as-is NOI, debt yield binds at $38.5M, but a bridge is repaid by the perm loan. B and C are leased to 2033–34, so the perm lender uses $3.58M of NOI and $62.3M, not Kessler's $67.9M. Harbor is leaving and Building A re-leases at about $9.00: takeout capacity is $36.3M. Kessler's $43M would need $6.7M of new equity at maturity; ours needs none.", worked: "Self-assessed against the rubric.", hints: ["Lead with the size.", "As-is sizing, then takeout.", "The paydown Kessler's ask would require."] },
  },
  diligence: {
    harbor: { id: "harbor", kind: "risk", response: "Harbor's broker says Harbor is 'evaluating options'. Its new inland facility opens in late 2026.", why: "Renewal is no better than a coin flip." },
    appraisal: { id: "appraisal", kind: "data", response: "Kessler ordered the appraisal. It assumes every lease rolls to $9.50 at expiry and discounts nothing for the time until 2033–34.", why: "A sponsor appraisal of future value isn't a perm lender's value." },
    broker: { id: "broker", kind: "data", response: "Corbin Industrial expects $9.00–9.50 for Building A after free rent, and up to a year of downtime if Harbor leaves.", why: "Supports stressing the re-leasing rent." },
    sponsor: { id: "sponsor", kind: "data", response: "Kessler has about $5M of unencumbered liquidity.", why: "A $6.7M paydown would exceed it." },
    env: { id: "env", kind: "data", response: "A clean Phase I report dated March 2026.", why: "No environmental issue." },
    perm: { id: "perm", kind: "unavailable", response: "The perm lender quoted generic terms and hasn't reviewed Kessler's plan.", why: "Apply its terms to your own numbers." },
    guaranty: { id: "guaranty", kind: "data", response: "Kessler offers a completion guaranty for the TI work, but not a repayment guaranty.", why: "The property, not the sponsor, repays the loan." },
  },
  topDiligence: ["harbor", "appraisal", "sponsor"],
  discrepancy: { title: "A takeout sized to marks that won't happen for seven years", resolution: "Only Building A rolls before maturity. Takeout capacity is $37.4M with Building A at $9.50 and $36.3M at $9.00, against Kessler's $43.0M request. Fund about $36.25M fully funded.", exhibit: "rentroll" },
  adjustments: { marks: "Not supported: B and C are leased until 2033–34, and the perm lender values signed leases." },
  negotiate: negotiator([
    { when: (t) => (t.loan ?? 41) < 33 - 1e-9, outcome: "reject", message: "Below $33M at closing we can't close the purchase.", why: "Kessler's minimum proceeds $33M." },
    { when: (t) => (t.futureFunding ?? 2) < 1.5 - 1e-9, outcome: "counter", message: "We need at least $1.5M committed for Building A's TI and commissions.", counter: (t) => ({ ...t, futureFunding: 1.5 }), why: "Future funding floor $1.5M." },
    { when: (t) => (t.rate ?? 0.0725) > 0.08 + 1e-9, outcome: "counter", message: "8% is the most we'll pay.", counter: (t) => ({ ...t, rate: 0.08 }), why: "Rate cap 8%." },
    { when: (t) => (t.origFee ?? 0.01) > 0.015 + 1e-9, outcome: "counter", message: "1.5% fee, no more.", counter: (t) => ({ ...t, origFee: 0.015 }), why: "Fee cap 1.5%." },
  ], "Agreed. Send the term sheet.", "Within Kessler's limits: loan ≥ $33M, future funding ≥ $1.5M, rate ≤ 8%, fee ≤ 1.5%."),
  event: PIER8_BRIDGE_EVENT,
  challenges: [
    metricChallenge({ id: "paydown", persona: "ic", when: (c) => c.decision !== "pass", metric: "paydown", which: "stress", unit: "usd_m", tol: { abs: 0.05 }, prompt: () => "After Harbor's notice, how much paydown does your loan need at maturity?", guide: (c) => `$${fmt(c.metric("paydown", "stress"), "usd_m")}M.` }),
    metricChallenge({ id: "lgd", persona: "capital", when: (c) => c.decision !== "pass", metric: "lgd", which: "stress", unit: "usd_m", tol: { abs: 0.05 }, prompt: () => "If you had to foreclose while Building A is dark, valuing the park on its reduced NOI, what would you lose?", guide: (c) => `About $${fmt(c.metric("lgd", "stress"), "usd_m")}M. A bridge relies on the business plan finishing, not on today's dark-building value.` }),
    textChallenge({ id: "marks", persona: "am", when: (c) => (c.adjustments.marks ?? "accept") === "accept", prompt: "You used the $67.9M stabilized value. When do B and C roll?", guide: "2034 and 2033: years after the bridge matures. A perm lender won't credit those marks." }),
    textChallenge({ id: "ff", persona: "am", when: () => true, prompt: "Why fund TI as future funding instead of at closing?", guide: "Future funding is released only when a lease is signed and work is done, so the lender doesn't fund TI for a tenant that never arrives." }),
  ],
  fallbackChallenges: [
    { id: "dy", persona: "ic", prompt: "After the event, what is the as-is debt yield on a $36.25M fully funded loan?", answer: { value: 1.68 / 36.25, unit: "pct", tolerance: { abs: 0.001 } }, guide: "$1.68M ÷ $36.25M = 4.6%. Far below 8%: that's why a bridge needs a takeout, not just today's NOI." },
    { id: "irr", persona: "capital", prompt: "What is Calder's annualized IRR if the loan is repaid on schedule?", answer: { value: 0.08075947531718364, unit: "pct", tolerance: { abs: 0.001 } }, guide: "7.25% paid monthly plus the 1% fee over two years: about 8.1%." },
  ],
  interview: [
    { q: "What is debt yield and why do lenders use it?", a: "NOI ÷ loan. It ignores interest rates and cap rates, so it measures how much income backs each dollar of debt." },
    { q: "How do you size a loan with multiple constraints?", a: "Compute the maximum loan under each (LTV, debt yield, DSCR) and take the smallest: that's the binding constraint." },
    { q: "What is a takeout?", a: "The permanent loan that repays a bridge. If it's smaller than the bridge balance, the sponsor must pay down the difference." },
    { q: "What is future funding?", a: "Loan proceeds committed for leasing costs or capex, released as work is done." },
    { q: "Why might a stabilized appraisal mislead a lender?", a: "It can assume every lease rolls to market even when leases run for years beyond the loan term." },
  ],
  defensible: [
    { decision: "Lend about $36.25M fully funded ($34.75M + $1.5M)", when: "Within 65% of as-is value and the post-event takeout of $36.3M." },
    { decision: "Pass", when: "If Kessler won't accept less than about $38M: any larger loan needs a paydown Kessler can't fund." },
  ],
  drills: {},
  fixtures: [
    { label: "As-is maximum loan", value: 38.5, unit: "usd_m", check: { scenario: "base", metric: "maxLoan", tol: 1e-9 } },
    { label: "Fully funded LTV on the request", value: 43 / 57, unit: "pct", check: { scenario: "base", metric: "ltv", tol: 1e-9 } },
    { label: "Takeout capacity, Building A at $9.50", value: 37.356521739130436, unit: "usd_m", check: { scenario: "base", metric: "takeout", set: { stabValue: 3.58 / 0.0575 }, tol: 1e-6 } },
    { label: "Takeout on the sponsor's $67.9M", value: 40.747826086956515, unit: "usd_m", check: { scenario: "base", metric: "takeout", set: { stabValue: 3.905 / 0.0575 }, tol: 1e-6 } },
    { label: "Takeout capacity, Building A at $9.00", value: 36.313043478260866, unit: "usd_m", check: { scenario: "downside", metric: "takeout", tol: 1e-6 } },
    { label: "Paydown on the request after the event", value: 6.686956521739134, unit: "usd_m", check: { scenario: "event", metric: "paydown", tol: 1e-6 } },
    { label: "Paydown on $38.5M after the event", value: 2.186956521739134, unit: "usd_m", check: { scenario: "event", metric: "paydown", set: { loan: 36.5, futureFunding: 2 }, tol: 1e-6 } },
    { label: "Paydown on $34.75M + $1.5M after the event", value: 0, unit: "usd_m", check: { scenario: "event", metric: "paydown", set: { loan: 34.75, futureFunding: 1.5 }, tol: 1e-9 } },
    { label: "Fully funded LTV, recommended", value: 36.25 / 57, unit: "pct", check: { scenario: "event", metric: "ltv", set: { loan: 34.75, futureFunding: 1.5 }, tol: 1e-9 } },
    { label: "Lender IRR if repaid", value: 0.08075947531718364, unit: "pct", check: { scenario: "base", metric: "lenderIrr", tol: 1e-6 } },
  ],
};
