import type { CaseKey } from "../types";
import { mx, pct } from "../format";
import { atlasPackaging } from "../cases/atlas-packaging";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const ATLAS_EVENT: CaseKey["event"] = {
  id: "tsa-quote",
  date: "2026-05-26",
  title: "Transition services quote",
  body:
    "From Halvorsen corporate development, 26 May 2026:\n\nAttached is pricing for the 12-month transition services agreement. IT and ERP hosting will be charged at cost plus 15%, and Halvorsen will not extend beyond 12 months. Rowe Consulting has updated its estimate: with a rushed ERP migration and a stand-alone insurance programme placed in a hard market, Atlas will cost $7.5M a year to run alone, not $6.0M.\n\nFinal bids are due 9 June.",
  changes: { standalone: 5.5 },
  changeNotes: ["Stand-alone costs above the $2.0M allocation rise from $4.0M to $5.5M a year."],
  question: "Running Atlas alone costs $1.5M a year more than you planned. What is it worth now?",
  paths: [
    { id: "lower", label: "Re-bid at about $280M", consequence: "About 15.4% with sustaining capex and the higher stand-alone cost: right at Halvorsen's floor." },
    { id: "hold", label: "Hold at the guidance", consequence: "About 7.6%: the carve-out financials never carried the cost of running alone." },
    { id: "pass", label: "Pass", consequence: "Disciplined if Halvorsen won't accept about $280M." },
  ],
};

