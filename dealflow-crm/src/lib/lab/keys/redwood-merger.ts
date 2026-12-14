import type { CaseKey } from "../types";
import { fmt } from "../format";
import { redwoodMerger } from "../cases/redwood-merger";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const REDWOOD_EVENT: CaseKey["event"] = {
  id: "second-request",
  date: "2026-10-30",
  title: "Second request from the antitrust regulator",
  body:
    "30 October 2026: Calder Foods discloses that the antitrust regulator has issued a 'second request' for documents on the Redwood acquisition. Calder says it 'remains committed' and now expects closing in the second half of 2027. It has not offered divestitures.\n\nRedwood closed at $44.00, down from $46.50. Pet-food peers are flat since September, so a break would still leave Redwood around $33.50.",
  changes: { realizedPrice: 44, px3: 33.5 },
  changeNotes: ["Redwood is at $44.00. Your frozen position is graded on the break price the market supports ($33.50), not the June unaffected price; the realized P&L is shown separately.", "Closing has slipped to the second half of 2027: about twelve months."],
  question: "The delay scenario is happening. What do you do with the spread?",
  paths: [
    { id: "reunderwrite", label: "Re-underwrite from $44 and resize", consequence: "At $44 the market implies about 64%. If your new odds and a 12-month carry still clear the hurdle, hold a size whose break loss fits the limit." },
    { id: "exit", label: "Exit", consequence: "Defensible if you can't form a view on the regulator, but a second request is not a block: most still close." },
    { id: "add", label: "Average down", consequence: "Adds exposure exactly when the break odds rose and the carry period tripled." },
  ],
};

