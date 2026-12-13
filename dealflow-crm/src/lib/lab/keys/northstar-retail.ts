import type { CaseKey } from "../types";
import { fmt } from "../format";
import { northstarRetail } from "../cases/northstar-retail";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const NORTHSTAR_EVENT: CaseKey["event"] = {
  id: "q2-print",
  date: "2026-08-20",
  title: "Q2 print: another inventory reset",
  body:
    "Northstar Q2 FY2026, released 20 August 2026:\n\nRevenue $1.98B (+1%). Reported operating margin 4.6%. Management recorded a fourth 'inventory reset' of $34M and lowered full-year adjusted margin guidance from 7.0% to 6.0%, citing 'promotional intensity'. Freight savings came in as expected.\n\nThe stock closed at $24.00, down 20% from your entry.",
  changes: { realizedPrice: 24 },
  changeNotes: ["The stock is $24.00. Your ex ante scenarios and sizing are graded as they were; the realized P&L is shown separately."],
  question: "The bear case's falsifying signal just printed. What do you do?",
  paths: [
    { id: "exit", label: "Exit the position", consequence: "You realize the loss and free the risk budget. Your thesis was that resets would stop; they didn't." },
    { id: "trim", label: "Cut to a 1% tracking position and re-underwrite from $24", consequence: "Keeps exposure to a cheaper stock only if you can write a new thesis that doesn't rely on the old one." },
    { id: "add", label: "Average down", consequence: "Adds risk after the evidence turned against you: the classic way a 1% loss becomes 3%." },
  ],
};

