import type { CaseKey, TermsContext } from "../types";
import { n } from "../format";
import { metricValue } from "../runtime";
import { metricChallenge, negotiator, textChallenge } from "./helpers";

export const SUMMIT_CV_EVENT: CaseKey["event"] = {
  id: "reprice",
  date: "2031-02-24",
  title: "Lead buyer re-prices",
  body:
    "From Granite Peak Partners, 24 February 2031:\n\nOstrander Secondaries has reduced its price to 80% of NAV, citing higher costs on the credit facility it uses to fund continuation-fund purchases. Its view of Summit is unchanged. All other terms stand. The election deadline is extended by two weeks.",
  changes: { pricePct: 0.8 },
  changeNotes: ["The price falls from 90% to 80% of NAV ($216M); nothing about Summit has changed."],
  question: "The cash offer fell, but Summit is worth the same. Does your election change?",
  paths: [
    { id: "check", label: "Demand a market check, and roll if 80% stands", consequence: "At 80%, rolling is worth about $0.46M more than selling at your view (more with better roll terms)." },
    { id: "sell", label: "Sell at 80%", consequence: "You take $17.3M for a stake you value at about $17.7M." },
    { id: "approve", label: "Approve the re-price without a market check", consequence: "Fund III LPs who sell get 10 points less, and the GP's process has had a single bidder." },
  ],
};

/** Grades the election on the student's own base case (before the re-price): choose whichever is worth more. */
function grade(ctx: TermsContext) {
  const adv = metricValue(ctx.base, "rollAdvantage");
  const view = ctx.inputs.exitHaircut ?? 1;
  const usedGp = view > 0.9 + 1e-9;
  const rolled = ctx.decision === "roll" || ctx.decision === "negotiate";
  let fraction: number;
  let feedback: string;
  if (adv === null) return { fraction: 0, feedback: "No roll value could be computed." };
  if (rolled === adv >= 0) {
    fraction = 1;
    feedback = rolled ? `Rolling is worth $${n(adv)}M more than selling on your terms.` : `Selling is worth $${n(-adv)}M more than rolling on your terms.`;
  } else {
    fraction = 0.4;
    feedback = rolled ? `On your own numbers, selling is worth $${n(-adv)}M more than rolling.` : `On your own numbers, rolling is worth $${n(adv)}M more than selling.`;
  }
  if (usedGp) {
    fraction -= 0.3;
    feedback += " But you used the GP's projection: the comparable-sale evidence supports about 1.40x, not 1.75x.";
  }
  if (ctx.decision === "negotiate" && ((ctx.terms.carry ?? 0.15) < 0.15 || (ctx.terms.feePct ?? 0.01) < 0.01)) {
    fraction += 0.05;
    feedback += " You won better terms for rolling LPs.";
  }
  return { fraction: Math.max(0, Math.min(1, fraction)), feedback };
}

