import type { CaseKey } from "../types";
import { mx, pct } from "../format";
import { meridianPortfolio } from "../cases/meridian-portfolio";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const MERIDIAN_EVENT: CaseKey["event"] = {
  id: "nimbus-round",
  date: "2026-10-27",
  title: "Nimbus Data financing",
  body:
    "From the Larkspur Growth III quarterly letter, 27 October 2026:\n\nNimbus Data closed a new round at a valuation 30% below our 30 June mark. Corsair Technology II, a co-investor, has confirmed it will apply the same price. Both funds will reflect it in 30 September NAVs.\n\nCairnside research estimates the write-down, together with the growth-comparable decline already in your model, takes the portfolio about 12% below the June NAV.",
  changes: { markChange: -0.12 },
  changeNotes: ["Portfolio mark change: −12% versus the June NAV (Nimbus written down 30% on top of the comparables decline)."],
  question: "The largest look-through company was just repriced. What is the portfolio worth to you now?",
  paths: [
    { id: "lower", label: "Re-bid at 76%", consequence: "About 13.3% net and 1.48x: just above Meridian's 75% floor." },
    { id: "hold", label: "Hold at 82%", consequence: "About 10.3% and 1.37x: below both tests." },
    { id: "pass", label: "Pass", consequence: "Disciplined if Meridian won't go below about 77%." },
  ],
};