export const northstarRetailKey: CaseKey = {
  caseId: "northstar-retail",
  checkpoints: {
    resets: { kind: "choice", correct: ["recurring"], feedback: { exclude: "Three resets in four quarters (plus two in 2024) is how this business operates, not a one-off.", half: "There's no evidence for half. Judge by frequency: they recur.", q4: "Q1 and Q3 had resets too." }, worked: "Treat the resets as an operating cost. Reported margin was 4.7% for the year (EBIT $379M on $8.0B); the 6.6% 'adjusted' Q4 margin excludes $36M of markdowns that happen most quarters.", hints: ["Count the quarters with a reset in Exhibit 1.", "Read the footnote about 2024.", "Recurring markdowns are an operating cost."] },
    evidence: { kind: "evidence", required: ["results:reset"], alternatives: [["results:fn0"]], accepted: ["results:reset", "results:fn0", "results:adjMargin", "results:ebit"], worked: "The reset row ($28M, $30M, $36M in three of four quarters) or the footnote that resets also hit two quarters of 2024.", hints: ["The evidence is in Exhibit 1.", "Look at the row management excludes.", "Pin the reset row or the footnote."] },
    impliedMargin: { kind: "numeric", answer: 0.055, tolerance: { abs: 0.0005 }, mistakes: [{ value: 0.066, code: "stale", message: "That's management's adjusted Q4 margin, not what the price implies." }, { value: 0.0375, code: "wrong", message: "Add back taxes and interest: EPS → net income → pre-tax income → operating income." }, { value: 0.05, code: "wrong", message: "Check the tax gross-up: $300M of net income is $400M pre-tax at 25%." }], worked: "EPS = 30 ÷ 13 = $2.31. Net income = 2.31 × 130M = $300M. Pre-tax = 300 ÷ 0.75 = $400M. Operating income = 400 + 40 = $440M. Margin = 440 ÷ 8,000 = 5.5%.", hints: ["Start with the EPS the price implies: price ÷ multiple.", "Work back: × shares, ÷ (1 − tax), + interest.", "440 ÷ 8,000 = 5.5%."] },
    bullPx: { kind: "numeric", answer: 42, tolerance: { abs: 0.05 }, mistakes: [{ value: 39, code: "wrong", message: "That uses 13x. The bull case assumes 14x." }, { value: 45.23, code: "wrong", message: "Deduct interest before tax." }], worked: "EBIT = 8,000 × 7% = $560M. Pre-tax = 560 − 40 = $520M. Net = 520 × 0.75 = $390M. EPS = 390 ÷ 130 = $3.00. Price = 3.00 × 14 = $42.", hints: ["Operating income = revenue × margin.", "Subtract interest, apply tax, divide by shares.", "$3.00 × 14 = $42."] },
    predict: { kind: "prediction", answer: -0.000867, tolerance: { abs: 0.002 }, worked: "Bull +$10.50M × 20%, base +$4.25M × 40%, bear 25 × (17 ÷ 30 − 1) + 0.25 = −$10.58M × 40%. Expected ≈ −$0.43M: about −9 bps. Shift 15 points of probability toward the bear case and the trade has no edge.", hints: ["Recompute each scenario's dollar P&L at $25M notional.", "Weight with 20% / 40% / 40%.", "Slightly negative: about −9 bps."] },
    expected: { kind: "numeric", answer: 0.006083, tolerance: { abs: 0.0002 }, mistakes: [{ value: 0.0123, code: "wrong", message: "Use the scenario P&L in dollars, not the stock's expected return." }], worked: "Bull +$10.50M, base +$4.25M, bear −$8.08M (each including dividends). Expected = 0.30 × 10.50 + 0.45 × 4.25 + 0.25 × (−8.08) = $3.04M = 61 bps of NAV.", hints: ["Compute each scenario's P&L in dollars, including dividends for the holding period.", "Weight by probability.", "≈ $3.04M ÷ $500M."] },
    maxWeight: { kind: "numeric", answer: 0.023622, tolerance: { abs: 0.0005 }, mistakes: [{ value: 0.030928, code: "stale", message: "That's the limit at a $20 bear price. Use $17." }, { value: 0.023077, code: "wrong", message: "Include the six months of dividends (+1% of notional) in the stress return." }], worked: "Stress return per dollar = 17 ÷ 30 − 1 + 1% dividends = −42.3%. Max weight = 1.0% ÷ 42.3% = 2.36% of NAV.", hints: ["Loss per dollar of position = price drop less dividends received.", "Divide the 1% limit by it.", "1% ÷ 42.3% ≈ 2.4%."] },
    terms: { kind: "terms", worked: "Go long about 3% (stress loss ≈ 97 bps, expected ≈ 37 bps) with a stop where the reset thesis is falsified, or keep 5% paired with a ≥4.2% retail index short (stress ≈ 88 bps at 5%).", grade: mandateGrader(northstarRetail.tests, { passDecisions: ["none"], bonus: (ctx) => ((ctx.inputs.stopPrice ?? 0) > 0 ? { points: 0.05, note: "You set an exit rule before entering." } : { points: -0.1, note: "No exit rule: the PM's rules require one before entry." }) }), hints: ["Check the stress loss in bps against the 100 bps limit.", "Use the solver for the largest weight, or hedge with the index.", "About 3% long, or 5% with a 4–5% index short."] },
    eventPnl: { kind: "numeric", answer: -5, tolerance: { abs: 0.05 }, mistakes: [{ value: 5, code: "sign", message: "A long loses when the price falls." }, { value: -4.166667, code: "wrong", message: "That's the loss at a $25 stop. Today's price is $24." }], worked: "$25M × (24 ÷ 30 − 1) = −$5.0M, or −100 bps of NAV. The ex ante process is graded separately.", hints: ["Notional = $25M.", "Return = 24 ÷ 30 − 1 = −20%.", "−$5.0M."] },
    revised: { kind: "choice", correct: ["exit", "trim"], feedback: { add: "The evidence turned against the thesis. Adding now is anchoring on your entry price.", hold: "Holding without a new thesis is hoping. The reset recurred and guidance was cut: your falsifying condition." }, worked: "Exit, or cut to a small position only with a new thesis that starts at $24. Your entry price is irrelevant to the decision.", hints: ["What did you say would prove you wrong?", "Is the original thesis still alive?", "Exit or trim and re-underwrite."] },
    defend: { kind: "text", sample: "Long Northstar at 3% of NAV with a stop at $25. The $30 price implies a 5.5% operating margin, about where consensus sits; I think freight takes it to 6.25–7%, worth $34.50–42. The 'adjusted' 6.6% isn't evidence: resets hit three of four quarters, so I treat them as cost. If markdowns persist the stock goes to $20, a 97 bps loss at 3%, inside our 100 bps limit; at 5% it would be 162 bps. Expected contribution is about 37 bps. I'm wrong if Q2 shows another reset: I exit.", worked: "Self-assessed against the rubric.", hints: ["Open with side, size and stop.", "Say what $30 implies and where you differ.", "Give the stress loss in bps and the exit condition."] },
  },
  diligence: {
    resets: { id: "resets", kind: "risk", response: "Investor relations: each reset clears aged seasonal inventory 'that we don't expect to repeat'. The 2024 and 2025 resets total $158M across six quarters.", why: "Six resets in eight quarters is a recurring cost." },
    freight: { id: "freight", kind: "data", response: "Contracted ocean freight rates fell about 30% for 2026, worth roughly 80 bps of operating margin.", why: "The real driver of recovery, and it's partly in consensus already." },
    inventory: { id: "inventory", kind: "risk", response: "Inventory grew 9% year over year while sales grew 2%.", why: "Inventory growing faster than sales often precedes more markdowns." },
    short: { id: "short", kind: "data", response: "Short interest is 11% of float, four days to cover.", why: "Crowded shorts can squeeze, but they also tell you others see the inventory problem." },
    guidance: { id: "guidance", kind: "data", response: "Guidance is for 'adjusted' margin of 7.0%: excluding resets.", why: "The guidance excludes the cost that keeps recurring." },
    insiders: { id: "insiders", kind: "data", response: "The CFO sold 20% of her holdings in February under a 10b5-1 plan.", why: "Weak signal, but worth noting." },
    credit: { id: "credit", kind: "unavailable", response: "The company doesn't disclose covenant levels beyond 'ample headroom'.", why: "A gap in a levered retail story." },
  },
  topDiligence: ["resets", "inventory", "guidance"],
  discrepancy: { title: "'Adjusted margin 6.6%' excludes markdowns that recur almost every quarter", resolution: "Northstar recorded 'inventory reset' markdowns in three of four quarters of 2025 and two of 2024. Treated as the operating cost they are, the margin is about 5%, and the $30 price already implies 5.5%. The idea still has positive expected value, but a 5% long loses 162 bps in the bear case, above the 100 bps limit: size to about 3% or hedge.", exhibit: "results" },
  adjustments: {},
  negotiate: negotiator([
    { when: (t) => Math.round(t.side ?? 1) !== 0 && (t.stopPrice ?? 0) <= 0, outcome: "counter", message: "I don't take a position without an exit rule. Where are you wrong? Put a stop in.", counter: (t) => ({ ...t, stopPrice: 25 }), why: "Halden requires a falsifiable exit rule before entry." },
    { when: (t) => Math.round(t.side ?? 1) === 1 && (t.weight ?? 0.05) > 0.031, outcome: "counter", message: "Your bear case loses more than 100 bps at that size. Bring it to 3% or hedge it.", counter: (t) => ({ ...t, weight: 0.03 }), why: "Stress loss limit is 100 bps of NAV." },
    { when: (t) => Math.round(t.side ?? 1) === 2 && (t.hedgeWeight ?? 0) * 500 < 0.04 * 500 * ((t.weight ?? 0.05) / 0.05), outcome: "counter", message: "The index short is too small to keep the bear case inside 100 bps. Size the hedge up.", counter: (t) => ({ ...t, hedgeWeight: Math.min(0.1, (t.weight ?? 0.05) * 0.9) }), why: "The hedge has to cover the stress loss above the limit." },
    { when: (t) => Math.round(t.side ?? 1) === -1, outcome: "reject", message: "Your own scenarios have a positive expected value for a long. Why would we short it?", why: "A short contradicts the pitch's own scenarios." },
  ], "Approved. Put it on over two days.", "Within the PM's rules: stress loss ≤ 100 bps and a stop set."),
  event: NORTHSTAR_EVENT,
  challenges: [
    metricChallenge({ id: "stress", persona: "risk", when: () => true, metric: "stressBps", which: "base", unit: "bps", tol: { abs: 0.0002 }, prompt: () => "What is your frozen position's loss in the bear case, in basis points of NAV?", guide: (c) => `${fmt(c.metric("stressBps"), "bps")} on your terms, against a 100 bps limit.` }),
    metricChallenge({ id: "realized", persona: "pm", when: (c) => c.metric("realized", "stress") !== null && Math.round(c.terms.side ?? 1) !== 0, metric: "realized", which: "stress", unit: "usd_m", tol: { abs: 0.05 }, prompt: () => "At $24.00, what is the realized P&L on your frozen position (price only)?", guide: (c) => `$${fmt(c.metric("realized", "stress"), "usd_m")}. Judge the decision by the process; this is the outcome.` }),
    textChallenge({ id: "adjusted", persona: "partner", when: () => true, prompt: "Management says 6.6% adjusted margin. Why don't you believe it?", guide: "Because resets hit three of four quarters and two in 2024. A cost that recurs is an operating cost; the reported margin is about 5%." }),
    textChallenge({ id: "none-why", persona: "pm", when: (c) => c.decision === "none", prompt: "You passed. What would make this a long?", guide: "Be concrete: e.g. two quarters without a reset, or a price that implies a margin below 5%, with sizing that fits the limit." }),
  ],
  fallbackChallenges: [
    { id: "pair", persona: "risk", prompt: "With a 5% long, what is the smallest retail index short (as % of NAV) that keeps the bear case inside 100 bps?", answer: { value: 0.041808, unit: "pct", tolerance: { abs: 0.001 } }, guide: "About 4.2% of NAV: the index falls 15% in the bear case, offsetting part of the loss (less borrow)." },
    { id: "process", persona: "pm", prompt: "The stock fell 20%. Was it a bad decision?", guide: "Judge the ex ante process: was the stress loss inside the limit, the exit rule set, and the edge real? A good process can lose money; the question is what you do now." },
  ],
  interview: [
    { q: "How do you work out what a stock price implies?", a: "Divide price by the multiple to get implied EPS, then work back through shares, tax and interest to the operating margin or growth the market expects." },
    { q: "Why size to the stress loss instead of conviction?", a: "Conviction doesn't cap losses. Max weight = loss limit ÷ loss per dollar in the stress case, so the position can be wrong without breaking the fund's risk budget." },
    { q: "Why can't you average scenario returns to get expected P&L?", a: "You can weight scenario P&L in dollars by probability, but you must include costs and holding period for each scenario, and check that probabilities sum to 100%. The tail loss is reported separately." },
    { q: "Why are long and short losses asymmetric?", a: "A long can lose at most its notional. A short's loss grows as the price rises, without limit, and it pays borrow and dividends while it waits." },
    { q: "What makes an exit rule falsifiable?", a: "It names an observable event or price that disproves the thesis, decided before entry, such as 'another reset in Q2' or a stop at $25." },
  ],
  defensible: [
    { decision: "Long about 3% with a stop", when: "Stress loss ≈ 97 bps and expected ≈ 37 bps; the stop is set where the reset thesis fails." },
    { decision: "Pair: 5% long against a ≥4.2% index short", when: "Keeps more upside on Northstar-specific margin recovery while the hedge covers part of the bear case." },
    { decision: "No trade", when: "If you believe resets will continue: the price already implies 5.5% and the edge is thin." },
  ],
  drills: {},
  fixtures: [
    { label: "Implied operating margin at $30 and 13x", value: 0.055, unit: "pct" },
    { label: "Bull-case price at 7% margin and 14x", value: 42, unit: "usd" },
    { label: "Upside P&L at 5% long (incl. dividends)", value: 10.5, unit: "usd_m", check: { scenario: "base", metric: "upside", tol: 1e-9 } },
    { label: "Expected contribution at 5% long", value: 0.006083333, unit: "bps", check: { scenario: "base", metric: "expectedBps", tol: 1e-8 } },
    { label: "Stress loss at 5% long", value: 0.016166667, unit: "bps", check: { scenario: "base", metric: "stressBps", tol: 1e-8 } },
    { label: "Max long weight inside 100 bps", value: 0.030927835, unit: "pct", check: { scenario: "base", metric: "maxWeight", tol: 1e-8 } },
    { label: "Downside expected contribution at 5% long", value: -0.000866667, unit: "bps", check: { scenario: "downside", metric: "expectedBps", tol: 1e-8 } },
    { label: "Max long weight with a $17 bear price", value: 0.023622047, unit: "pct", check: { scenario: "base", metric: "maxWeight", set: { px3: 17 }, tol: 1e-8 } },
    { label: "Stress loss at 3% long", value: 0.0097, unit: "bps", check: { scenario: "base", metric: "stressBps", set: { weight: 0.03 }, tol: 1e-9 } },
    { label: "Pair 5%/5%: stress loss", value: 0.008791667, unit: "bps", check: { scenario: "base", metric: "stressBps", set: { side: 2, hedgeWeight: 0.05 }, tol: 1e-8 } },
    { label: "Realized P&L at $24 (5% long)", value: -5, unit: "usd_m", check: { scenario: "event", metric: "realized", tol: 1e-9 } },
  ],
};

