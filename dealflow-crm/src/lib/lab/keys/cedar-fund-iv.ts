import type { CaseKey } from "../types";
import { mx, pct } from "../format";
import { cedarFundIV } from "../cases/cedar-fund-iv";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const CEDAR_EVENT: CaseKey["event"] = {
  id: "alder-delay",
  date: "2026-05-20",
  title: "GP update: Alder Health process paused",
  body:
    "From the GP's annual meeting, 20 May 2026:\n\nThe Alder Health sale process has been paused after two bidders withdrew over reimbursement changes. We expect to relaunch in 2027. Valuations are unchanged, but we now expect each remaining exit to take about a year longer than our March plan. We will seek a one-year extension of the fund term.",
  changes: { exitDelay: 1 },
  changeNotes: ["Every exit, and the return of future calls, moves one year later. Exit values are unchanged."],
  question: "Nothing was written down, but every exit moved a year. How do you respond?",
  paths: [
    { id: "rebid", label: "Lower the bid to about 76%", consequence: "At 76% the buyer earns about 13.7% and 1.47x even with the delay." },
    { id: "defer", label: "Keep 80% with 25% deferred a year", consequence: "Deferral helps timing a little (about 12.5% IRR), but doesn't replace a lower price." },
    { id: "hold", label: "Hold 85%", consequence: "The multiple barely moves (1.30x) but the IRR falls from 15.3% to 9.1%: time is the cost." },
  ],
};

