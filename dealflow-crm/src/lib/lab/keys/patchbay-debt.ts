import type { CaseKey } from "../types";
import { fmt } from "../format";
import { patchbayDebt } from "../cases/patchbay-debt";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const PATCHBAY_DEBT_EVENT: CaseKey["event"] = {
  id: "series-a-slips",
  date: "2027-11-15",
  title: "The Series A slips six months",
  body:
    "From the founders, 15 November 2027:\n\nWe met all three Series A firms. Each wants to see two more quarters of growth at the current burn before issuing a term sheet. We now expect to close the round in month 14 (September 2028), not month 8. Burn is falling about 1% a month, as it has all year.",
  changes: { raiseMonth: 14, burnGrowth: -0.01 },
  changeNotes: ["The Series A moves from month 8 to month 14.", "Net burn falls 1% a month, the trend since February."],
  question: "Does Patchbay reach the delayed round, and is your loan repaid?",
  paths: [
    { id: "bridge", label: "The insider bridge and a longer interest-only period carry it", consequence: "With $1.0M of insider equity and 12 months interest-only, a $1.5M loan leaves $0.90M of cash before the round: repaid." },
    { id: "proposal", label: "On the founders' terms", consequence: "The $0.5M covenant is breached in month 11 and cash runs out in month 13. Halyard recovers 60% of what's left: a 0.74x MOIC." },
    { id: "covenant", label: "A tighter covenant protects you", consequence: "A tighter covenant trips sooner. It gives you a seat at the table, not more cash." },
  ],
};