export const summitContinuationKey: CaseKey = {
  caseId: "summit-continuation",
  checkpoints: {
    viewPick: { kind: "choice", correct: ["own"], feedback: { gp: "The GP earns new carry and fees if you roll: its projection is not neutral. Comparable sales were 10–11x, not 12.5x.", fair: "The fairness opinion is about the price, it's paid by the GP, and it doesn't project an exit.", nav: "Summit is still growing about 8% a year; 1.0x ignores four years of growth." }, worked: "Use your own view: about 8% growth and a 10.5x exit, roughly 1.40x NAV in four years.", hints: ["Who benefits if you roll?", "Compare the GP's exit multiple with comparable sales.", "About 1.40x."] },
    evidence: { kind: "evidence", required: ["fairness:comps"], alternatives: [["fairness:view"], ["track:ebitda"]], accepted: ["fairness:comps", "fairness:view", "fairness:growth", "track:ebitda", "letter:plan"], worked: "Elevator-service businesses sold at 10–11x, below the GP's 12.5x exit, and Summit's growth has been about 8% a year.", hints: ["The GP's plan assumes 12.5x.", "Look at the market evidence in Exhibit 3.", "Pin the comparable sales."] },
    sellCash: { kind: "numeric", answer: 19.44, tolerance: { abs: 0.05 }, mistakes: [{ value: 21.6, code: "wrong", message: "That's your share of NAV; the price is 90% of it." }, { value: 243, code: "unit", message: "That's the whole price: you own 8%." }], worked: "8% × 90% × $270M = $19.44M.", hints: ["Price = 90% of NAV.", "Your share is 8%.", "0.08 × 243 = 19.44."] },
    gpCarry: { kind: "numeric", answer: 18.6, tolerance: { abs: 0.1 }, mistakes: [{ value: 24, code: "wrong", message: "Carry is on the gain over cost ($243M − $150M), not on NAV over cost." }, { value: 48.6, code: "wrong", message: "Carry is 20% of the gain, not of the price." }], worked: "20% × ($243M − $150M) = $18.6M paid to the GP at closing: a reason the GP wants the deal done, and a reason to scrutinize the price.", hints: ["Gain = price − cost.", "Carry is 20% of the gain.", "0.2 × 93 = 18.6."] },
    implied: { kind: "numeric", answer: Math.pow(1.75, 0.25) - 1, tolerance: { abs: 0.002 }, mistakes: [{ value: 0.1875, code: "wrong", message: "That's simple interest (0.75 ÷ 4). Returns compound." }], worked: "1.75^(1/4) − 1 = 15.0% a year, about twice Summit's historical EBITDA growth.", hints: ["Solve (1 + r)^4 = 1.75.", "Take the fourth root.", "About 15%."] },
    predict: { kind: "prediction", answer: 12.148061, tolerance: { abs: 1.5 }, worked: "Two years late at about 1.23x NAV, with fees and carry, rolling is worth about $12.1M today against $19.4M of cash.", hints: ["Six years of discounting at 12% halves a payment.", "1.23x NAV less carry and fees.", "About $12M."] },
    terms: { kind: "terms", worked: "At 90% sell: on your 1.40x view, cash ($19.44M) beats rolling ($17.74M PV), even with 10% carry and a 0.75% fee ($18.18M). Rolling only wins if you accept the GP's 1.75x or the price falls below about 82%.", grade, hints: ["Reject the GP's projection first.", "Compare 'LP proceeds if selling' with 'LP value if rolling'.", "The solver shows the price at which the answer flips."] },
    eventAdv: { kind: "numeric", answer: 0.458368, tolerance: { abs: 0.05 }, mistakes: [{ value: -1.701632, code: "stale", message: "That's at 90%: use the 'After event' scenario." }], worked: "Sale cash falls to $17.28M; rolling is still worth $17.74M: rolling now wins by about $0.46M.", hints: ["Open the 'After event' scenario on the proposed terms.", "Read 'Rolling minus selling'.", "About +$0.46M."] },
    revised: { kind: "choice", correct: ["check"], feedback: { sell: "Cash is certain, but at 80% it's less than what your stake is worth to you.", approve: "As an advisory committee member you should insist on price discovery before approving a 10-point cut with a single bidder.", gp: "Right election for the wrong reason: rolling wins on your own 1.40x view at 80%." }, worked: "Push for a market check. If 80% stands, rolling is worth more than selling on your own numbers.", hints: ["Did the re-price change Summit's value?", "Compare sale cash with the PV of rolling at 80%.", "Market check, then roll."] },
    defend: { kind: "text", sample: "Sell at 90%: $19.44M. Summit has done well (EBITDA $23M to $31M), but the GP's 1.75x needs a 12.5x exit when comparable sales were 10–11x. On our 1.40x view, rolling is worth $17.7M at 12%, even with lower carry only $18.2M. The GP is on both sides: it earns $18.6M of Fund III carry at closing plus new fees and carry, and Ostrander is the only bidder. Fund III's 2.1x is history, not this decision. Below about 82% the answer flips, so if the price is cut we demand a market check and roll.", worked: "Self-assessed against the rubric.", hints: ["Lead with the election and the cash.", "Compare with the PV of rolling.", "Name the conflicts and the flip price."] },
  },
  diligence: {
    process: { id: "process", kind: "risk", response: "The adviser contacted six buyers; only Ostrander bid. Two others declined because of the timeline.", why: "Weak price discovery." },
    gpRoll: { id: "gpRoll", kind: "data", response: "Granite Peak will roll 50% of its Fund III carry into the new fund.", why: "Some alignment, but half the carry is cash at closing." },
    addons: { id: "addons", kind: "data", response: "Two add-ons are in discussion; neither has a letter of intent.", why: "The 1.75x plan relies on unsigned acquisitions." },
    statusquo: { id: "statusquo", kind: "unavailable", response: "The GP says a status quo option 'isn't practical' and won't price one.", why: "LPs are forced to choose between selling and new terms." },
    debt: { id: "debt", kind: "data", response: "The continuation fund will refinance Summit at 4.5x EBITDA to fund add-ons.", why: "More leverage raises both the upside and the risk of rolling." },
    fees: { id: "fees", kind: "data", response: "Granite Peak receives a 1% transaction fee from the continuation fund.", why: "Another conflict to disclose to the advisory committee." },
    lpac: { id: "lpac", kind: "data", response: "Independent counsel recommends a market check or a fairness opinion paid for by the committee.", why: "Supports pushing on price discovery." },
  },
  topDiligence: ["process", "addons", "lpac"],
  discrepancy: { title: "A 1.75x projection from a GP on both sides of the trade", resolution: "The GP sells Summit from Fund III (earning $18.6M of carry), manages the buyer (earning new fees and carry), and projects 1.75x on a 12.5x exit when comparables sold at 10–11x. On a 1.40x view, cash at 90% beats rolling; at 80% rolling wins. The decision depends on price versus your own value, not on the GP's projection or Fund III's track record.", exhibit: "fairness" },
  adjustments: { gpPlan: "Not supported: comparable sales at 10–11x and about 8% growth support about 1.40x." },
  negotiate: negotiator([
    { when: (t) => (t.pricePct ?? 0.9) > 0.92, outcome: "counter", message: "Ostrander won't go above 92% without a full market check, which would take three months.", counter: (t) => ({ ...t, pricePct: 0.92 }), why: "Lead buyer's cap is 92%." },
    { when: (t) => (t.carry ?? 0.15) < 0.1, outcome: "counter", message: "We can offer rolling LPs 10% carry, not less.", counter: (t) => ({ ...t, carry: 0.1 }), why: "GP's floor on carry is 10%." },
    { when: (t) => (t.feePct ?? 0.01) < 0.0075, outcome: "counter", message: "The fee can come down to 0.75%.", counter: (t) => ({ ...t, feePct: 0.0075 }), why: "GP's floor on fees is 0.75%." },
  ], "Granite Peak accepts the advisory committee's terms.", "Price ≤ 92%, carry ≥ 10%, fee ≥ 0.75%."),
  event: SUMMIT_CV_EVENT,
  challenges: [
    metricChallenge({ id: "adv", persona: "cio", when: () => true, metric: "rollAdvantage", which: "stress", unit: "usd_m", tol: { abs: 0.05 }, prompt: () => "After the re-price, on your frozen terms, how much more (or less) is rolling worth than selling?", guide: (c) => `$${n(c.metric("rollAdvantage", "stress"))}M: positive favours rolling.` }),
    textChallenge({ id: "gp", persona: "risk", when: (c) => (c.adjustments.gpPlan ?? "accept") === "accept", prompt: "You used the GP's 1.75x. Who wrote that projection, and what do they earn if you roll?", guide: "Granite Peak: it earns new carry and fees in the continuation fund, and Fund III carry at the transfer price." }),
    textChallenge({ id: "tvpi", persona: "lp", when: () => true, prompt: "Fund III has returned 2.1x. Why isn't that a reason to roll?", guide: "It's past performance on capital already returned. The election compares today's cash with the future value of Summit alone." }),
  ],
  fallbackChallenges: [
    { id: "flip", persona: "cio", prompt: "At your 1.40x view and the proposed terms, below what price does rolling beat selling?", answer: { value: 0.8212, unit: "pct", tolerance: { abs: 0.01 } }, guide: "Rolling is worth $17.74M; selling pays 8% × price × $270M. Break-even: 17.74 ÷ 21.6 ≈ 82%." },
    { id: "conflict", persona: "risk", prompt: "Name two of the GP's conflicts in this transaction.", guide: "It sets the transfer price while managing the buyer; it earns Fund III carry at that price plus new fees, carry and a transaction fee from the continuation fund." },
  ],
  interview: [
    { q: "What is a continuation vehicle?", a: "A new fund, managed by the same GP, that buys one or more companies from an older fund so the GP can hold them longer. Existing LPs can sell or roll." },
    { q: "Why are GP-led deals conflicted?", a: "The GP is on both sides: it influences the price, earns carry on the sale, and earns new fees and carry from the buyer." },
    { q: "How should an LP decide between selling and rolling?", a: "Compare cash today with the present value of the rolled stake under your own assumptions, net of the new fees and carry." },
    { q: "What is price discovery and why does it matter here?", a: "Testing the price with several buyers. With one bidder and a GP-paid fairness opinion, there's little evidence the price is fair." },
    { q: "Why is fund TVPI irrelevant to the election?", a: "It reflects capital already invested and returned. The decision only concerns the remaining asset's future cash flows versus today's offer." },
  ],
  defensible: [
    { decision: "Sell at 90%", when: "On your 1.40x view, cash beats the present value of rolling, even with better roll terms." },
    { decision: "Demand a market check and roll after the re-price", when: "At 80% rolling is worth more than selling on your own numbers." },
    { decision: "Roll at 90% on the proposed terms", when: "Only defensible if you believe the GP's 1.75x; the market evidence doesn't support it." },
  ],
  drills: { sellCash: "discount_nav", gpCarry: "waterfall", implied: "irr", predict: "irr", eventAdv: "discount_nav" },
  fixtures: [
    { label: "Sale proceeds at 90%", value: 19.44, unit: "usd_m", check: { scenario: "base", metric: "lpSell", tol: 1e-9 } },
    { label: "Roll PV at 1.40x", value: 17.738368, unit: "usd_m", check: { scenario: "base", metric: "lpRoll", set: { exitHaircut: 0.8 }, tol: 1e-5 } },
    { label: "Roll advantage at 1.40x", value: -1.701632, unit: "usd_m", check: { scenario: "base", metric: "rollAdvantage", set: { exitHaircut: 0.8 }, tol: 1e-5 } },
    { label: "Roll advantage on the GP's 1.75x", value: 2.382207, unit: "usd_m", check: { scenario: "base", metric: "rollAdvantage", tol: 1e-5 } },
    { label: "Roll advantage with 10% carry and 0.75% fee", value: -1.263072, unit: "usd_m", check: { scenario: "base", metric: "rollAdvantage", set: { exitHaircut: 0.8, carry: 0.1, feePct: 0.0075 }, tol: 1e-5 } },
    { label: "Downside roll PV", value: 12.148061, unit: "usd_m", check: { scenario: "downside", metric: "lpRoll", tol: 1e-5 } },
    { label: "Roll advantage after re-price", value: 0.458368, unit: "usd_m", check: { scenario: "event", metric: "rollAdvantage", set: { exitHaircut: 0.8 }, tol: 1e-5 } },
    { label: "Buyer IRR on the GP's projection at 90%", value: 0.152419, unit: "pct", check: { scenario: "base", metric: "buyerIrr", tol: 1e-5 } },
    { label: "Fund III TVPI", value: (520 + 270) / 380, unit: "x", check: { scenario: "base", metric: "fundTvpi", tol: 1e-9 } },
    { label: "GP carry crystallized at $243M", value: 18.6, unit: "usd_m" },
  ],
};