export const meridianPortfolioKey: CaseKey = {
  caseId: "meridian-portfolio",
  checkpoints: {
    markPick: { kind: "choice", correct: ["-8"], feedback: { "0": "Growth comparables are down 16% since June, and growth GPs mark with a one-quarter lag.", "-16": "Buyout and infrastructure (half the NAV) haven't fallen.", "+1": "Buyouts are only 35% of NAV; the growth funds dominate the change." }, worked: "Half the NAV tracks growth comparables down 16%; the rest is about flat. 50% × −16% ≈ −8%.", hints: ["Which funds track the growth index?", "What share of NAV are they?", "50% × −16% = −8%."] },
    evidence: { kind: "evidence", required: ["comps:growth"], alternatives: [["comps:est"], ["comps:fn0"]], accepted: ["comps:growth", "comps:est", "comps:fn0", "teaser:marks"], worked: "Growth comparables are down 16% since the 30 June reference date, and growth GPs mark with a one-quarter lag.", hints: ["The adviser says marks are 'current'.", "Exhibit 3 shows what happened since.", "Pin the growth comparables row."] },
    price: { kind: "numeric", answer: 92.4, tolerance: { abs: 0.05 }, mistakes: [{ value: 98.4, code: "wrong", message: "Reimburse calls but deduct distributions: 98.4 + 2 − 8 = 92.4." }, { value: 98.4 - 2 + 8, code: "sign", message: "The signs are reversed: the buyer reimburses calls and the seller keeps distributions." }, { value: 93.48, code: "wrong", message: "Apply the % to reference NAV, then adjust: don't apply it to adjusted NAV." }], worked: "82% × $120M = $98.4M, plus $2M of calls, minus $8M of distributions = $92.4M.", hints: ["Start with the % × reference NAV.", "Then settle calls and distributions dollar for dollar.", "98.4 + 2 − 8 = 92.4."] },
    realDisc: { kind: "numeric", answer: 1 - 92.4 / (114 * 0.92), tolerance: { abs: 0.002 }, mistakes: [{ value: 0.18, code: "stale", message: "That's the headline discount to the June NAV." }, { value: 0.189474, code: "stale", message: "That's the discount to adjusted NAV before the mark-down." }], worked: "Marked NAV = $114M × 0.92 = $104.9M. Discount = 1 − 92.4 ÷ 104.9 = 11.9%, not 18%.", hints: ["Mark down the adjusted NAV first.", "Then compare the price with it.", "1 − 92.4 ÷ 104.88 ≈ 11.9%."] },
    nimbus: { kind: "numeric", answer: 0.135, tolerance: { abs: 0.002 }, mistakes: [{ value: 0.075, code: "wrong", message: "That's only Larkspur. Corsair owns Nimbus too." }, { value: 0.7, code: "wrong", message: "Weight each fund's exposure by its share of NAV." }], worked: "25% × 30% + 15% × 40% = 7.5% + 6.0% = 13.5% of NAV in one company.", hints: ["Look-through = fund share × company share.", "Add both funds.", "0.075 + 0.06 = 13.5%."] },
    predict: { kind: "prediction", answer: 1.173291, tolerance: { abs: 0.15 }, worked: "Two years late at 85% of GP expectations: fees keep running, the unfunded calls come before exits, and peak funding rises to about $112M. MOIC falls to about 1.17x despite an 18% headline discount.", hints: ["Fees are charged every year the NAV is outstanding.", "85% of expected exits cuts the gains roughly in half.", "About 1.2x."] },
    terms: { kind: "terms", worked: "Bid about 76–78%. On an 8% mark-down, 78% earns 14.0% and 1.51x; after the Nimbus write-down, 76% earns 13.3% and 1.48x. Meridian's floor is 75%.", grade: mandateGrader(meridianPortfolio.tests, { passDecisions: ["pass"], bonus: (ctx) => ((ctx.inputs.markChange ?? 0) <= -0.08 + 1e-9 ? { points: 0.05, note: "You marked down the growth funds." } : null) }), hints: ["Reject 'marks are current' first.", "Use the solver for the highest bid that meets both tests.", "About 76–78%."] },
    eventIrr: { kind: "numeric", answer: 0.10303, tolerance: { abs: 0.0025 }, mistakes: [{ value: 0.119817, code: "stale", message: "That's before the Nimbus news: use the 'After event' scenario." }], worked: "At a −12% mark the 82% bid earns about 10.3%.", hints: ["Open the 'After event' scenario.", "Keep the bid at 82%.", "About 10.3%."] },
    revised: { kind: "choice", correct: ["lower", "pass"], feedback: { hold: "Nimbus is 13.5% of NAV: its write-down moves the whole portfolio about 4 points.", finance: "Financing lifts IRR by adding risk; it doesn't change what the portfolio is worth." }, worked: "Re-bid near 76% (13.3%, 1.48x) or pass if Meridian won't go there.", hints: ["Run the solver on the 'After event' scenario.", "Compare with Meridian's floor.", "Lower or pass."] },
    defend: { kind: "text", sample: "Bid 76% of June NAV: $85.2M at closing after settling $2M of calls and $8M of distributions. Half the NAV is growth and venture marked in June; comparables are down 16% and Nimbus just repriced 30% lower, so we underwrite NAV 12% below June. On that basis the discount is about 15%, not 24%. Nimbus is 13.5% of NAV across two funds. We also take on $25M of unfunded commitments. Net to us: about 13.3% and 1.48x. The original funds' 1.31x TVPI isn't our return. I walk away above 77% or if Q3 marks fall further.", worked: "Self-assessed against the rubric.", hints: ["Lead with the bid and the cash at closing.", "Mark the NAV and give the real discount.", "Name concentration and unfunded commitments."] },
  },
  diligence: {
    q3: { id: "q3", kind: "data", response: "Vantage and Harrow have published September marks: +1% and 0%. The three growth funds publish in November.", why: "The stale marks are in the growth funds." },
    nimbus: { id: "nimbus", kind: "risk", response: "Nimbus is raising a new round; Larkspur says terms are 'not final' and declines to share the price.", why: "The largest look-through holding may be repriced." },
    calls: { id: "calls", kind: "data", response: "Corsair and Tallis will call most of the $25M over three years for follow-on investments in existing companies.", why: "Follow-ons in the growth portfolio, including Nimbus." },
    rofr: { id: "rofr", kind: "data", response: "Two GPs hold rights of first refusal; both have waived them in past sales.", why: "Execution risk is low." },
    vantage: { id: "vantage", kind: "data", response: "Keel Logistics' sale is signed and expected to close within six months.", why: "Supports the Year 1 distribution." },
    fees: { id: "fees", kind: "unavailable", response: "Tallis's fee basis is in a side letter Meridian can't share before signing.", why: "A small, unknown fee risk." },
    pipeline: { id: "pipeline", kind: "data", response: "Vantage expects two more exits within 18 months; the growth funds have no exits planned before 2028.", why: "Early cash comes from the buyout fund." },
  },
  topDiligence: ["q3", "nimbus", "calls"],
  discrepancy: { title: "An 18% discount to a June NAV that the market has already marked down", resolution: "Half the NAV is in growth and venture funds that mark with a lag; comparables are down 16% since June, so the portfolio is worth about 8% less (12% after the Nimbus repricing). At 82% the real discount is about 12%, Nimbus is 13.5% of NAV across two funds, and $25M of unfunded commitments come with the interests.", exhibit: "comps" },
  adjustments: { marks: "Not supported: growth comparables are down 16% since the reference date." },
  negotiate: negotiator([
    { when: (t) => (t.pricePct ?? 0.82) < 0.75, outcome: "reject", message: "Meridian won't sell below 75% of NAV.", counter: (t) => ({ ...t, pricePct: 0.75 }), why: "Seller's floor is 75%." },
    { when: (t) => (t.deferredPct ?? 0) > 0.25, outcome: "counter", message: "Meridian can defer at most 25% of the price, for one year.", counter: (t) => ({ ...t, deferredPct: 0.25 }), why: "Pension needs most of the cash this year." },
    { when: (t, h) => (t.pricePct ?? 0.82) < 0.8 && h.length === 0, outcome: "counter", message: "We have another bid at 80%. Can you match it?", counter: (t) => ({ ...t, pricePct: 0.8 }), why: "Advisers create tension." },
  ], "Meridian accepts your bid subject to GP consents.", "At or above 75%, with no more than 25% deferred."),
  event: MERIDIAN_EVENT,
  challenges: [
    metricChallenge({ id: "irr", persona: "cio", when: () => true, metric: "buyerIrr", which: "stress", unit: "pct", tol: { abs: 0.0025 }, prompt: () => "After the Nimbus news, what net IRR does your frozen bid earn?", guide: (c) => `${pct(c.metric("buyerIrr", "stress"))} on your terms against a 13% hurdle.` }),
    metricChallenge({ id: "moic", persona: "lp", when: () => true, metric: "buyerMoic", which: "stress", unit: "x", tol: { abs: 0.01 }, prompt: () => "And your net multiple?", guide: (c) => `${mx(c.metric("buyerMoic", "stress"))}; the original funds' TVPI is a different number.` }),
    textChallenge({ id: "marks", persona: "risk", when: (c) => (c.adjustments.marks ?? "accept") === "accept", prompt: "You priced off June marks. What has the growth market done since?", guide: "Fallen 16%. Mark the growth half of the portfolio down: about −8% overall." }),
    textChallenge({ id: "unfunded", persona: "risk", when: () => true, prompt: "What are you committing to beyond the closing price?", guide: "$25M of unfunded commitments, mostly follow-ons in the growth funds: all-in exposure is the price plus $25M." }),
  ],
  fallbackChallenges: [
    { id: "tvpi", persona: "lp", prompt: "What is the original funds' TVPI, and why isn't it your return?", answer: { value: (110 + 120) / 175, unit: "x", tolerance: { abs: 0.01 } }, guide: "(110 + 120) ÷ 175 = 1.31x: Meridian's history since 2015. Your return depends on what you pay today and what the NAV becomes." },
    { id: "discount", persona: "cio", prompt: "Why can buying at a discount still lose money?", guide: "If marks are stale, exits slip or come in below plan, the discount can be smaller than the decline, and fees and calls continue meanwhile." },
  ],
  interview: [
    { q: "What is a stale mark?", a: "A NAV that reflects an earlier valuation date and hasn't caught up with market moves since. Common in growth and venture funds." },
    { q: "How do you settle calls and distributions after the reference date?", a: "The buyer reimburses calls the seller paid and the price is reduced by distributions the seller received, dollar for dollar." },
    { q: "Why does look-through concentration matter in a portfolio?", a: "Several funds can own the same company; the portfolio is less diversified than the fund count suggests." },
    { q: "What does assuming unfunded commitments mean for the buyer?", a: "The buyer must fund future capital calls; they add to total exposure and peak funding." },
    { q: "Why isn't fund TVPI the buyer's return?", a: "TVPI measures the original LP's history. The buyer's return depends on the price paid and the cash flows from closing onward." },
  ],
  defensible: [
    { decision: "Bid about 76–78%", when: "With the growth funds marked down; 76% still meets both tests after the Nimbus repricing." },
    { decision: "Pass", when: "If Meridian holds above about 77%." },
    { decision: "Bid at 82%", when: "Not defensible: about 12% net once the growth funds are marked down, and about 10% after Nimbus." },
  ],
  drills: { price: "discount_nav", realDisc: "discount_nav", predict: "tvpi", eventIrr: "irr", nimbus: "discount_nav" },
  fixtures: [
    { label: "Closing price at 82%", value: 92.4, unit: "usd_m", check: { scenario: "base", metric: "closingPrice", tol: 1e-9 } },
    { label: "Adjusted NAV", value: 114, unit: "usd_m", check: { scenario: "base", metric: "adjustedNav", tol: 1e-9 } },
    { label: "Buyer IRR at 82%, −8% marks", value: 0.119817, unit: "pct", check: { scenario: "base", metric: "buyerIrr", set: { markChange: -0.08 }, tol: 1e-5 } },
    { label: "Buyer IRR at 82%, June marks", value: 0.15335, unit: "pct", check: { scenario: "base", metric: "buyerIrr", tol: 1e-5 } },
    { label: "Downside MOIC", value: 1.173291, unit: "x", check: { scenario: "downside", metric: "buyerMoic", set: { markChange: -0.08 }, tol: 1e-5 } },
    { label: "Event IRR at 82%", value: 0.10303, unit: "pct", check: { scenario: "event", metric: "buyerIrr", tol: 1e-5 } },
    { label: "Event IRR at 76%", value: 0.132818, unit: "pct", check: { scenario: "event", metric: "buyerIrr", set: { pricePct: 0.76 }, tol: 1e-5 } },
    { label: "Event MOIC at 76%", value: 1.484044, unit: "x", check: { scenario: "event", metric: "buyerMoic", set: { pricePct: 0.76 }, tol: 1e-5 } },
    { label: "Buyer IRR at 78%, −8% marks", value: 0.139968, unit: "pct", check: { scenario: "base", metric: "buyerIrr", set: { markChange: -0.08, pricePct: 0.78 }, tol: 1e-5 } },
    { label: "Fund TVPI (original funds)", value: 230 / 175, unit: "x", check: { scenario: "base", metric: "fundTvpi", tol: 1e-9 } },
    { label: "Nimbus look-through share", value: 0.135, unit: "pct" },
  ],
};