export const patchbayDebtKey: CaseKey = {
  caseId: "patchbay-debt",
  checkpoints: {
    burnPick: { kind: "choice", correct: ["trend"], feedback: { plan: "Burn has fallen 1% a month, not 3%; operating expenses are still rising.", flat: "Conservative, but the trend is real: gross profit is growing faster than expenses.", rise: "Operating expenses rise, but gross profit rises faster: net burn is falling slowly." }, worked: "Net burn went from $0.25M to $0.24M in five months: about 1% a month. The founders' 3% assumes new bookings outpace hiring by three times the recent rate.", hints: ["Read the net burn row in Exhibit 3.", "How much did it fall from February to July?", "About 1% a month."] },
    evidence: { kind: "evidence", required: ["history:net"], alternatives: [["history:fn0"]], accepted: ["history:net", "history:fn0", "history:opex", "plan:trend"], worked: "Net burn fell from $0.25M to $0.24M since February, about 1% a month (Exhibit 3 and its footnote).", hints: ["Compare the plan with the actuals.", "Look at net burn over six months.", "Pin the net burn row or the footnote."] },
    use: { kind: "numeric", answer: 0.26, tolerance: { abs: 0.001 }, mistakes: [{ value: 0.24, code: "wrong", message: "Add the loan's interest: 12% ÷ 12 × $2.0M = $0.02M a month." }, { value: 0.48, code: "wrong", message: "Interest is monthly: 1% of the loan, not 12%." }, { value: 0.3433, code: "wrong", message: "Principal doesn't start until month 7." }], worked: "Burn $0.24M + interest 1% × $2.0M = $0.26M. From month 7, principal of $0.083M a month is added.", hints: ["Interest is paid monthly.", "The loan is interest-only for six months.", "0.24 + 0.02."] },
    dilution: { kind: "numeric", answer: 0.013157867685304924, tolerance: { abs: 0.0002 }, mistakes: [{ value: 0.1, code: "wrong", message: "10% is coverage: the warrants are worth 10% of the loan, not 10% of the company." }, { value: 0.013333, code: "wrong", message: "Add the warrant shares to the denominator." }], worked: "Warrants buy 10% × $2.0M = $0.2M of stock at $1.15625: 0.173M shares. 0.173 ÷ (12.973 + 0.173) = 1.32%.", hints: ["Coverage × loan ÷ strike = warrant shares.", "Divide by fully diluted shares plus the warrant shares.", "0.173 ÷ 13.146."] },
    irr: { kind: "numeric", answer: 0.12682503013196977, tolerance: { abs: 0.0005 }, mistakes: [{ value: 0.12, code: "wrong", message: "12% is the nominal rate. Paid monthly, 1% a month compounds to 12.68% a year." }], worked: "Monthly IRR is 1%, so the effective annual rate is 1.01¹² − 1 = 12.68%. Warrants would add to this.", hints: ["Interest is paid monthly with no fees.", "Monthly IRR = 1%.", "Compound it: 1.01^12 − 1."] },
    predict: { kind: "prediction", answer: 11, tolerance: { abs: 2 }, worked: "On the proposal, cash falls below $0.5M in month 11 and runs out in month 13, before a month-14 round. Amortization starting in month 7 speeds it up.", hints: ["Cash use is about $0.34M a month once principal starts.", "Start from $3.6M of cash.", "Around month 11."] },
    terms: { kind: "terms", worked: "Require the $1.0M insider bridge, lend $1.5M with 12 months interest-only. Cash before a month-14 round is $0.90M and the loan is repaid. $2.0M with the bridge and 6 months interest-only also works ($0.83M), at the policy limit. Without a bridge, no loan within policy reaches the late round.", grade: mandateGrader(patchbayDebt.tests, { passDecisions: ["pass"], bonus: (ctx) => (ctx.decision === "lend" && (ctx.inputs.draw1 ?? 2) > 0.5 * (3 + (ctx.inputs.equityBridge ?? 0)) + 1e-9 ? { points: -0.25, note: "Your loan breaks Halyard's policy: more than 50% of seed equity plus the insider bridge." } : null) }), hints: ["Stress the Series A to month 14.", "What does an insider bridge do to cash and to the policy limit?", "$1.0M bridge, $1.5M loan, 12 months interest-only."] },
    eventCash: { kind: "numeric", answer: -0.16532878135810145, tolerance: { abs: 0.01 }, mistakes: [{ value: 1.7462350164344267, code: "stale", message: "That's before the slip: cash before a month-8 round. Use the 'After event' scenario." }], worked: "On the proposal, cash before the month-14 round is −$0.17M: Patchbay runs out in month 13.", hints: ["Open the 'After event' scenario on the founders' terms.", "Read cash in the month before the raise.", "About −$0.17M."] },
    revised: { kind: "choice", correct: ["bridge"], feedback: { bigger: "Without a bridge, the policy caps the loan at $1.5M, and that isn't enough: cash runs out in month 13.", covenant: "A tighter covenant trips sooner; it doesn't add cash.", warrants: "Warrants pay off only if the company survives. They don't fix runway." }, worked: "Insider equity adds cash and raises the policy limit; a longer interest-only period delays amortization. Together they carry Patchbay to month 14.", hints: ["What adds cash without adding debt service?", "What delays principal payments?", "The insider bridge and a longer interest-only period."] },
    defend: { kind: "text", sample: "We lend $1.5M at 12%, 12 months interest-only, conditional on Northgate's $1.0M insider bridge at closing. Burn falls 1% a month, not 3%. The proposal works only if the Series A closes in month 8; if it slips to month 14, the covenant trips in month 11 and cash runs out in month 13, and we'd recover 60%. With the bridge and longer interest-only, Patchbay has $0.90M the month before a late round and we're repaid at 12.7%. The loan is 37.5% of seed plus bridge, inside policy.", worked: "Self-assessed against the rubric.", hints: ["Lead with the condition.", "The slip stress and what breaks.", "Cash before the delayed round."] },
  },
  diligence: {
    leads: { id: "leads", kind: "risk", response: "One Series A firm told Halyard informally it wants 'two more quarters of data'.", why: "The month-8 timeline is already doubtful." },
    insiders: { id: "insiders", kind: "data", response: "Northgate Seed's partner says it will fund up to $1.0M if a lender requires it, but prefers to keep its reserve for the Series A.", why: "Insider money is available if you ask for it." },
    hiring: { id: "hiring", kind: "data", response: "Two engineers start in September, adding about $0.03M a month of expense.", why: "Expenses keep rising: the 3% reduction needs bookings to accelerate." },
    churn: { id: "churn", kind: "data", response: "Gross MRR churn has been 2.0–2.5% a month this year.", why: "Stable, but not improving." },
    ip: { id: "ip", kind: "data", response: "All code and two pending patents are assigned to Patchbay, Inc.", why: "The IP is your collateral if the company is sold in default." },
    other: { id: "other", kind: "unavailable", response: "The founders won't say whether other lenders are bidding.", why: "Don't let competition push you off the slip stress." },
    board: { id: "board", kind: "data", response: "The board approved borrowing up to $2.5M.", why: "Authorization isn't a constraint." },
  },
  topDiligence: ["leads", "insiders", "hiring"],
  discrepancy: { title: "The loan only works if the Series A is on time, and the burn plan is three times the trend", resolution: "Burn has fallen 1% a month, not 3%. On the proposal, a six-month slip breaches the covenant in month 11 and empties the bank in month 13. Require Northgate's $1.0M bridge and lend $1.5M with 12 months interest-only: $0.90M of cash before a late round.", exhibit: "history" },
  adjustments: { plan: "Not supported: net burn has fallen about 1% a month since February." },
  negotiate: negotiator([
    { when: (t) => (t.equityBridge ?? 0) > 1 + 1e-9, outcome: "counter", message: "Northgate will put in $1.0M, no more.", counter: (t) => ({ ...t, equityBridge: 1 }), why: "Insider capacity $1.0M." },
    { when: (t) => (t.warrantCoverage ?? 0.1) > 0.12 + 1e-9, outcome: "counter", message: "12% coverage is our limit.", counter: (t) => ({ ...t, warrantCoverage: 0.12 }), why: "Warrant cap 12%." },
    { when: (t) => (t.rate ?? 0.12) > 0.13 + 1e-9, outcome: "counter", message: "We can do 13%, not more.", counter: (t) => ({ ...t, rate: 0.13 }), why: "Rate cap 13%." },
    { when: (t) => (t.minCash ?? 0.5) > 1 + 1e-9, outcome: "reject", message: "A covenant above $1.0M would trip almost immediately. No.", why: "Covenant cap $1.0M." },
  ], "Agreed. We'll get the board consent and the Northgate side letter.", "Within the founders' limits: bridge ≤ $1.0M, warrants ≤ 12%, rate ≤ 13%, covenant ≤ $1.0M."),
  event: PATCHBAY_DEBT_EVENT,
  challenges: [
    metricChallenge({ id: "cash", persona: "risk", when: (c) => c.decision !== "pass", metric: "cashAtRaise", which: "stress", unit: "usd_m", tol: { abs: 0.01 }, prompt: () => "With the Series A in month 14, how much cash does Patchbay have the month before on your terms?", guide: (c) => `$${fmt(c.metric("cashAtRaise", "stress"), "usd_m")}M.` }),
    metricChallenge({ id: "moic", persona: "partner", when: (c) => c.decision !== "pass", metric: "lenderMoic", which: "stress", unit: "x", tol: { abs: 0.01 }, prompt: () => "What multiple does Halyard earn on your loan after the slip?", guide: (c) => `${fmt(c.metric("lenderMoic", "stress"), "x")}.` }),
    textChallenge({ id: "plan", persona: "risk", when: (c) => (c.adjustments.plan ?? "accept") === "accept", prompt: "You used a 3% monthly burn reduction. What supports it?", guide: "Nothing in the actuals: burn has fallen 1% a month since February." }),
    textChallenge({ id: "warrants", persona: "pm", when: () => true, prompt: "Why take warrants at all if the loan is priced at 12%?", guide: "Venture lenders lose most of the loan in a failure; warrants give some upside from the winners to offset losses across the book." }),
  ],
  fallbackChallenges: [
    { id: "policy", persona: "risk", prompt: "With a $1.0M insider bridge, what is the largest loan Halyard's policy allows?", answer: { value: 2, unit: "usd_m", tolerance: { abs: 0.01 } }, guide: "50% × ($3.0M seed + $1.0M bridge) = $2.0M." },
    { id: "covenant", persona: "partner", prompt: "Does a tighter covenant make the loan safer here?", guide: "Not by itself: it trips sooner but adds no cash. It gives Halyard the right to act earlier." },
  ],
  interview: [
    { q: "What is venture debt for?", a: "Extending runway between equity rounds with less dilution than equity. It's repaid from the next round, not from operating cash flow." },
    { q: "Why do venture lenders take warrants?", a: "Losses in failures are large; warrants give upside from the companies that succeed." },
    { q: "What is the main risk in venture debt?", a: "That the next equity round doesn't happen, or comes late. The company is burning cash and can't repay from operations." },
    { q: "Why does an interest-only period matter?", a: "Principal payments add to cash use in a company that already burns cash. Longer interest-only keeps runway longer." },
    { q: "What does an insider bridge signal?", a: "Existing investors still back the company with their own money, and it adds cash without debt service." },
  ],
  defensible: [
    { decision: "Lend $1.5M with 12 months interest-only, conditional on the $1.0M insider bridge", when: "Cash before a month-14 round is $0.90M and the loan is repaid." },
    { decision: "Pass", when: "If the insiders won't bridge: no loan within policy survives the slip." },
  ],
  drills: {},
  fixtures: [
    { label: "Month-1 cash use on the proposal", value: 0.26, unit: "usd_m", check: { scenario: "base", metric: "monthlyUse", tol: 1e-9 } },
    { label: "Warrant dilution on the proposal", value: 0.013157867685304924, unit: "pct", check: { scenario: "base", metric: "warrantDilution", tol: 1e-9 } },
    { label: "Lender IRR, repaid", value: 0.12682503013196977, unit: "pct", check: { scenario: "base", metric: "lenderIrr", set: { burnGrowth: -0.01 }, tol: 1e-6 } },
    { label: "Cash before a month-8 round on the proposal", value: 1.7462350164344267, unit: "usd_m", check: { scenario: "base", metric: "cashAtRaise", set: { burnGrowth: -0.01 }, tol: 1e-6 } },
    { label: "Covenant breach month, proposal, round in month 14", value: 11, unit: "months", check: { scenario: "downside", metric: "breachMonth", set: { burnGrowth: -0.01 }, tol: 1e-9 } },
    { label: "Cash before the delayed round on the proposal", value: -0.16532878135810145, unit: "usd_m", check: { scenario: "event", metric: "cashAtRaise", tol: 1e-6 } },
    { label: "Lender MOIC after the slip on the proposal", value: 0.7391666666666667, unit: "x", check: { scenario: "event", metric: "lenderMoic", tol: 1e-6 } },
    { label: "Cash before the delayed round, $1.0M bridge, $1.5M loan, 12 months IO", value: 0.9030045519752304, unit: "usd_m", check: { scenario: "event", metric: "cashAtRaise", set: { equityBridge: 1, draw1: 1.5, ioMonths: 12 }, tol: 1e-6 } },
    { label: "Lender MOIC, recommended structure", value: 1.2125, unit: "x", check: { scenario: "event", metric: "lenderMoic", set: { equityBridge: 1, draw1: 1.5, ioMonths: 12 }, tol: 1e-6 } },
    { label: "Cash before the delayed round, $1.5M loan, no bridge", value: -0.09699544802476796, unit: "usd_m", check: { scenario: "event", metric: "cashAtRaise", set: { draw1: 1.5, ioMonths: 12 }, tol: 1e-6 } },
  ],
};
