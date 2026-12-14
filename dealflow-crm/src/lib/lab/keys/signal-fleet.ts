import type { CaseKey } from "../types";
import { fmt } from "../format";
import { signalFleet } from "../cases/signal-fleet";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const SIGNAL_FLEET_EVENT: CaseKey["event"] = {
  id: "q3-beat",
  date: "2026-10-28",
  title: "Q3 print: another beat, and a borrow squeeze",
  body:
    "Signal Fleet Q3 FY2026, released 28 October 2026:\n\nRevenue $214M (+29%), ahead of consensus. Operating cash flow −$11M. Unbilled receivables rose to $131M; DSO is now about 118 days. Management raised full-year guidance.\n\nThe stock closed at $72.00, up 20% from your entry. The stock loan desk has repriced borrow to 30% a year and is recalling a third of the shares on loan to Halden. The desk confirms your existing borrow has been charged at 8% since entry.",
  changes: { realizedPrice: 72, borrow: 0.08 },
  changeNotes: ["The stock is $72.00. Your position is graded on the borrow you actually paid (8%), not the general-collateral rate; the realized P&L is shown separately from the ex ante process.", "New borrow costs 30% a year and part of the position is being recalled."],
  question: "The squeeze case is under way while the accounting evidence got worse. What do you do?",
  paths: [
    { id: "trim", label: "Cover down to a size that fits the limit at 30% borrow", consequence: "Keeps the thesis, which the receivables still support, at a size the fund can carry through a further squeeze." },
    { id: "cover", label: "Cover the whole position", consequence: "Takes the loss and frees the risk budget. Defensible: the cost of being early has quadrupled." },
    { id: "add", label: "Add to the short", consequence: "Adds exposure at 30% borrow into a recall: the way a 100 bps loss becomes 300." },
  ],
};