export const atlasPackagingKey: CaseKey = {
  caseId: "atlas-packaging",
  checkpoints: {
    standaloneCost: { kind: "numeric", answer: 4, tolerance: { abs: 0.05 }, mistakes: [{ value: 6, code: "wrong", message: "$6.0M is the full stand-alone run-rate. $2.0M is already deducted in segment EBITDA." }, { value: 2, code: "stale", message: "That's Halvorsen's allocation, not the extra cost of running alone." }], worked: "Stand-alone run-rate $6.0M − $2.0M already allocated = $4.0M a year more than the carve-out shows.", hints: ["Exhibit 3 totals the stand-alone run-rate.", "Segment EBITDA already carries $2.0M of allocation.", "6.0 − 2.0 = 4.0."] },
    evidence: { kind: "evidence", required: ["plant:maint"], alternatives: [["carve:capex", "carve:da"]], accepted: ["plant:maint", "plant:backlog", "plant:risk", "carve:capex", "carve:da"], worked: "Capex has run at $5–6M against $11M of depreciation, and Kemp estimates $10M a year is needed to sustain output, with $14M of deferred projects.", hints: ["Compare capex with depreciation in Exhibit 2.", "Exhibit 4 is the engineering view.", "Pin the maintenance capex estimate, or capex and depreciation together."] },
    cashEbitda: { kind: "numeric", answer: 26, tolerance: { abs: 0.05 }, mistakes: [{ value: 35, code: "stale", message: "That uses Halvorsen's $5M capex and no stand-alone costs." }, { value: 30, code: "wrong", message: "Deduct the $4.0M of stand-alone costs too." }, { value: 31, code: "wrong", message: "Use sustaining capex of $10M, not Halvorsen's $5M." }], worked: "$40.0M − $4.0M stand-alone − $10.0M sustaining capex = $26.0M, against $35.0M on the carve-out view.", hints: ["Start from segment EBITDA.", "Subtract the extra stand-alone cost and sustaining capex.", "40 − 4 − 10 = 26."] },
    valueCost: { kind: "numeric", answer: 34, tolerance: { abs: 0.1 }, mistakes: [{ value: 32, code: "wrong", message: "Use the 8.5x exit multiple, not the 8.0x guidance." }, { value: 51, code: "wrong", message: "Value the $4.0M extra cost, not the $6.0M run-rate." }], worked: "$4.0M × 8.5 = $34M of enterprise value: about a tenth of the guidance.", hints: ["A permanent cost is valued like EBITDA.", "Multiply by the exit multiple.", "4 × 8.5 = 34."] },
    predict: { kind: "prediction", answer: -0.069468, tolerance: { abs: 0.03 }, worked: "With flat EBITDA, $4M of stand-alone costs, $10M capex and a 7.5x exit, exit equity is well below the $126M invested: about −7% a year.", hints: ["Year 5 EBITDA is $36M after stand-alone costs.", "7.5x, less exit costs and about $160M of net debt.", "Negative."] },
    terms: { kind: "terms", worked: "Bid about $280–290M with $200M of debt (5.0x segment EBITDA). On $36M stand-alone EBITDA and $10M capex that earns about 15–15.5%, and about 15.4% at $280M after the TSA quote. Halvorsen's floor is $280M.", grade: mandateGrader(atlasPackaging.tests, { passDecisions: ["pass"], bonus: (ctx) => ((ctx.inputs.standalone ?? 0) >= 4 - 1e-9 && (ctx.inputs.capex ?? 5) >= 10 - 1e-9 ? { points: 0.05, note: "You priced off stand-alone costs and sustaining capex." } : null) }), hints: ["Enter stand-alone costs and reject the capex adjustment first.", "Use the solver for the highest bid that earns 15%.", "About $280–290M."] },
    eventIrr: { kind: "numeric", answer: 0.076023, tolerance: { abs: 0.0025 }, mistakes: [{ value: 0.094929, code: "stale", message: "That's before the TSA quote: use the 'After event' scenario." }], worked: "With $5.5M of extra stand-alone cost and $10M capex, the guidance earns about 7.6%.", hints: ["Open the 'After event' scenario.", "Keep the price at $320M and capex at $10M.", "About 7.6%."] },
    revised: { kind: "choice", correct: ["lower", "pass"], feedback: { hold: "The TSA ends in 12 months, but the stand-alone costs it covers are permanent.", lever: "Leverage is already 5.0x, the mandate's limit, and more debt doesn't change what the business earns." }, worked: "$1.5M a year more cost is about $13M of value at 8.5x. Re-bid near $280M (≈15.4%) or pass.", hints: ["Is the extra cost temporary or permanent?", "Run the solver on the 'After event' scenario.", "Lower or pass."] },
    defend: { kind: "text", sample: "Bid $282M with $200M of debt. Segment EBITDA of $40M is really $34.5M stand-alone: Halvorsen allocates $2.0M of corporate costs, but running alone costs $7.5M. Capex has run at half of depreciation; we underwrite $10M a year, not $5M. Each $1M of permanent cost is $8.5M of value. At $282M we earn about 15% at an 8.5x exit with 5% growth. I walk away above $285M, or if Kemp's deferred projects exceed $20M.", worked: "Self-assessed against the rubric.", hints: ["Start with stand-alone EBITDA.", "Explain the capex gap.", "Give the IRR at your bid and a walk-away price."] },
  },
  diligence: {
    tsa: { id: "tsa", kind: "risk", response: "Halvorsen says pricing is 'at cost' but hasn't sent a schedule. It will not commit to an extension.", why: "TSA cost and duration are open." },
    customers: { id: "customers", kind: "data", response: "Two of the top ten customers also buy labels from another Halvorsen division under a combined contract that expires in 2027.", why: "Some revenue is tied to the parent." },
    pension: { id: "pension", kind: "data", response: "Hourly staff stay in Halvorsen's pension plan until closing; no liability transfers.", why: "No pension deficit to fund." },
    downtime: { id: "downtime", kind: "risk", response: "Two corrugators are past their rebuild interval; boiler inspections flagged corrosion.", why: "Confirms the deferred maintenance in Exhibit 4." },
    pricing: { id: "pricing", kind: "data", response: "About 70% of volume is on contracts that pass through containerboard costs with a one-quarter lag.", why: "Margins are mostly protected from input prices." },
    audit: { id: "audit", kind: "unavailable", response: "Halvorsen will not commission a carve-out audit before signing.", why: "The carve-out figures stay unaudited." },
    mgmt: { id: "mgmt", kind: "data", response: "The division president and plant managers will stay; the finance lead returns to Halvorsen.", why: "You must hire a CFO, part of the stand-alone cost." },
  },
  topDiligence: ["tsa", "downtime", "mgmt"],
  discrepancy: { title: "$40.0M segment EBITDA and $5.0M capex: a division that never paid its own way", resolution: "The carve-out deducts $2.0M of allocated costs, but running alone costs $6.0M (then $7.5M after the TSA quote). Capex has run at half of depreciation; sustaining capex is $10M. EBITDA less capex is $26M, not $35M, and the guidance earns about 9.5%.", exhibit: "standalone" },
  adjustments: { parentCapex: "Not documented: Halvorsen under-invested; engineering estimates $10M a year." },
  negotiate: negotiator([
    { when: (t) => (t.price ?? 320) < 280, outcome: "reject", message: "Halvorsen's board will not sell below $280M.", counter: (t) => ({ ...t, price: 280 }), why: "Seller's floor is $280M." },
    { when: (t, h) => (t.price ?? 320) < 300 && h.length === 0, outcome: "counter", message: "Strategic bidders are near $300M. Can you get there?", counter: (t) => ({ ...t, price: 300 }), why: "The auction creates tension." },
  ], "Halvorsen accepts your bid into the final round.", "At or above Halvorsen's $280M floor."),
  event: ATLAS_EVENT,
  challenges: [
    metricChallenge({ id: "irr-event", persona: "partner", when: () => true, metric: "sponsorIrr", which: "stress", unit: "pct", tol: { abs: 0.0025 }, prompt: () => "After the TSA quote, what IRR does your frozen bid earn?", guide: (c) => `${pct(c.metric("sponsorIrr", "stress"))} on your terms against a 15% hurdle.` }),
    metricChallenge({ id: "entry", persona: "lp", when: () => true, metric: "entryMultiple", which: "base", unit: "x", tol: { abs: 0.02 }, prompt: () => "What multiple of segment EBITDA did you pay?", guide: (c) => `${mx(c.metric("entryMultiple"))} of segment EBITDA, before stand-alone costs.` }),
    textChallenge({ id: "capex", persona: "ops", when: (c) => (c.adjustments.parentCapex ?? "accept") === "accept", prompt: "You modelled $5M of capex. What happens to the corrugators?", guide: "They fail. Sustaining capex is $10M a year, plus $14M of deferred projects." }),
    textChallenge({ id: "standalone", persona: "ops", when: (c) => (c.inputs.standalone ?? 0) < 4 - 1e-9, prompt: "Who pays for IT, HR and insurance after the TSA ends?", guide: "Atlas does: about $4M a year more than the $2M Halvorsen allocates." }),
  ],
  fallbackChallenges: [
    { id: "value", persona: "partner", prompt: "At 8.5x, what is $1.5M a year of extra stand-alone cost worth?", answer: { value: 12.75, unit: "usd_m", tolerance: { abs: 0.1 } }, guide: "$1.5M × 8.5 = $12.75M of enterprise value." },
    { id: "conv", persona: "lp", prompt: "Why does capex matter more in a carve-out than in a founder-owned business?", guide: "A parent can starve a division it plans to sell; the buyer inherits the backlog." },
  ],
  interview: [
    { q: "What is a carve-out, and what makes it hard?", a: "Buying a division from a larger company. Its financials depend on shared services and allocations, so you must rebuild what it costs to run alone." },
    { q: "What are stand-alone costs?", a: "The costs of functions the parent provided (IT, HR, finance, insurance) that the business must now pay for itself, net of any allocation already charged." },
    { q: "What is a TSA?", a: "A transition services agreement: the seller keeps providing services for a period after closing while the buyer builds its own." },
    { q: "How do you spot under-investment?", a: "Capex persistently below depreciation, rising downtime, and a backlog of deferred projects." },
    { q: "Why value a recurring cost at the exit multiple?", a: "Because a buyer at exit capitalizes EBITDA at that multiple. A permanent $1M of cost removes the multiple times $1M of value." },
  ],
  defensible: [
    { decision: "Bid about $280–290M", when: "On stand-alone EBITDA and $10M capex; still about 15% at $280M after the TSA quote." },
    { decision: "Pass", when: "If Halvorsen holds above about $285M." },
    { decision: "Bid at guidance", when: "Not defensible: about 9.5% once stand-alone costs and real capex are included." },
  ],
  drills: { cashEbitda: "fcf", valueCost: "multiple", eventIrr: "irr", predict: "irr" },
  fixtures: [
    { label: "IRR at guidance (stand-alone, $10M capex)", value: 0.094929, unit: "pct", check: { scenario: "base", metric: "sponsorIrr", set: { standalone: 4, capex: 10 }, tol: 1e-5 } },
    { label: "IRR at guidance (Halvorsen view)", value: 0.161317, unit: "pct", check: { scenario: "base", metric: "sponsorIrr", tol: 1e-5 } },
    { label: "Opening leverage", value: 5, unit: "x", check: { scenario: "base", metric: "openingLeverage", tol: 1e-9 } },
    { label: "Downside IRR at guidance", value: -0.069468, unit: "pct", check: { scenario: "downside", metric: "sponsorIrr", set: { standalone: 4, capex: 10 }, tol: 1e-5 } },
    { label: "Event IRR at guidance", value: 0.076023, unit: "pct", check: { scenario: "event", metric: "sponsorIrr", set: { capex: 10 }, tol: 1e-5 } },
    { label: "Event IRR at $280M", value: 0.154367, unit: "pct", check: { scenario: "event", metric: "sponsorIrr", set: { capex: 10, price: 280 }, tol: 1e-5 } },
    { label: "Value of $4M stand-alone cost at 8.5x", value: 34, unit: "usd_m" },
  ],
};
