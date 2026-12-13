import type { CaseKey } from "../types";
import { mx, pct } from "../format";
import { meadowDental } from "../cases/meadow-dental";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const MEADOW_EVENT: CaseKey["event"] = {
  id: "addon-lost",
  date: "2026-04-28",
  title: "Add-on group sells to a rival",
  body:
    "From your deal team, 28 April 2026:\n\nThe twelve-practice group we planned to buy signed with Brightline Dental at 8.0x EBITDA. Our advisers think a comparable group could be bought in Year 3, but prices are rising: expect about 8.0x.\n\nThe banker wants final bids in two weeks.",
  changes: { addonYear: 3, addonMultiple: 8 },
  changeNotes: ["The $8M add-on moves to Year 3 and costs 8.0x instead of 7.0x."],
  question: "The acquisition that carried your returns is two years later and more expensive. What is the platform worth?",
  paths: [
    { id: "lower", label: "Re-bid at about $225M", consequence: "About 15.6% on the delayed, pricier add-on: right at the founder's floor." },
    { id: "hold", label: "Hold at the guidance", consequence: "About 8.1%: the returns depended on buying cheaply and early." },
    { id: "pass", label: "Pass", consequence: "Disciplined if the founder won't accept a price near $225M." },
  ],
};

export const meadowDentalKey: CaseKey = {
  caseId: "meadow-dental",
  checkpoints: {
    ebitda: { kind: "choice", correct: ["225"], feedback: { "24": "The $1.5M of synergies depends on contracts and systems scheduled for 2027.", "20": "The practices bought mid-2025 are already owned: their full-year EBITDA is documented.", "215": "That keeps the undocumented synergies and drops the documented full-year effect." }, worked: "Underwrite $22.5M: reported $20.0M plus $2.5M full-year effect of practices already owned (P&Ls reviewed). Exclude $1.5M of synergies that aren't signed.", hints: ["Which add-backs are supported by owned practices' P&Ls?", "Read the synergy footnote.", "20.0 + 2.5 = 22.5."] },
    evidence: { kind: "evidence", required: ["practices:same"], alternatives: [["practices:acq"]], accepted: ["practices:same", "practices:acq", "practices:count", "practices:ebitda"], worked: "Same-practice EBITDA grew about 4% a year, while acquisitions added $3.4M of the $4.0M increase in 2025.", hints: ["The evidence is in Exhibit 3.", "Compare same-practice growth with total growth.", "Pin same-practice growth or acquired EBITDA."] },
    organic: { kind: "numeric", answer: 3.4, tolerance: { abs: 0.05 }, mistakes: [{ value: 0.6, code: "wrong", message: "That's the organic part. The question asks for the acquired part." }, { value: 4, code: "wrong", message: "That's the whole increase." }], worked: "Of the $4.0M increase, $3.4M came from practices acquired in 2025. Only $0.6M (about 3.8%) was organic.", hints: ["Exhibit 3 shows EBITDA from practices acquired in the year.", "Compare it with the total increase.", "$3.4M of $4.0M."] },
    entry: { kind: "numeric", answer: 276 / 22.5, tolerance: { abs: 0.01 }, mistakes: [{ value: 11.5, code: "stale", message: "That's the banker's multiple on $24.0M." }, { value: 13.8, code: "wrong", message: "Use documented EBITDA of $22.5M, not reported $20.0M." }], worked: "$276M ÷ $22.5M = 12.27x, not 11.5x.", hints: ["Entry multiple = price ÷ EBITDA.", "Use the EBITDA you can document.", "276 ÷ 22.5 = 12.27x."] },
    arb: { kind: "choice", correct: ["arb"], feedback: { free: "Larger groups do trade higher, but only while buyers pay up and practices stay cheap: both are changing.", debt: "Debt magnifies the gain; the gain itself comes from the multiple gap.", none: "There is a gain if the gap holds: about $36M on $8M of EBITDA." }, worked: "The add-on creates (11.5 − 7.0) × $8M ≈ $36M of value on paper. It depends on exit buyers paying 11.5x and on practice prices staying near 7x, which Exhibit 3 shows are rising.", hints: ["Compare the price paid with the value at exit.", "What could close the gap?", "Multiple arbitrage, with exit and purchase-price risk."] },
    predict: { kind: "prediction", answer: -0.011875, tolerance: { abs: 0.03 }, worked: "Without the add-on, at 2.5% organic growth and a 10.0x exit, exit equity is about $166M on $147M invested (plus a small share of management options): about −1% a year.", hints: ["Year 5 EBITDA is about $24.8M.", "10x, less exit costs and about $80M of net debt, leaves about $166M of equity.", "Roughly break-even or slightly negative."] },
    terms: { kind: "terms", worked: "Bid about $225–235M on $22.5M documented EBITDA (10.0–10.4x) with $120M of debt. That earns 15–17% with the planned add-on and about 15.6% at $225M even if the add-on slips to Year 3 at 8.0x. The founder's floor is $225M.", grade: mandateGrader(meadowDental.tests, { passDecisions: ["pass"], bonus: (ctx) => ((ctx.inputs.ebitda1 ?? 24) <= 22.5 + 1e-9 ? { points: 0.05, note: "You priced off documented EBITDA." } : null) }), hints: ["Use the solver for the highest bid that earns 15%.", "Test it with the add-on delayed.", "About $225–235M."] },
    eventIrr: { kind: "numeric", answer: 0.080917, tolerance: { abs: 0.0025 }, mistakes: [{ value: 0.09755, code: "stale", message: "That's before the notice: use the 'After event' scenario." }], worked: "With the add-on in Year 3 at 8.0x, the guidance price earns about 8.1%.", hints: ["Open the 'After event' scenario.", "Keep the price at $276M.", "About 8%."] },
    revised: { kind: "choice", correct: ["lower", "pass"], feedback: { same: "Your returns depended on buying $8M of EBITDA early and cheap. Holding the bid ignores that.", exit: "Raising the exit multiple to rescue a bid is the mistake the mandate warns about." }, worked: "Re-bid near $225M (≈15.6%) or pass if the founder won't go there.", hints: ["Run the solver on the 'After event' scenario.", "Compare with the founder's floor.", "Lower or pass."] },
    defend: { kind: "text", sample: "Bid $228M: 10.1x the $22.5M we can document (reported $20.0M plus $2.5M from practices already owned; the $1.5M of synergies isn't signed). The banker's 29% growth is mostly bought: same-practice growth is about 4%. Our plan adds $8M of EBITDA at 7.0x, but with the add-on lost and likely in Year 3 at 8.0x we still earn about 15% at an 11.5x exit, with no multiple expansion on the platform's own entry multiple. I walk away above $230M or if practice prices pass 9x.", worked: "Self-assessed against the rubric.", hints: ["Start with price and the documented multiple.", "Separate organic from acquired growth.", "Give the IRR with the add-on delayed."] },
  },
  diligence: {
    same: { id: "same", kind: "data", response: "Same-practice EBITDA grew 3.5–4.2% a year. Six practices declined in 2025, mostly where a dentist retired.", why: "Organic growth is about 4%, not 29%." },
    dentists: { id: "dentists", kind: "risk", response: "Eleven of 52 dentists have non-competes that expire within two years; four are practice founders aged over 60.", why: "Dentist retention drives practice EBITDA." },
    pipeline: { id: "pipeline", kind: "risk", response: "The twelve-practice group has an exclusivity agreement with nobody and has received two other offers.", why: "Your add-on isn't secured." },
    prices: { id: "prices", kind: "data", response: "Practices of similar size traded at 7.5–8.5x in the last six months.", why: "Your 7.0x add-on assumption is below the market." },
    synergy: { id: "synergy", kind: "unavailable", response: "Management says the supply contract is 'close' but won't share the draft.", why: "No evidence for the $1.5M." },
    payer: { id: "payer", kind: "data", response: "About 70% insurance, 30% self-pay; the largest insurer is 18% of revenue.", why: "Moderate payer concentration." },
    founder: { id: "founder", kind: "data", response: "The founder will stay two years as clinical director and roll $20M.", why: "Alignment for the transition." },
  },
  topDiligence: ["same", "prices", "pipeline"],
  discrepancy: { title: "'29% growth' and $24.0M pro forma EBITDA: mostly acquisitions and unsigned synergies", resolution: "Same-practice EBITDA grows about 4% a year; acquisitions added $3.4M of 2025's $4.0M increase. Documented EBITDA is $22.5M (the full-year effect of owned practices is real; the $1.5M of synergies isn't). At $276M the entry multiple is 12.3x, and returns depend on buying practices cheaply and exiting at 11.5x.", exhibit: "practices" },
  adjustments: { fullyear: "Documented: practices already owned, P&Ls reviewed.", synergy: "Not documented: contracts and systems scheduled for 2027." },
  negotiate: negotiator([
    { when: (t) => (t.price ?? 276) < 225, outcome: "reject", message: "The founder won't sell below $225M.", counter: (t) => ({ ...t, price: 225 }), why: "Founder's floor is $225M." },
    { when: (t, h) => (t.price ?? 276) < 250 && h.length === 0, outcome: "counter", message: "We have first-round interest above $250M. Can you improve?", counter: (t) => ({ ...t, price: 250 }), why: "Bankers create competitive tension." },
    { when: (t) => (t.rollover ?? 20) > 30, outcome: "counter", message: "The founder will roll at most $30M.", counter: (t) => ({ ...t, rollover: 30 }), why: "Founder's liquidity needs." },
  ], "The founder accepts your bid into the final round.", "Within the founder's limits: price ≥ $225M, rollover ≤ $30M."),
  event: MEADOW_EVENT,
  challenges: [
    metricChallenge({ id: "irr-event", persona: "partner", when: () => true, metric: "sponsorIrr", which: "stress", unit: "pct", tol: { abs: 0.0025 }, prompt: () => "With the add-on in Year 3 at 8.0x, what IRR does your frozen bid earn?", guide: (c) => `${pct(c.metric("sponsorIrr", "stress"))} on your terms against a 15% hurdle.` }),
    metricChallenge({ id: "entry", persona: "lp", when: () => true, metric: "entryMultiple", which: "base", unit: "x", tol: { abs: 0.02 }, prompt: () => "What entry multiple did you pay on the EBITDA in your model?", guide: (c) => `${mx(c.metric("entryMultiple"))}. Compare it with the 11.5x you assume at exit.` }),
    textChallenge({ id: "synergy", persona: "ops", when: (c) => (c.adjustments.synergy ?? "accept") === "accept", prompt: "You paid for $1.5M of synergies. What's signed?", guide: "Nothing: the supply contract and billing system are 2027 projects. Underwrite $22.5M." }),
    textChallenge({ id: "thesis", persona: "lp", when: () => true, prompt: "Take away multiple expansion and the add-on. What's left of the thesis?", guide: "About 4% organic growth and debt paydown: on its own, not a 15% return at more than about 10x. The add-on program has to be real and priced well." }),
  ],
  fallbackChallenges: [
    { id: "arb", persona: "ops", prompt: "How much value does buying $8M of EBITDA at 7.0x create if the platform exits at 11.5x?", answer: { value: 36, unit: "usd_m", tolerance: { abs: 0.5 } }, guide: "(11.5 − 7.0) × $8M = $36M, before the debt and fees used to fund it." },
    { id: "organic", persona: "partner", prompt: "What was Meadow's organic EBITDA growth in 2025?", guide: "About 3.8% same-practice, or $0.6M of the $4.0M increase." },
  ],
  interview: [
    { q: "What is pro forma EBITDA, and which adjustments are acceptable?", a: "EBITDA restated as if events had happened for the full period. A full year of a business you already own is supportable; savings you haven't achieved are not." },
    { q: "How do you separate organic from acquired growth?", a: "Compare same-store (same-practice) growth with total growth, or subtract EBITDA from businesses acquired in the period." },
    { q: "What is multiple arbitrage?", a: "Buying small businesses at low multiples and owning them inside a platform valued at a higher multiple. It works only while the gap lasts." },
    { q: "Why remove multiple expansion when testing a bid?", a: "Because the exit multiple is the least controllable assumption. A deal that only works if the multiple rises is a bet on the market, not on the business." },
    { q: "What does a value-creation bridge show?", a: "How the change in equity value splits into EBITDA growth, multiple change and debt paydown, so you can see what actually drives the return." },
  ],
  defensible: [
    { decision: "Bid about $225–235M", when: "On $22.5M documented EBITDA; earns 15% even if the add-on slips to Year 3 at 8.0x near $225M." },
    { decision: "Pass", when: "If the founder holds above about $230M after the add-on is lost." },
    { decision: "Bid at guidance", when: "Not defensible: about 9.8% on documented EBITDA before the add-on news." },
  ],
  drills: { entry: "multiple", eventIrr: "irr", predict: "irr" },
  fixtures: [
    { label: "Entry multiple on documented EBITDA", value: 276 / 22.5, unit: "x", check: { scenario: "base", metric: "entryMultiple", set: { ebitda1: 22.5 }, tol: 1e-9 } },
    { label: "Sponsor IRR at guidance (documented)", value: 0.09755, unit: "pct", check: { scenario: "base", metric: "sponsorIrr", set: { ebitda1: 22.5 }, tol: 1e-5 } },
    { label: "Sponsor IRR at guidance (banker)", value: 0.115238, unit: "pct", check: { scenario: "base", metric: "sponsorIrr", tol: 1e-5 } },
    { label: "Downside IRR at guidance", value: -0.011875, unit: "pct", check: { scenario: "downside", metric: "sponsorIrr", set: { ebitda1: 22.5 }, tol: 1e-5 } },
    { label: "Event IRR at guidance", value: 0.080917, unit: "pct", check: { scenario: "event", metric: "sponsorIrr", set: { ebitda1: 22.5 }, tol: 1e-5 } },
    { label: "Event IRR at $225M", value: 0.155564, unit: "pct", check: { scenario: "event", metric: "sponsorIrr", set: { ebitda1: 22.5, price: 225 }, tol: 1e-5 } },
    { label: "Add-on arbitrage value", value: 36, unit: "usd_m" },
  ],
};