export const signalFleetKey: CaseKey = {
  caseId: "signal-fleet",
  checkpoints: {
    revrec: { kind: "choice", correct: ["unbilled"], feedback: { growth: "Fast growth alone isn't evidence of anything. Look at whether cash follows revenue.", pe: "A rich multiple tells you what's priced in, not whether the revenue is real.", si: "Short interest tells you others agree, and that a squeeze is possible. It isn't evidence about the revenue." }, worked: "Unbilled receivables went from $22M to $85M in four quarters, deferred revenue fell from $64M to $48M, and operating cash flow went from +$18M to −$6M while net income rose. Revenue is being recognized on shipment to dealers on 180-day terms: it's running ahead of cash.", hints: ["Compare net income with operating cash flow.", "Which balance-sheet line is revenue recognized before invoicing?", "Unbilled receivables up nearly 4x."] },
    evidence: { kind: "evidence", required: ["results:unbilled"], alternatives: [["results:cfo"], ["results:fn0"]], accepted: ["results:unbilled", "results:cfo", "results:fn0", "results:ar", "results:deferred", "results:fn1"], worked: "The unbilled-receivables row ($22M → $85M), the operating-cash-flow row (+$18M → −$6M), or the footnote on recognizing hardware on shipment to dealers with 180-day terms.", hints: ["The evidence is in Exhibit 1.", "Find the line where revenue is booked before invoicing.", "Pin the unbilled receivables or the cash-flow row."] },
    dso: { kind: "numeric", answer: 103.64, tolerance: { abs: 1.5 }, mistakes: [{ value: 60.67, code: "wrong", message: "Include the unbilled receivables: they're revenue the customer hasn't paid for yet." }, { value: 42.97, code: "wrong", message: "That's unbilled only. Add the billed receivables." }, { value: 25.91, code: "period", message: "Use the Q4 revenue with a 91-day quarter, or annual revenue with 365 days, not a mix." }], worked: "(120 + 85) ÷ 180 × 91 = 103.6 days, up from 58 days a year earlier. Customers are taking almost twice as long to pay for each dollar of revenue.", hints: ["DSO = receivables ÷ revenue × days in the period.", "Receivables here are billed plus unbilled: $205M.", "205 ÷ 180 × 91."] },
    carry: { kind: "numeric", answer: 2, tolerance: { abs: 0.02 }, mistakes: [{ value: 0.125, code: "stale", message: "That's the general-collateral rate. Signal Fleet is quoted at 8%." }, { value: 0.04, code: "unit", message: "That's the rate times the weight. Multiply by the $500M NAV." }], worked: "$500M × 5% = $25M short. $25M × 8% = $2.0M a year, or 40 bps of NAV: a fifth of the 20 bps hurdle every three months.", hints: ["Short notional = weight × NAV.", "Borrow is charged on the notional at the desk's quote.", "$25M × 8%."] },
    predict: { kind: "prediction", answer: -0.003575, tolerance: { abs: 0.002 }, worked: "Per dollar short: restatement +45% − 6% borrow = +39%, unwind +10% − 8% = +2%, squeeze to $84 −40% − 4% = −44%. Expected = 0.25 × 39% + 0.35 × 2% + 0.40 × (−44%) = −7.15% of $25M = −$1.79M, about −36 bps. Shift 15 points toward the beat case and the short has no edge.", hints: ["Recompute each scenario's return per dollar short, after borrow for its holding period.", "Weight with 25% / 35% / 40%.", "Negative: about −36 bps."] },
    expected: { kind: "numeric", answer: 0.0039, tolerance: { abs: 0.0002 }, mistakes: [{ value: 0.006806, code: "stale", message: "That costs the borrow at the 0.5% general-collateral rate. Use 8%." }, { value: 0.0103, code: "wrong", message: "Deduct borrow for each scenario's holding period." }], worked: "Per dollar short: restatement +45% − 6% = +39%, unwind +10% − 8% = +2%, squeeze −30% − 4% = −34%. Expected = 0.40 × 39% + 0.35 × 2% + 0.25 × (−34%) = 7.8% of $25M = $1.95M = 39 bps.", hints: ["Short P&L = −notional × (exit ÷ entry − 1), less borrow.", "Borrow runs 9, 12 and 6 months in the three scenarios.", "≈ $1.95M ÷ $500M."] },
    maxWeight: { kind: "numeric", answer: 0.029412, tolerance: { abs: 0.0005 }, mistakes: [{ value: 0.033058, code: "stale", message: "That uses 0.5% borrow. At 8%, the squeeze case costs 4% more per dollar." }, { value: 0.033333, code: "wrong", message: "Include six months of borrow in the squeeze-case loss." }], worked: "Squeeze loss per dollar short = 78 ÷ 60 − 1 + 8% × 0.5 = 34%. Max weight = 1.0% ÷ 34% = 2.94% of NAV.", hints: ["Loss per dollar = price rise plus borrow for six months.", "Divide the 1% limit by it.", "1% ÷ 34% ≈ 2.9%."] },
    terms: { kind: "terms", worked: "Short about 2.75% (stress loss ≈ 94 bps, expected ≈ 21 bps at 8% borrow) with a stop around $72 or at the next beat. The window is narrow: below 2.56% the borrow eats the expected value, above 2.94% the squeeze breaks the limit. Passing is defensible if you think the squeeze case is likelier than 25%.", grade: mandateGrader(signalFleet.tests, { passDecisions: ["none"], bonus: (ctx) => {
      const stop = ctx.inputs.stopPrice ?? 0;
      const entry = ctx.inputs.entry ?? 60;
      if (ctx.decision === "long") return { points: -0.3, note: "Your own work says the revenue is pulled forward; a long contradicts it." };
      if (stop <= 0) return { points: -0.1, note: "No exit rule: the PM's rules require one before entry." };
      if (ctx.decision === "short" && stop <= entry) return { points: -0.1, note: "A short's stop must sit above the entry price." };
      return { points: 0.05, note: "You set an exit rule before entering." };
    } }), hints: ["Cost the borrow at the desk's 8%.", "Use the solvers for the largest and smallest weights that pass.", "About 2.6–2.9% short with a stop above $60."] },
    eventPnl: { kind: "numeric", answer: -5, tolerance: { abs: 0.05 }, mistakes: [{ value: 5, code: "sign", message: "A short loses when the price rises." }, { value: -4.1667, code: "wrong", message: "Measure the move from your entry: 72 ÷ 60 − 1 = 20%." }], worked: "−$25M × (72 ÷ 60 − 1) = −$5.0M, or −100 bps of NAV before borrow. The ex ante process is graded separately.", hints: ["Notional = $25M.", "Short P&L = −notional × price return.", "−$5.0M."] },
    revised: { kind: "choice", correct: ["trim", "cover"], feedback: { add: "Borrow is now 30% a year and shares are being recalled. Adding is the path from a 100 bps loss to a 300 bps one.", hold: "Holding ignores that the cost of waiting quadrupled and part of the position is being recalled anyway. Re-size it." }, worked: "Trim to a size that fits 100 bps at 30% borrow and the new $72 base, or cover. The accounting got worse (DSO ~118 days), so the thesis may be right, but you can't afford to be early at 30% borrow.", hints: ["What does six months of 30% borrow cost per dollar short?", "Is part of the position being taken away anyway?", "Trim or cover."] },
    defend: { kind: "text", sample: "Short Signal Fleet at 2.75% of NAV with a stop at $72. Revenue is running ahead of cash: since hardware moved to recognition on shipment to dealers on 180-day terms, unbilled receivables went from $22M to $85M, DSO from 58 to about 104 days, and operating cash flow from +$18M to −$6M. Borrow is 8%, not 0.5%: $2M a year on a 5% short. If the beats continue and shorts squeeze to $78, 2.75% loses 94 bps, inside our 100 bps limit; 5% would lose 170. Expected contribution is about 21 bps. I'm wrong if the unbilled balance starts converting to cash: I cover.", worked: "Self-assessed against the rubric.", hints: ["Open with side, size and stop.", "Cite the receivables and cash-flow evidence.", "Give the squeeze loss in bps at the real borrow cost."] },
  },
  diligence: {
    dealers: { id: "dealers", kind: "risk", response: "Investor relations: about 45% of FY2025 revenue went through 30 dealers. The company doesn't disclose sell-through.", why: "Nearly half of revenue sits with resellers on 180-day terms, and nobody can see whether end customers bought it." },
    unbilled: { id: "unbilled", kind: "risk", response: "The 10-K says unbilled amounts are invoiced 'over the contract term, generally three to five years'.", why: "Revenue recognized today will be collected over years: the classic pull-forward." },
    auditor: { id: "auditor", kind: "data", response: "The auditor listed dealer revenue recognition as a critical audit matter but issued a clean opinion.", why: "A critical audit matter means the auditor saw judgment here. It isn't a finding of error." },
    borrowDesk: { id: "borrowDesk", kind: "risk", response: "The desk: 'Borrow is 92% utilized. If utilization goes above 95% we would expect the rate to double or worse, and recalls become likely.'", why: "The cost of being early can jump, and recalls can force you to cover at the worst time." },
    insiders: { id: "insiders", kind: "data", response: "The CEO and CFO sold a combined $14M of stock over the last two quarters, outside of 10b5-1 plans.", why: "Discretionary selling into a rising stock is a weak but real signal." },
    churn: { id: "churn", kind: "unavailable", response: "The company doesn't report device activation or end-customer churn.", why: "Without activation data you can't tell dealer inventory from end demand." },
    dealerFinance: { id: "dealerFinance", kind: "data", response: "A footnote shows $40M of 'dealer floor-plan support' provided through a finance partner, with recourse to Signal Fleet.", why: "The company is funding its own customers' purchases: more evidence of channel stuffing." },
  },
  topDiligence: ["unbilled", "borrowDesk", "dealerFinance"],
  discrepancy: { title: "Your draft costs the borrow at 0.5%; the desk quotes 8%", resolution: "Signal Fleet is hard to borrow (92% utilization). At 8%, a 5% short costs $2M a year, expected contribution falls from 68 to 39 bps, and the squeeze case loses 170 bps, well over the 100 bps limit. The thesis survives, but the size has to come down to about 2.6–2.9%.", exhibit: "borrow" },
  adjustments: { gc: "Not supported: general collateral is for easy-to-borrow names. The desk quotes Signal Fleet at 8%." },
  negotiate: negotiator([
    { when: (t) => Math.round(t.side ?? -1) === 1, outcome: "reject", message: "Your own work says the revenue is pulled forward and cash flow is negative. Why would we own it?", why: "A long contradicts the pitch's own evidence." },
    { when: (t) => Math.round(t.side ?? -1) !== 0 && (t.stopPrice ?? 0) <= 0, outcome: "counter", message: "I don't take a short without an exit rule. Where are you wrong? Put a stop in.", counter: (t) => ({ ...t, stopPrice: 72 }), why: "Halden requires a falsifiable exit rule before entry." },
    { when: (t) => Math.round(t.side ?? -1) === -1 && (t.stopPrice ?? 0) > 0 && (t.stopPrice ?? 0) <= (t.entry ?? 60), outcome: "counter", message: "A short's stop goes above entry. That stop would take you out on good news.", counter: (t) => ({ ...t, stopPrice: 72 }), why: "A short loses as the price rises." },
    { when: (t) => Math.round(t.side ?? -1) === -1 && (t.weight ?? 0.05) > 0.0294, outcome: "counter", message: "At 8% borrow the squeeze case loses more than 100 bps at that size. Bring it under 3%.", counter: (t) => ({ ...t, weight: 0.0275 }), why: "Stress loss limit is 100 bps of NAV, after borrow." },
    { when: (t) => Math.round(t.side ?? -1) === -1 && (t.weight ?? 0.05) < 0.0256, outcome: "counter", message: "At that size the borrow eats the edge: it's under 20 bps expected. Either size it properly or don't bother.", counter: (t) => ({ ...t, weight: 0.0275 }), why: "Shorts must add at least 20 bps of expected contribution." },
  ], "Approved. Work it in over three days and watch utilization.", "Within the PM's rules: stress loss ≤ 100 bps, expected ≥ 20 bps, a stop above entry."),
  event: SIGNAL_FLEET_EVENT,
  challenges: [
    metricChallenge({ id: "stress", persona: "risk", when: () => true, metric: "stressBps", which: "stress", unit: "bps", tol: { abs: 0.0002 }, prompt: () => "At the 8% borrow you actually paid, what is your frozen position's squeeze-case loss in bps of NAV?", guide: (c) => `${fmt(c.metric("stressBps", "stress"), "bps")} on your terms, against a 100 bps limit.` }),
    metricChallenge({ id: "realized", persona: "pm", when: (c) => c.metric("realized", "stress") !== null && Math.round(c.terms.side ?? -1) !== 0, metric: "realized", which: "stress", unit: "usd_m", tol: { abs: 0.05 }, prompt: () => "At $72.00, what is the realized price P&L on your frozen position?", guide: (c) => `$${fmt(c.metric("realized", "stress"), "usd_m")}. Judge the decision by the process; this is the outcome.` }),
    textChallenge({ id: "gc", persona: "risk", when: (c) => (c.adjustments.gc ?? "accept") === "accept", prompt: "You costed the borrow at 0.5%. What does the desk charge for this name?", guide: "8% a year, hard to borrow, 92% utilized. At that rate a 5% short's squeeze loss is 170 bps." }),
    textChallenge({ id: "none-why", persona: "pm", when: (c) => c.decision === "none", prompt: "You passed. What would make this a short?", guide: "Be concrete: e.g. borrow back below 3%, a confirmed restatement catalyst, or a price that makes the squeeze case smaller, sized to fit 100 bps." }),
  ],
  fallbackChallenges: [
    { id: "newBorrow", persona: "risk", prompt: "Borrow is now 30%. What does it cost per year to carry a $13.75M short notional?", answer: { value: 4.125, unit: "usd_m", tolerance: { abs: 0.05 } }, guide: "$13.75M × 30% = $4.1M a year, or 83 bps of NAV: more than four times the expected contribution you pitched." },
    { id: "process", persona: "pm", prompt: "The stock rose 20%. Was the short a bad decision?", guide: "Judge the process: was the borrow costed correctly, the squeeze case inside the limit, the stop set? A sound short can lose money early; the question is whether you can afford to stay." },
  ],
  interview: [
    { q: "How do you spot revenue recognized ahead of cash?", a: "Compare revenue with operating cash flow and watch receivables, especially unbilled receivables or contract assets. Rising DSO with falling deferred revenue means revenue is booked before customers pay." },
    { q: "Why does borrow cost matter so much for a short?", a: "It's charged on the full notional for as long as you're short. A hard-to-borrow name at 8–30% a year can consume the whole expected return, especially if the catalyst is slow." },
    { q: "Why are short losses asymmetric?", a: "A long can lose at most its notional. A short's loss grows without limit as the price rises, and it pays borrow and any dividends while it waits." },
    { q: "What is a short squeeze?", a: "When a crowded short rallies, shorts buy to cover, pushing the price higher. High utilization, recalls and days-to-cover make it worse." },
    { q: "How do you size a short?", a: "To the stress loss: max weight = loss limit ÷ loss per dollar in the squeeze case, including borrow. Then check the expected value still clears the hurdle after borrow." },
  ],
  defensible: [
    { decision: "Short about 2.6–2.9% with a stop above entry", when: "The squeeze case fits 100 bps at 8% borrow and the expected contribution clears 20 bps." },
    { decision: "No trade", when: "If you think the beats are likelier than 25%, or the borrow will reprice: the window between the two tests is narrow." },
  ],
  drills: {},
  fixtures: [
    { label: "Q4 DSO (billed + unbilled, 91 days)", value: (205 / 180) * 91, unit: "count" },
    { label: "Annual borrow on a 5% short at 8%", value: 2, unit: "usd_m" },
    { label: "Expected contribution at 5% short, 8% borrow", value: 0.0039, unit: "bps", check: { scenario: "base", metric: "expectedBps", set: { borrow: 0.08 }, tol: 1e-9 } },
    { label: "Expected contribution at 5% short, 0.5% borrow", value: 0.00680625, unit: "bps", check: { scenario: "base", metric: "expectedBps", set: { borrow: 0.005 }, tol: 1e-9 } },
    { label: "Squeeze loss at 5% short, 8% borrow", value: 0.017, unit: "bps", check: { scenario: "base", metric: "stressBps", set: { borrow: 0.08 }, tol: 1e-9 } },
    { label: "Upside P&L at 5% short", value: 9.75, unit: "usd_m", check: { scenario: "base", metric: "upside", set: { borrow: 0.08 }, tol: 1e-9 } },
    { label: "Max short weight at 8% borrow", value: 1 / 34, unit: "pct", check: { scenario: "base", metric: "maxWeight", set: { borrow: 0.08 }, tol: 1e-9 } },
    { label: "Max short weight at 0.5% borrow", value: 0.01 / 0.3025, unit: "pct", check: { scenario: "base", metric: "maxWeight", set: { borrow: 0.005 }, tol: 1e-9 } },
    { label: "Stress loss at 3% short, 8% borrow", value: 0.0102, unit: "bps", check: { scenario: "base", metric: "stressBps", set: { borrow: 0.08, weight: 0.03 }, tol: 1e-9 } },
    { label: "Expected contribution at 2.75% short", value: 0.002145, unit: "bps", check: { scenario: "base", metric: "expectedBps", set: { borrow: 0.08, weight: 0.0275 }, tol: 1e-9 } },
    { label: "Downside expected contribution at 5% short", value: -0.003575, unit: "bps", check: { scenario: "downside", metric: "expectedBps", set: { borrow: 0.08 }, tol: 1e-9 } },
    { label: "Realized P&L at $72 (5% short)", value: -5, unit: "usd_m", check: { scenario: "event", metric: "realized", tol: 1e-9 } },
  ],
};