export const redwoodMergerKey: CaseKey = {
  caseId: "redwood-merger",
  checkpoints: {
    breakPick: { kind: "choice", correct: ["33.5"], feedback: { "38": "That's June's price. Peers are down 12% since; a broken Redwood would trade on today's standalone value.", "46.5": "Today's price includes the deal. Without it, there's no reason to hold that value.", "25": "The 52-week low reflects an old, worse moment. Anchor on today's peers." }, worked: "$38.00 × (1 − 12%) ≈ $33.50. The break price is the unaffected price moved with the stocks Redwood would trade like on its own.", hints: ["What have Redwood's peers done since June?", "Move the unaffected price with them.", "$38 × 0.88 ≈ $33.50."] },
    evidence: { kind: "evidence", required: ["peers:basket"], alternatives: [["peers:fn0"]], accepted: ["peers:basket", "peers:fn0", "peers:staples", "market:unaffected"], worked: "The peer-basket row (−12% since 1 June) or the footnote saying a broken Redwood would trade like its peers do today.", hints: ["The evidence is in Exhibit 3.", "Find how comparable stocks moved since the announcement.", "Pin the peer basket row."] },
    annualized: { kind: "numeric", answer: 0.225806, tolerance: { abs: 0.002 }, mistakes: [{ value: 0.075269, code: "period", message: "That's the four-month return. Annualize it: × 12 ÷ 4." }, { value: 0.07, code: "wrong", message: "Divide the $3.50 spread by today's price, not the deal price." }, { value: 0.21, code: "wrong", message: "Use today's price as the denominator: 3.50 ÷ 46.50." }], worked: "Spread = 50 − 46.50 = $3.50. Return = 3.50 ÷ 46.50 = 7.53% over four months = 22.6% a year (simple).", hints: ["Spread = deal price − today's price.", "Divide by today's price.", "Multiply by 12 ÷ 4."] },
    implied: { kind: "numeric", answer: 0.787879, tolerance: { abs: 0.005 }, mistakes: [{ value: 0.708333, code: "stale", message: "That uses the $38 June break price. Use $33.50." }, { value: 0.93, code: "wrong", message: "That's today's price over the deal price. Use (price − break) ÷ (deal − break)." }], worked: "(46.50 − 33.50) ÷ (50.00 − 33.50) = 13.00 ÷ 16.50 = 78.8%. On the stale $38 break it looks like 70.8%, so the spread looks far cheaper than it is.", hints: ["Today's price is a probability-weighted mix of the deal and break prices.", "Solve price = p × deal + (1 − p) × break.", "13 ÷ 16.5."] },
    predict: { kind: "prediction", answer: 0.000415, tolerance: { abs: 0.0015 }, worked: "Per dollar long: on time +7.53% − 1.0% net carry = +6.53%, late +7.53% − 3.0% = +4.53%, break −27.96% − 1.5% = −29.46%. Expected = 0.70 × 6.53% + 0.15 × 4.53% + 0.15 × (−29.46%) = +0.83% of $25M = $0.21M, about 4 bps. Below the 10 bps hurdle.", hints: ["Net carry is dividends (2%) minus financing (5%) for each scenario's months.", "Weight with 70% / 15% / 15%.", "Small and positive: about 4 bps."] },
    expected: { kind: "numeric", answer: 0.001754, tolerance: { abs: 0.0001 }, mistakes: [{ value: 0.002141, code: "stale", message: "That uses the $38 break price. Use $33.50." }, { value: 0.002344, code: "wrong", message: "Include dividends and financing for each scenario's holding period." }], worked: "Per dollar long: on time +6.53%, late +4.53%, break −29.46% (each after net carry). Expected = 0.85 × 6.53% + 0.07 × 4.53% + 0.08 × (−29.46%) = 3.51% of $25M = $0.88M = 17.5 bps.", hints: ["Long P&L = notional × (exit ÷ entry − 1), plus dividends, minus financing.", "Carry runs 4, 12 and 6 months.", "≈ $0.88M ÷ $500M."] },
    maxWeight: { kind: "numeric", answer: 0.033947, tolerance: { abs: 0.0005 }, mistakes: [{ value: 0.050558, code: "stale", message: "That uses the $38 break price. At $33.50 the break costs 29.5% per dollar." }, { value: 0.035769, code: "wrong", message: "Include six months of net carry (−1.5%) in the break loss." }], worked: "Break loss per dollar = 33.50 ÷ 46.50 − 1 − 1.5% net carry = −29.46%. Max weight = 1.0% ÷ 29.46% = 3.39% of NAV.", hints: ["Loss per dollar = price fall plus six months of financing, less dividends.", "Divide the 1% limit by it.", "1% ÷ 29.5% ≈ 3.4%."] },
    terms: { kind: "terms", worked: "Long about 3.0–3.4% (break loss ≈ 88–100 bps, expected ≈ 10.5–12 bps) with an exit rule tied to the regulator (e.g. a complaint to block, or a price below $42). Passing is defensible: there's no reverse termination fee and the window between the two tests is narrow.", grade: mandateGrader(redwoodMerger.tests, { passDecisions: ["none"], bonus: (ctx) => {
      if (ctx.decision === "short") return { points: -0.3, note: "Shorting a cash-deal target bets on a break your own odds put at 8%, at a negative expected value." };
      return (ctx.inputs.stopPrice ?? 0) > 0 ? { points: 0.05, note: "You set an exit rule before entering." } : { points: -0.1, note: "No exit rule: the PM's rules require one before entry." };
    } }), hints: ["Use a $33.50 break price.", "Use the solvers for the largest and smallest weights that pass.", "About 3.0–3.4% long with an exit rule."] },
    eventPnl: { kind: "numeric", answer: -1.344086, tolerance: { abs: 0.02 }, mistakes: [{ value: 1.344086, code: "sign", message: "A long loses when the price falls." }, { value: -1.25, code: "wrong", message: "Divide by the entry price: 44 ÷ 46.50 − 1 = −5.4%." }], worked: "$25M × (44 ÷ 46.50 − 1) = −$1.34M, or −27 bps of NAV before carry. The ex ante process is graded separately.", hints: ["Notional = $25M.", "Return = 44 ÷ 46.50 − 1.", "≈ −$1.34M."] },
    revised: { kind: "choice", correct: ["reunderwrite"], feedback: { add: "The spread widened because the break odds rose and the carry period tripled. Re-underwrite before adding.", hold: "Your 4-month thesis is gone. At 12 months, carry and the higher break odds change the expected value: re-underwrite.", exit: "A second request isn't a block; many deals close after one. Exit only if the re-underwritten numbers fail." }, worked: "At $44 the market implies (44 − 33.50) ÷ 16.50 = 64%. Re-run the scenarios from $44 with a 12-month base case and your new odds; keep a size whose break loss fits 100 bps, or exit if the expected value no longer clears 10 bps.", hints: ["Your entry price is irrelevant now.", "What does $44 imply about the odds?", "Re-underwrite from today and resize."] },
    defend: { kind: "text", sample: "Long Redwood at 3.25% of NAV, exiting if the regulator sues to block or the stock trades below $42. The $3.50 spread is 22.6% annualized if it closes in four months. But the break price is about $33.50, not June's $38: peers are down 12% since. On that break the market implies a 79% close; I have 85% on time plus 7% late. A break would cost 96 bps at 3.25%, inside our limit; at 5% it would be 147 bps. Expected contribution is about 11 bps. The risk is timing: a second request would add six to twelve months of carry, and there's no reverse termination fee.", worked: "Self-assessed against the rubric.", hints: ["Open with side, size and exit rule.", "Explain the break price and the implied probability.", "Give the break loss in bps and the timing risk."] },
  },
  diligence: {
    doj: { id: "doj", kind: "risk", response: "Calder's counsel says the regulator has asked 'informal follow-up questions' about premium dry pet food. No second request has been issued yet.", why: "Informal questions often precede a second request: the delay scenario is live." },
    overlap: { id: "overlap", kind: "data", response: "The overlap is premium dry pet food: 34% combined share. Calder has said it won't divest the Redwood flagship brand.", why: "A large overlap with no remedy offered raises both delay and block odds." },
    standalone: { id: "standalone", kind: "risk", response: "Redwood's Q2 gross margin fell 180 bps on input costs, like its peers. Management withdrew standalone guidance at signing.", why: "Its standalone value fell with peers: the break price isn't $38 any more." },
    rtf: { id: "rtf", kind: "data", response: "None. Calder pays nothing if regulators block the deal.", why: "No reverse termination fee means Calder has little reason to fight a regulator hard." },
    holders: { id: "holders", kind: "data", response: "Merger-arbitrage funds hold about 35% of the float.", why: "If the deal wobbles, arbs sell together: the break could overshoot $33.50 at first." },
    calder: { id: "calder", kind: "data", response: "Calder has committed bank financing and reaffirmed the deal on its last earnings call.", why: "Financing isn't the risk here; the regulator is." },
    precedent: { id: "precedent", kind: "unavailable", response: "The regulator hasn't reviewed a pet-food merger of this size before, so there is no direct precedent.", why: "You must estimate the odds without a clean comparable." },
  },
  topDiligence: ["standalone", "rtf", "doj"],
  discrepancy: { title: "The draft's break price is June's $38; today it's about $33.50", resolution: "Pet-food peers are down 12% since the announcement, so a broken Redwood would trade around $33.50. On that break price a 5% long loses 147 bps in a break, over the 100 bps limit, and the market-implied probability is 79%, not 71%: the spread is fairly priced, not cheap. Size to about 3.0–3.4%.", exhibit: "peers" },
  adjustments: { unaffected: "Not supported: peers are down 12% since June, so $38 overstates where a broken Redwood would trade." },
  negotiate: negotiator([
    { when: (t) => Math.round(t.side ?? 1) === -1, outcome: "reject", message: "You put the break at 8%. Why would we short a cash-deal target at a negative expected value?", why: "A short contradicts the pitch's own probabilities." },
    { when: (t) => Math.round(t.side ?? 1) === 1 && (t.stopPrice ?? 0) <= 0, outcome: "counter", message: "What makes you exit? Give me a stop or a regulatory trigger before we put it on.", counter: (t) => ({ ...t, stopPrice: 42 }), why: "Halden requires a falsifiable exit rule before entry." },
    { when: (t) => Math.round(t.side ?? 1) === 1 && (t.weight ?? 0.05) > 0.034, outcome: "counter", message: "A break to $33.50 costs more than 100 bps at that size. Bring it under 3.4%.", counter: (t) => ({ ...t, weight: 0.0325 }), why: "Break-loss limit is 100 bps of NAV." },
    { when: (t) => Math.round(t.side ?? 1) === 1 && (t.weight ?? 0.05) < 0.0286, outcome: "counter", message: "At that size it doesn't clear 10 bps expected. Size it properly or skip it.", counter: (t) => ({ ...t, weight: 0.0325 }), why: "The event-driven book needs at least 10 bps of expected contribution." },
  ], "Approved. Build it over the week and watch the regulator's docket.", "Within the PM's rules: break loss ≤ 100 bps, expected ≥ 10 bps, an exit rule set."),
  event: REDWOOD_EVENT,
  challenges: [
    metricChallenge({ id: "stress", persona: "risk", when: () => true, metric: "stressBps", which: "stress", unit: "bps", tol: { abs: 0.0002 }, prompt: () => "At a $33.50 break price, what does your frozen position lose in a break, in bps of NAV?", guide: (c) => `${fmt(c.metric("stressBps", "stress"), "bps")} on your terms, against a 100 bps limit.` }),
    metricChallenge({ id: "realized", persona: "pm", when: (c) => c.metric("realized", "stress") !== null && Math.round(c.terms.side ?? 1) !== 0, metric: "realized", which: "stress", unit: "usd_m", tol: { abs: 0.05 }, prompt: () => "At $44.00, what is the realized price P&L on your frozen position?", guide: (c) => `$${fmt(c.metric("realized", "stress"), "usd_m")}. Judge the decision by the process; this is the outcome.` }),
    textChallenge({ id: "unaffected", persona: "risk", when: (c) => (c.adjustments.unaffected ?? "accept") === "accept", prompt: "You used June's $38 as the break price. What have peers done since?", guide: "Fallen 12%. A broken Redwood would trade around $33.50, and the break loss at 5% would be 147 bps." }),
    textChallenge({ id: "none-why", persona: "pm", when: (c) => c.decision === "none", prompt: "You passed. At what price would you buy the spread?", guide: "Be concrete: e.g. below about $45 the implied probability falls under 70% and a 3.4% position clears the hurdle with room to spare." }),
  ],
  fallbackChallenges: [
    { id: "implied44", persona: "risk", prompt: "At $44.00 and a $33.50 break, what close probability does the market now imply?", answer: { value: 0.636364, unit: "pct", tolerance: { abs: 0.005 } }, guide: "(44 − 33.50) ÷ (50 − 33.50) = 63.6%, down from 78.8%." },
    { id: "process", persona: "pm", prompt: "The stock fell to $44. Was the trade a bad decision?", guide: "Judge the process: was the break price current, the size inside the limit, the timing risk priced? A sound arb can mark down on a second request; what matters is the re-underwrite." },
  ],
  interview: [
    { q: "How do you work out the probability the market assigns to a deal closing?", a: "Today's price ≈ p × deal price + (1 − p) × break price, so p = (price − break) ÷ (deal − break), before carry and time value." },
    { q: "How do you estimate a break price?", a: "Start from the unaffected price and move it with comparable stocks and the target's own results since announcement. Don't use the stale pre-deal price." },
    { q: "Why annualize a merger spread?", a: "Because the same $3.50 spread is a great return over four months and a poor one over eighteen. Delay is the most common way arb trades go wrong." },
    { q: "What is a reverse termination fee?", a: "A payment from the buyer to the target if the deal fails for reasons like regulatory blocks. It cushions the break and signals the buyer's commitment." },
    { q: "How do you size a merger-arb position?", a: "To the break loss: max weight = loss limit ÷ loss per dollar if the deal breaks, including carry. Then check expected value after carry." },
  ],
  defensible: [
    { decision: "Long about 3.0–3.4% with an exit rule", when: "The break loss fits 100 bps on a $33.50 break and the expected contribution clears 10 bps." },
    { decision: "No trade", when: "If you think regulators are likelier to delay or block than 15%: the spread is fairly priced on a current break price." },
  ],
  drills: {},
  fixtures: [
    { label: "Annualized gross spread (4 months)", value: (3.5 / 46.5) * 3, unit: "pct" },
    { label: "Implied close probability on a $33.50 break", value: 13 / 16.5, unit: "pct", check: { scenario: "base", metric: "impliedProb", set: { px3: 33.5 }, tol: 1e-9 } },
    { label: "Implied close probability on a $38 break", value: 8.5 / 12, unit: "pct", check: { scenario: "base", metric: "impliedProb", set: { px3: 38 }, tol: 1e-9 } },
    { label: "Expected contribution at 5% long, $33.50 break", value: 0.0017541, unit: "bps", check: { scenario: "base", metric: "expectedBps", set: { px3: 33.5 }, tol: 1e-6 } },
    { label: "Break loss at 5% long, $33.50 break", value: 0.0147285, unit: "bps", check: { scenario: "base", metric: "stressBps", set: { px3: 33.5 }, tol: 1e-6 } },
    { label: "Break loss at 5% long, $38 break", value: 0.0098898, unit: "bps", check: { scenario: "base", metric: "stressBps", set: { px3: 38 }, tol: 1e-6 } },
    { label: "Max weight on a $33.50 break", value: 0.0339474, unit: "pct", check: { scenario: "base", metric: "maxWeight", set: { px3: 33.5 }, tol: 1e-6 } },
    { label: "Downside expected contribution at 5% long", value: 0.000415, unit: "bps", check: { scenario: "downside", metric: "expectedBps", set: { px3: 33.5 }, tol: 1e-6 } },
    { label: "Realized P&L at $44 (5% long)", value: -1.344086, unit: "usd_m", check: { scenario: "event", metric: "realized", tol: 1e-6 } },
  ],
};