export const cedarFundIVKey: CaseKey = {
  caseId: "cedar-fund-iv",
  checkpoints: {
    dists: { kind: "choice", correct: ["6"], feedback: { "0": "The GP statement shows Harlow paid on 20 March, to the LP of record: the seller.", "5": "Calls and distributions are separate adjustments: the call is added, the distribution deducted.", "1": "$1.0M is the call the seller paid, not cash it received." }, worked: "The seller received the $6.0M Harlow distribution on 20 March 2026, after the 31 December reference date (Exhibit 2).", hints: ["Exhibit 2 lists activity after 31 December.", "Who was the LP of record on 20 March?", "$6.0M."] },
    evidence: { kind: "evidence", required: ["capacct:dist"], alternatives: [["capacct:fn0"]], accepted: ["capacct:dist", "capacct:fn0", "capacct:close"], worked: "The Harlow distribution row (−$6.0M on 20 March) or the footnote that it was paid to the seller.", hints: ["The evidence is in Exhibit 2.", "Find the Harlow line.", "Pin the distribution row or the footnote."] },
    adjNav: { kind: "numeric", answer: 35, tolerance: { abs: 0.01 }, mistakes: [{ value: 40, code: "stale", message: "That's the 31 December NAV, before the call and the distribution." }, { value: 46, code: "sign", message: "Distributions reduce NAV; calls increase it." }, { value: 41, code: "wrong", message: "You added the call but kept Harlow, which has already been paid out." }], worked: "Adjusted NAV = 40.0 + 1.0 call − 6.0 distribution = $35.0M, which matches the GP's 31 March closing NAV.", hints: ["Start from the 31 December NAV.", "Add calls and subtract distributions since then.", "40 + 1 − 6 = 35."] },
    price: { kind: "numeric", answer: 29, tolerance: { abs: 0.01 }, mistakes: [{ value: 34, code: "stale", message: "That's the headline quote: the transfer terms add calls and deduct distributions since the reference date." }, { value: 35, code: "wrong", message: "You added the call but forgot to deduct the $6.0M Harlow distribution." }, { value: 29.75, code: "wrong", message: "The percentage applies to the reference NAV, then the adjustments follow dollar for dollar." }], worked: "Closing price = 85% × 40.0 + 1.0 − 6.0 = $29.0M. The '$34.0M' headline overstates the cash by $5.0M.", hints: ["Price = bid % × reference NAV, then adjust.", "Add calls the seller paid; subtract distributions it received.", "34 + 1 − 6 = 29."] },
    discount: { kind: "numeric", answer: 1 - 29 / 35, tolerance: { abs: 0.0005 }, mistakes: [{ value: 0.15, code: "stale", message: "15% is the headline discount to the stale reference NAV." }, { value: 29 / 35, code: "wrong", message: "That's price ÷ NAV. Discount = 1 − that." }], worked: "Discount to adjusted NAV = 1 − 29.0 ÷ 35.0 = 17.1%.", hints: ["Discount = 1 − price ÷ NAV acquired.", "Use the closing price and the adjusted NAV.", "1 − 29/35 = 17.1%."] },
    predict: { kind: "prediction", answer: 1.066725, tolerance: { abs: 0.05 }, worked: "Exits 20% lower take about $6M off distributions and the delay adds two more years of fees and calls before any cash returns. The buyer gets back about 1.07x: a 17% discount barely survives.", hints: ["Remaining value falls about 20%.", "Fees run two extra years on the NAV still held.", "Just above 1.0x."] },
    tvpi: { kind: "choice", correct: ["none"], feedback: { same: "TVPI measures the fund since 2017 from the original LPs' cost. You buy at today's price.", higher: "A discount helps, but your multiple is future distributions ÷ your price, not the fund's history.", dpi: "DPI is also the fund's history. Neither is the buyer's return." }, worked: "Fund TVPI (1.70x) and DPI (0.83x) describe the original LP's experience. The buyer's return is future distributions ÷ (closing price + calls + fees): about 1.35x here.", hints: ["Whose cost is in the TVPI denominator?", "The original LP paid in $46M since 2017.", "Your return is about what you pay and what's left."] },
    terms: { kind: "terms", worked: "Bid about 76% of the 31 December NAV ($25.4M at closing): about 23% IRR on the GP's plan, still 13.7% and 1.47x if exits slip a year. The seller's floor is 75%.", grade: mandateGrader(cedarFundIV.tests, { passDecisions: ["pass"], bonus: (ctx) => ((ctx.inputs.distsSince ?? 0) >= 6 - 1e-9 ? { points: 0.05, note: "You deducted the Harlow distribution in your model." } : null) }), hints: ["Use the solver for the highest bid that meets both tests.", "Then test it with exits a year later.", "About 76–77% survives a one-year delay."] },
    eventIrr: { kind: "numeric", answer: 0.091032, tolerance: { abs: 0.0025 }, mistakes: [{ value: 0.152936, code: "stale", message: "That's before the update: use the 'After event' scenario." }], worked: "With every exit a year later, the buyer funds Year 1 calls and fees with no distributions. IRR falls to about 9.1% while the multiple barely changes (1.30x).", hints: ["Open the 'After event' scenario at 85%.", "Year 1 is now a net outflow of about $2.5M.", "About 9.1%."] },
    revised: { kind: "choice", correct: ["rebid", "walk"], feedback: { hold: "At 85% the IRR is about 9.1%: well below 13%.", defer: "Deferring 25% a year at 85% only lifts the IRR to about 9.9%; deferral is a timing tool, not a price cut." }, worked: "Lower the bid: about 77% is the most that still earns 13% with the delay (76% leaves a cushion). Withdraw if the seller won't go below 80%.", hints: ["Run the solver on the 'After event' scenario.", "Compare deferral with a lower price.", "Re-bid near 76% or walk."] },
    defend: { kind: "text", sample: "Bid 76% of the 31 December NAV: $25.4M at closing after adding the $1.0M February call and deducting the $6.0M Harlow distribution the seller already received. That's a 27% discount to the $35.0M we actually buy. The fund's 1.70x TVPI is the seller's history; our return is about 23% on the GP's plan and still 13.7% net (1.47x) if every exit slips a year, as the Alder update suggests. Alder is 40% of NAV, so a second failed process or a write-down below 0.9x would take us under 13%: I'd walk above 80%.", worked: "Self-assessed against the rubric.", hints: ["State the bid in percent and in dollars at closing.", "Show the Harlow and call adjustments.", "Name the IRR with a one-year delay and the concentration in Alder."] },
  },
  diligence: {
    alder: { id: "alder", kind: "risk", response: "Two of four bidders dropped after the March reimbursement proposal. The GP is 'confident of a 2026 close' but has not set a new date.", why: "Alder is 40% of NAV: its timing drives the IRR." },
    marks: { id: "marks", kind: "data", response: "Public healthcare services comps fell about 6% in Q1; food and software comps were flat. The GP has not finalized Q1 marks.", why: "A stale mark is a reason to test a haircut." },
    dunmore: { id: "dunmore", kind: "data", response: "The waiver reset leverage covenants for 18 months in exchange for a $3M equity cure the fund already paid.", why: "Dunmore is 10% of NAV and marked well below cost." },
    consent: { id: "consent", kind: "data", response: "The GP will consent to a transfer to a qualified buyer. No right of first refusal.", why: "Removes closing risk." },
    extension: { id: "extension", kind: "risk", response: "The fund's term ends in 2027. The GP has said it may request a one-year extension.", why: "Extensions usually mean slower exits and more fees." },
    calls: { id: "calls", kind: "data", response: "About $2M for a Cascade add-on and $2M for fees and expenses over two years.", why: "The unfunded is not optional: you owe it." },
    seller: { id: "seller", kind: "unavailable", response: "The intermediary says the pension plan is 'rebalancing'.", why: "You rarely learn the seller's real motive." },
  },
  topDiligence: ["alder", "extension", "marks"],
  discrepancy: { title: "'$34.0M plus Harlow upside': Harlow was paid to the seller on 20 March", resolution: "The $6.0M Harlow distribution was paid to the seller after the 31 December reference date, so it comes off the price dollar for dollar. The February call is added back. Cash at closing at 85% is $29.0M for $35.0M of NAV: a 17.1% discount. The buyer's return is about 15.3% on the GP's plan and falls to 9.1% if exits slip a year.", exhibit: "capacct" },
  adjustments: { harlow: "Not valid: the distribution was paid before closing and comes off the price." },
  negotiate: negotiator([
    { when: (t) => (t.pricePct ?? 0.85) < 0.75, outcome: "reject", message: "The pension plan won't sell below 75% of December NAV.", counter: (t) => ({ ...t, pricePct: 0.75 }), why: "Seller's floor is 75%." },
    { when: (t) => (t.deferredPct ?? 0) > 0.25, outcome: "counter", message: "We can defer at most 25%, paid at the first anniversary.", counter: (t) => ({ ...t, deferredPct: 0.25, deferredYear: 1 }), why: "Seller's deferral limit." },
    { when: (t) => (t.deferredYear ?? 1) > 1 && (t.deferredPct ?? 0) > 0, outcome: "counter", message: "Deferred consideration must be paid at the first anniversary.", counter: (t) => ({ ...t, deferredYear: 1 }), why: "Seller's deferral limit." },
    { when: (t, h) => (t.pricePct ?? 0.85) < 0.8 && h.length === 0, outcome: "counter", message: "We have another bid at 80%. Can you match it?", counter: (t) => ({ ...t, pricePct: 0.8 }), why: "Intermediaries test bidders with competing tension." },
  ], "Accepted. We'll circulate the transfer agreement.", "Within the seller's limits: at least 75% of December NAV and no more than 25% deferred a year."),
  event: CEDAR_EVENT,
  challenges: [
    metricChallenge({ id: "irr-event", persona: "cio", when: () => true, metric: "buyerIrr", which: "stress", unit: "pct", tol: { abs: 0.0025 }, prompt: () => "With every exit a year later, what net IRR does your frozen bid earn?", guide: (c) => `${pct(c.metric("buyerIrr", "stress"))} on your terms, against a 13% target.` }),
    metricChallenge({ id: "moic-event", persona: "lp", when: () => true, metric: "buyerMoic", which: "stress", unit: "x", tol: { abs: 0.01 }, prompt: () => "And the net multiple after the delay?", guide: (c) => `${mx(c.metric("buyerMoic", "stress"))}. The multiple hardly changes: delay hurts the IRR, not the multiple.` }),
    textChallenge({ id: "harlow", persona: "risk", when: (c) => (c.adjustments.harlow ?? "accept") === "accept", prompt: "Your model keeps Harlow inside the NAV. Where is that $6.0M today?", guide: "In the seller's bank account since 20 March. Deduct it: the transfer terms adjust the price dollar for dollar." }),
    textChallenge({ id: "pass-what", persona: "cio", when: (c) => c.decision === "pass", prompt: "You passed. At what price would you have bought?", guide: "Give a number: e.g. about 76% of December NAV, which earns 13.7% even with a one-year delay." }),
  ],
  fallbackChallenges: [
    { id: "discount-loss", persona: "lp", prompt: "If every exit slips two years and comes in 20% below the GP's plan, what net multiple does the buyer earn at 85%?", answer: { value: 1.066725, unit: "x", tolerance: { abs: 0.01 } }, guide: "About 1.07x: a 17% discount barely returns your money once exits are late and below plan." },
    { id: "tvpi", persona: "cio", prompt: "Why is the fund's 1.70x TVPI not your return?", guide: "It measures the original LP's $46M paid in since 2017. You pay today's price for what's left." },
  ],
  interview: [
    { q: "What is a reference date, and why do secondary prices adjust after it?", a: "The NAV date the bid is quoted against. Cash moves between that date and closing, so calls the seller paid are added and distributions it received are deducted, dollar for dollar." },
    { q: "Why can buying at a 30% discount still lose money?", a: "The discount is to a NAV estimate. If exits are late, below the mark, or eaten by fees and unfunded calls, distributions can fall short of what you paid." },
    { q: "Why did a one-year delay cut the IRR by six points but barely move the multiple?", a: "The cash is the same; it just arrives later. IRR penalizes time, the multiple doesn't." },
    { q: "What does deferred consideration do for a buyer?", a: "It pays part of the price later, which raises IRR a little and acts like seller financing. It doesn't change the amount paid." },
    { q: "Why separate fund TVPI from buyer MOIC?", a: "TVPI is the original LP's history on its own cost. The buyer's multiple is future distributions divided by the buyer's price plus calls." },
  ],
  defensible: [
    { decision: "Bid about 76% of December NAV", when: "Earns about 13.7% even if exits slip a year; the seller's floor is 75%." },
    { decision: "Bid up to about 87% before the update", when: "Only on the GP's original timing, with the Harlow deduction." },
    { decision: "Pass", when: "If the seller holds above 80% after the Alder update." },
  ],
  drills: { adjNav: "discount_nav", price: "discount_nav", discount: "discount_nav", eventIrr: "irr", predict: "tvpi", tvpi: "tvpi" },
  fixtures: [
    { label: "Adjusted NAV", value: 35, unit: "usd_m", check: { scenario: "base", metric: "adjustedNav", set: { distsSince: 6 } } },
    { label: "Closing price at 85%", value: 29, unit: "usd_m", check: { scenario: "base", metric: "closingPrice", set: { distsSince: 6 } } },
    { label: "Discount to adjusted NAV", value: 1 - 29 / 35, unit: "pct", check: { scenario: "base", metric: "discountAdj", set: { distsSince: 6 }, tol: 1e-9 } },
    { label: "Buyer net IRR at 85%", value: 0.152936, unit: "pct", check: { scenario: "base", metric: "buyerIrr", set: { distsSince: 6 }, tol: 1e-5 } },
    { label: "Buyer net MOIC at 85%", value: 1.349655, unit: "x", check: { scenario: "base", metric: "buyerMoic", set: { distsSince: 6 }, tol: 1e-5 } },
    { label: "Buyer net IRR after delay at 85%", value: 0.091032, unit: "pct", check: { scenario: "event", metric: "buyerIrr", set: { distsSince: 6 }, tol: 1e-5 } },
    { label: "Buyer net IRR after delay at 76%", value: 0.136687, unit: "pct", check: { scenario: "event", metric: "buyerIrr", set: { distsSince: 6, pricePct: 0.76 }, tol: 1e-5 } },
    { label: "80% with 25% deferred, after delay", value: 0.12514, unit: "pct", check: { scenario: "event", metric: "buyerIrr", set: { distsSince: 6, pricePct: 0.8, deferredPct: 0.25 }, tol: 1e-5 } },
    { label: "Downside net MOIC at 85%", value: 1.066725, unit: "x", check: { scenario: "downside", metric: "buyerMoic", set: { distsSince: 6 }, tol: 1e-5 } },
    { label: "Fund TVPI", value: 78 / 46, unit: "x", check: { scenario: "base", metric: "fundTvpi", tol: 1e-9 } },
  ],
};
