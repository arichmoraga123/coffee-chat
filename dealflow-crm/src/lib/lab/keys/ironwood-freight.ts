import type { CaseKey } from "../types";
import { fmt } from "../format";
import { ironwoodFreight } from "../cases/ironwood-freight";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const IRONWOOD_EVENT: CaseKey["event"] = {
  id: "dip",
  date: "2026-09-10",
  title: "A $40M priming new-money facility",
  body:
    "10 September 2026: Ironwood asks the court to approve a $40M debtor-in-possession facility. It will rank ahead of every existing claim, including the first liens ('priming'), because the company runs out of cash in about three months.\n\nAbout half of the money funds losses during the case; the rest pays for fleet maintenance that adds value. The first-lien group offers to provide the facility and invites every first-lien holder to take part pro rata.",
  changes: { newMoney: 40, priming: 1, newMoneyValue: 0.5, reorgEv: 330 },
  changeNotes: ["$40M of new money ranks first; $20M of it adds to the reorganization value.", "Value is tested at Kestrel's $330M, not the banker's $480M."],
  question: "New money now ranks ahead of you. What do you do?",
  paths: [
    { id: "participate", label: "Take part pro rata", consequence: "You lend at the top of the waterfall, earn the fees, and your first-lien recovery falls only from 90 to 83 cents." },
    { id: "object", label: "Object and refuse", consequence: "Courts usually approve a DIP the company needs. You'd be primed anyway, without the fees." },
    { id: "second", label: "Switch to the second lien", consequence: "The priming pushes the second lien further out of the money: recovery zero at $330M." },
  ],
};

export const ironwoodFreightKey: CaseKey = {
  caseId: "ironwood-freight",
  checkpoints: {
    fulcrumPick: { kind: "choice", correct: ["tl1"], feedback: { abl: "The ABL is paid in full: $40M out of $310M.", notes2: "At $330M nothing reaches the second lien: the first lien takes everything after the ABL. The banker's value makes it look like the fulcrum.", unsec: "Unsecured creditors are far out of the money at $330M." }, worked: "$330M − $20M admin = $310M. ABL $40M paid in full, leaving $270M for the $300M first lien: 90 cents. The first lien is the first class not paid in full, so it's the fulcrum and takes the new equity.", hints: ["Pay classes in order until the value runs out.", "The fulcrum is the first class not paid in full.", "The first lien gets $270M of $300M."] },
    evidence: { kind: "evidence", required: ["valuation:comps"], alternatives: [["valuation:ebitda"], ["valuation:fn0"]], accepted: ["valuation:comps", "valuation:ebitda", "valuation:fn0", "valuation:mult"], worked: "Trucking peers trade at 5.5–6.5x, against the banker's 8x; and the banker's $60M EBITDA includes $5M of savings not yet achieved.", hints: ["Compare the banker's multiple with peers.", "What's in the 'adjusted' EBITDA?", "Pin the peer multiples or the EBITDA row."] },
    recovery: { kind: "numeric", answer: 0.9, tolerance: { abs: 0.005 }, mistakes: [{ value: 0.966667, code: "wrong", message: "Pay administrative claims first: $20M comes off the top." }, { value: 1, code: "stale", message: "On the banker's $480M the first lien is paid in full. Use $330M." }, { value: 0.5, code: "wrong", message: "That's the liquidation recovery ($210M)." }], worked: "($330M − $20M − $40M) ÷ $300M = $270M ÷ $300M = 90 cents.", hints: ["Start with value after admin claims.", "Pay the ABL in full.", "270 ÷ 300."] },
    dipNeed: { kind: "numeric", answer: 40, tolerance: { abs: 0.5 }, mistakes: [{ value: 32, code: "wrong", message: "Add the $8M minimum operating cash: the company can't run to zero." }, { value: 54, code: "wrong", message: "Subtract the $22M of cash already on hand." }], worked: "Burn 9 × $6M = $54M. Cash on hand $22M. Need = 54 − 22 + 8 minimum cash = $40M.", hints: ["Total burn to the plan = months × monthly burn.", "Subtract cash on hand, add the minimum balance.", "54 − 22 + 8."] },
    predict: { kind: "prediction", answer: 0.972222, tolerance: { abs: 0.15 }, worked: "At $270M: $250M after admin, $210M after the ABL, so the first lien recovers 70 cents. Bought at 72, that's 0.97x: roughly your money back, because 72 was already a price for a 90-cent recovery with little margin.", hints: ["Recompute the first lien's share at $270M.", "Divide by the 72-cent price.", "Just under 1.0x."] },
    terms: { kind: "terms", worked: "Buy the first-lien term loan at no more than about 72 cents: after the priming facility it recovers 83.3 cents (IRR 15.7%) and still returns about 0.51x in a liquidation. The second-lien notes at 18 return nothing at $330M once the facility primes them; they only work on the banker's value.", grade: mandateGrader(ironwoodFreight.tests, { passDecisions: ["none"], bonus: (ctx) => (Math.round(ctx.inputs.targetClass ?? 1) === 0 ? { points: 0.05, note: "You bought the fulcrum on your own valuation." } : null) }), hints: ["Use $330M, then add the priming facility.", "Which class is the fulcrum after the new money?", "The first lien at about 72 or below."] },
    eventRecovery: { kind: "numeric", answer: 0.833333, tolerance: { abs: 0.005 }, mistakes: [{ value: 0.9, code: "stale", message: "That's before the facility. It ranks ahead of you now." }, { value: 0.766667, code: "wrong", message: "Half the new money adds to value: $330M + $20M." }, { value: 0.366667, code: "wrong", message: "That's the liquidation recovery after priming." }], worked: "Value = $330M + 50% × $40M − $20M admin = $330M. New money $40M first, then the ABL $40M, leaving $250M for the first lien: 83.3 cents.", hints: ["Add the half of new money that adds value.", "Pay the new money before the ABL.", "250 ÷ 300."] },
    revised: { kind: "choice", correct: ["participate"], feedback: { object: "Courts usually approve financing a company needs to survive. Objecting rarely stops it; you'd be primed without the fees.", sell: "The first lien still recovers 83 cents. Selling at a panic price hands that to someone else.", second: "Priming hurts the second lien most: it gets nothing at $330M." }, worked: "Take part pro rata. The facility ranks first, pays fees and interest, and often rolls into exit financing. Your first-lien recovery falls from 90 to 83 cents, but you earn the fees and keep influence over the plan.", hints: ["Where does the new money rank?", "Who usually provides a priming DIP?", "Take your share."] },
    defend: { kind: "text", sample: "Buy $30M face of the first-lien term loan at 70 cents. The banker's $480M uses 8x on EBITDA that includes $5M of unachieved savings; peers trade at 5.5–6.5x, so I use 6x reported $55M: $330M. At that value the first lien is the fulcrum at 90 cents and the second lien gets nothing. After the $40M priming facility the first lien recovers 83 cents: a 19% IRR on a one-year plan, and about 0.52x if Ironwood is liquidated. We take our pro rata share of the new money and own about 10% of the reorganized company.", worked: "Self-assessed against the rubric.", hints: ["Lead with security, size and price.", "Explain your valuation and the fulcrum.", "Give the post-DIP IRR and the liquidation downside."] },
  },
  diligence: {
    dip: { id: "dip", kind: "risk", response: "Company counsel: 'We expect to seek about $40M of DIP financing. The first-lien group has indicated it would provide it on a priming basis.'", why: "A priming facility is coming: underwrite it now." },
    savings: { id: "savings", kind: "data", response: "The $5M is from closing two terminals in 2027, not yet started and requiring union consent.", why: "Not achieved and uncertain: value the company on reported EBITDA." },
    liens: { id: "liens", kind: "data", response: "The creditors' committee's review found both liens properly perfected.", why: "No lien challenge risk to the secured classes." },
    holders: { id: "holders", kind: "data", response: "Three funds hold 55% of the first-lien term loan and are organized as an ad hoc group.", why: "The first-lien group will control the plan. Owning the fulcrum alongside them matters." },
    fleet: { id: "fleet", kind: "data", response: "An auction appraisal values the 2,100 trucks at $140M, down 25% in a year.", why: "Supports the $210M liquidation value." },
    rates: { id: "rates", kind: "unavailable", response: "Spot rates are at a three-year low; no reliable forecast is available.", why: "Use trailing multiples, not a recovery forecast." },
    pension: { id: "pension", kind: "data", response: "No multiemployer pension; drivers are non-union.", why: "No hidden unsecured claim from pension withdrawal." },
  },
  topDiligence: ["dip", "savings", "holders"],
  discrepancy: { title: "The banker's $480M value makes the second lien look like the fulcrum", resolution: "Peers trade at 5.5–6.5x trailing EBITDA, and $5M of the banker's $60M is unachieved savings. At 6x reported EBITDA the value is $330M: the first lien recovers 90 cents and is the fulcrum, and the second lien recovers nothing. Buy the first lien at 72 or below.", exhibit: "valuation" },
  adjustments: { banker: "Not supported: peers trade at 5.5–6.5x trailing EBITDA and the banker's EBITDA includes unachieved savings." },
  negotiate: negotiator([
    { when: (t) => Math.round(t.targetClass ?? 1) === 0 && (t.pricePaid ?? 0.72) < 0.66, outcome: "reject", message: "Nobody's selling the first lien below 66 on this screen.", why: "First-lien sellers' floor is 66 cents." },
    { when: (t) => Math.round(t.targetClass ?? 1) === 1 && (t.pricePaid ?? 0.18) < 0.12, outcome: "reject", message: "Second-lien holders won't sell below 12.", why: "Second-lien sellers' floor is 12 cents." },
    { when: (t) => Math.round(t.targetClass ?? 1) === 0 && (t.pricePaid ?? 0.72) < 0.7, outcome: "counter", message: "I can get you $30M at 70. Below that I'll be filling it in pieces over weeks.", counter: (t) => ({ ...t, pricePaid: 0.7 }), why: "Liquidity is thin below 70." },
    { when: (t) => (t.ourFace ?? 30) < 10, outcome: "counter", message: "Minimum ticket is $10M face.", counter: (t) => ({ ...t, ourFace: 10 }), why: "Minimum trade size." },
  ], "Done. Trade date today, settles in ten days.", "At or above the sellers' floors and at least $10M face."),
  event: IRONWOOD_EVENT,
  challenges: [
    metricChallenge({ id: "irr", persona: "risk", when: (c) => c.decision !== "none", metric: "irr", which: "stress", unit: "pct", tol: { abs: 0.005 }, prompt: () => "After the priming facility, what IRR does your frozen position earn?", guide: (c) => `${fmt(c.metric("irr", "stress"), "pct")} against a 15% hurdle.` }),
    metricChallenge({ id: "liq", persona: "partner", when: (c) => c.decision !== "none", metric: "liqMoic", which: "stress", unit: "x", tol: { abs: 0.02 }, prompt: () => "If Ironwood is liquidated after the new money, what MOIC do you get?", guide: (c) => `${fmt(c.metric("liqMoic", "stress"), "x")} against a 0.50x floor.` }),
    textChallenge({ id: "banker", persona: "partner", when: (c) => (c.adjustments.banker ?? "accept") === "accept", prompt: "You used $480M. Why 8x for a trucking company?", guide: "There isn't a good reason: peers trade at 5.5–6.5x, and $5M of the EBITDA is unachieved savings. 6x reported EBITDA is $330M." }),
    textChallenge({ id: "control", persona: "pm", when: () => true, prompt: "Why does owning the fulcrum matter beyond the recovery number?", guide: "The fulcrum class votes on the plan and receives the new equity, so it decides the reorganized company's board, capital structure and exit." }),
  ],
  fallbackChallenges: [
    { id: "own", persona: "pm", prompt: "With $30M face of the $300M first lien, what share of the reorganized equity do you get?", answer: { value: 0.1, unit: "pct", tolerance: { abs: 0.002 } }, guide: "$30M ÷ $300M = 10% of the class, so 10% of the equity that goes to the fulcrum." },
    { id: "liqDip", persona: "risk", prompt: "Why does the priming facility hurt the first lien more in a liquidation than in a reorganization?", guide: "In a liquidation the new money adds no value but is still repaid first, so it comes straight out of the first lien's recovery." },
  ],
  interview: [
    { q: "What is the fulcrum security?", a: "The most senior class that isn't paid in full at the reorganization value. It usually receives the new equity and controls the plan." },
    { q: "How does absolute priority work?", a: "Each class is paid in full before the next junior class gets anything, after administrative claims." },
    { q: "What is a priming DIP?", a: "Debtor-in-possession financing that the court lets rank ahead of existing liens, usually because the company needs it to survive and existing lenders are 'adequately protected'." },
    { q: "Why compare liquidation and reorganization values?", a: "The plan must give each creditor at least what it would get in a liquidation. Liquidation value is also your floor if the plan fails." },
    { q: "Why might a banker's valuation be high?", a: "The debtor's banker supports the plan, and a high value lets junior classes recover more. Check the multiple against peers and the EBITDA against what's been achieved." },
  ],
  defensible: [
    { decision: "Buy the first-lien term loan at about 70–72 cents", when: "It's the fulcrum at $330M; IRR ≥ 15% after the priming facility and liquidation MOIC ≥ 0.50x." },
    { decision: "Pass", when: "If you can't buy the first lien at or below 72: above that the post-DIP return falls under 15%." },
  ],
  drills: {},
  fixtures: [
    { label: "First-lien recovery at $330M", value: 0.9, unit: "cents", check: { scenario: "base", metric: "recoveryReorg", set: { reorgEv: 330, targetClass: 0 }, tol: 1e-9 } },
    { label: "Second-lien recovery at $330M", value: 0, unit: "cents", check: { scenario: "base", metric: "recoveryReorg", set: { reorgEv: 330 }, tol: 1e-9 } },
    { label: "Second-lien recovery at $480M", value: 0.8, unit: "cents", check: { scenario: "base", metric: "recoveryReorg", set: { reorgEv: 480 }, tol: 1e-9 } },
    { label: "Second-lien MOIC at 18 on $480M", value: 0.8 / 0.18, unit: "x", check: { scenario: "base", metric: "moic", set: { reorgEv: 480 }, tol: 1e-9 } },
    { label: "First-lien IRR at 72 on $330M", value: 0.25, unit: "pct", check: { scenario: "base", metric: "irr", set: { reorgEv: 330, targetClass: 0, pricePaid: 0.72 }, tol: 1e-6 } },
    { label: "First-lien liquidation MOIC at 72", value: 0.5 / 0.72, unit: "x", check: { scenario: "base", metric: "liqMoic", set: { reorgEv: 330, targetClass: 0, pricePaid: 0.72 }, tol: 1e-9 } },
    { label: "Downside first-lien MOIC at 72 ($270M)", value: 0.7 / 0.72, unit: "x", check: { scenario: "downside", metric: "moic", set: { targetClass: 0, pricePaid: 0.72 }, tol: 1e-9 } },
    { label: "First-lien recovery after priming", value: 250 / 300, unit: "cents", check: { scenario: "event", metric: "recoveryReorg", set: { targetClass: 0 }, tol: 1e-9 } },
    { label: "First-lien IRR at 72 after priming", value: 250 / 300 / 0.72 - 1, unit: "pct", check: { scenario: "event", metric: "irr", set: { targetClass: 0, pricePaid: 0.72 }, tol: 1e-6 } },
    { label: "First-lien liquidation MOIC at 72 after priming", value: 110 / 300 / 0.72, unit: "x", check: { scenario: "event", metric: "liqMoic", set: { targetClass: 0, pricePaid: 0.72 }, tol: 1e-9 } },
    { label: "Second-lien recovery after priming", value: 0, unit: "cents", check: { scenario: "event", metric: "recoveryReorg", tol: 1e-9 } },
    { label: "New money needed", value: 40, unit: "usd_m" },
  ],
};
