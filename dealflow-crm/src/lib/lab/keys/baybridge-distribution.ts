import type { CaseKey } from "../types";
import { fmt } from "../format";
import { baybridgeDistribution } from "../cases/baybridge-distribution";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const BAYBRIDGE_EVENT: CaseKey["event"] = {
  id: "coastal-dispute",
  date: "2026-04-15",
  title: "Coastal Grocers disputes $9M of invoices",
  body:
    "15 April 2026: Coastal Grocers writes to Baybridge disputing $9.0M of invoices for short-shipped and temperature-damaged deliveries in March, and says it will withhold payment until a joint audit is complete.\n\nDisputed invoices are ineligible under Harborline's policy. Baybridge's CFO asks whether the revolver can stay as it is until the audit finishes in about 60 days.",
  changes: { excludedInvoice: 9, concentrationCap: 0.25 },
  changeNotes: ["$9.0M of Coastal's receivables are ineligible while disputed.", "The 25% concentration cap applies, per Harborline's policy."],
  question: "The borrowing base just shrank. What do you require?",
  paths: [
    { id: "cure", label: "New certificate, no new draws, cash dominion and an overadvance cure", consequence: "Collections pay the loan down daily until excess availability is restored; the lender's collateral stays matched to the loan." },
    { id: "waive", label: "Wait for the audit", consequence: "The loan is above the collateral for 60 days, and short-shipping is a sign of operating stress." },
    { id: "raise", label: "Raise the advance rate", consequence: "Lends more against less collateral exactly when quality fell." },
  ],
};

export const baybridgeDistributionKey: CaseKey = {
  caseId: "baybridge-distribution",
  checkpoints: {
    crossAge: { kind: "choice", correct: ["0"], feedback: { "2": "Over half of Harbor's balance ($2.5M of $4.5M) is over 90 days, so policy cross-ages the whole balance.", "4.5": "Policy excludes past-due balances, and here the whole balance is cross-aged.", "2.25": "There's no basis for half. Cross-aging excludes all of it." }, worked: "$2.5M of $4.5M (56%) is over 90 days, above the 50% threshold. The whole $4.5M is ineligible: a customer that slow is likely to be slow on its current invoices too.", hints: ["What share of Harbor's balance is over 90 days?", "Read the cross-aging rule.", "All of it is ineligible."] },
    evidence: { kind: "evidence", required: ["bbc:conc"], alternatives: [["policy:conc"], ["aging:coastal"]], accepted: ["bbc:conc", "policy:conc", "aging:coastal", "bbc:eligible", "policy:crossage", "aging:harbor"], worked: "The certificate's concentration adjustment of $0 against the policy's 25% cap: Coastal is $16.5M of $37.0M of eligible receivables, 45%.", hints: ["Compare the certificate with the policy.", "Which customer is too large a share of the eligible pool?", "Pin the concentration line or the policy rule."] },
    eligible: { kind: "numeric", answer: 29.75, tolerance: { abs: 0.05 }, mistakes: [{ value: 37, code: "wrong", message: "That's before the concentration cap. Coastal can count for only 25% of $37.0M = $9.25M." }, { value: 32.25, code: "wrong", message: "Harbor Hotels is cross-aged: exclude its whole balance, not just the >90-day part." }, { value: 41.5, code: "wrong", message: "Exclude the affiliate and the cross-aged Harbor balance as well as everything over 90 days." }], worked: "45.5 − 4.0 over 90 days − 2.0 more of Harbor (cross-aged) − 2.5 affiliate = $37.0M. Coastal: $16.5M against a cap of 25% × 37.0 = $9.25M, so $7.25M is excess. Eligible = 37.0 − 7.25 = $29.75M.", hints: ["Remove past-due, cross-aged and affiliate balances first.", "Then cap Coastal at 25% of what's left.", "37.0 − 7.25."] },
    invAvail: { kind: "numeric", answer: 8, tolerance: { abs: 0.05 }, mistakes: [{ value: 9.6, code: "wrong", message: "50% of NOLV is $9.6M, but policy caps food inventory at $8M." }, { value: 12, code: "wrong", message: "Advance against appraised NOLV ($19.2M), not cost, and apply the $8M cap." }, { value: 11.52, code: "stale", message: "That's the borrower's 60% with no cap." }], worked: "50% × $19.2M NOLV = $9.6M, capped at $8.0M.", hints: ["Start from the appraised liquidation value, not cost.", "Apply the advance rate, then the cap.", "The cap binds."] },
    base: { kind: "numeric", answer: 31.7875, tolerance: { abs: 0.05 }, mistakes: [{ value: 33.2875, code: "wrong", message: "Deduct the $1.5M of reserves." }, { value: 37.795, code: "stale", message: "That's on the borrower's advance rates." }, { value: 37.95, code: "wrong", message: "Apply the concentration cap: eligible receivables are $29.75M, not $37.0M." }], worked: "85% × $29.75M = $25.29M, plus $8.0M inventory, less $1.5M reserves = $31.79M. On a $37M draw that's a $5.2M overadvance on day one.", hints: ["Receivables availability = advance rate × eligible.", "Add inventory availability, subtract reserves.", "25.29 + 8.0 − 1.5."] },
    predict: { kind: "prediction", answer: -2.085, tolerance: { abs: 1 }, worked: "On the borrower's terms with the concentration cap, receivables give $26.78M. At 60% of cost, NOLV is $14.4M and 60% of it is $8.64M. Less $0.5M reserves = $34.92M, against $37M drawn: a $2.1M overadvance.", hints: ["Recompute inventory availability at 60% of cost.", "The borrower's terms have no inventory cap.", "Negative: about −$2M."] },
    terms: { kind: "terms", worked: "Commitment $40M, 85% on receivables, 50% on inventory capped at $8M, $1.5M of reserves, first draw $25–26.5M. After the Coastal dispute the base is $29.9M, so a $26M draw keeps $3.9M of excess availability. The borrower's $37M draw is overadvanced by $1.2M after the dispute even on its own advance rates.", grade: mandateGrader(baybridgeDistribution.tests, { passDecisions: ["none"], bonus: (ctx) => ((ctx.inputs.reserves ?? 0) >= 1 ? { points: 0.05, note: "You reserved for the landlord's rent claim." } : { points: -0.05, note: "No rent reserve: without a landlord waiver, the landlord can claim inventory ahead of you." }) }), hints: ["Use the policy terms, then size the draw.", "Use the solver for the largest draw that keeps $3M after the stress.", "About $25–26.5M at 85% / 50% / $8M cap / $1.5M."] },
    eventOver: { kind: "numeric", answer: 1.23, tolerance: { abs: 0.05 }, mistakes: [{ value: 0, code: "stale", message: "Use the 'After event' scenario: the $9M is now ineligible." }, { value: -1.23, code: "sign", message: "Report the overadvance as a positive amount owed." }, { value: 7.125, code: "wrong", message: "That uses Harborline's standard rates. The question asks for the borrower's terms." }], worked: "Coastal's eligible balance falls from $16.5M to $7.5M; total eligible is $28.0M, capped to $27.5M. At 90%: $24.75M + $11.52M inventory − $0.5M = $35.77M against $37M drawn: a $1.23M overadvance.", hints: ["Take $9M off Coastal's eligible balance.", "Re-apply the concentration cap to the new total.", "About $1.2M."] },
    revised: { kind: "choice", correct: ["cure"], feedback: { waive: "Sixty days above your collateral, in a business that's short-shipping its biggest customer, is how ABL losses start.", raise: "Raising the advance rate lends more against weaker collateral.", accelerate: "Too far, too fast: the business is still collecting. Tighten control and cure first." }, worked: "Require an updated certificate, stop new draws, move to weekly certificates and cash dominion (collections sweep the revolver daily), and require any overadvance to be repaid within days.", hints: ["What do the documents allow when excess availability falls below $3M?", "Who controls the cash?", "Certificate, no draws, cash dominion, cure."] },
    defend: { kind: "text", sample: "We commit $40M at 85% of eligible receivables and 50% of inventory NOLV capped at $8M, with $1.5M of reserves, and fund $26M at closing. The borrower's certificate overstates availability: Harbor Hotels is cross-aged, the affiliate is excluded, and Coastal can count for only 25% of eligible receivables, so eligible receivables are $29.75M and the base is $31.8M. If Coastal's $9M dispute holds, the base falls to $29.9M and we still have $3.9M of excess availability. The rent reserve covers the landlord's claim until we get a waiver. Below $3M excess we move to weekly certificates and cash dominion.", worked: "Self-assessed against the rubric.", hints: ["Lead with the structure and first draw.", "Explain the eligibility adjustments.", "Give the stressed excess availability and the controls."] },
  },
  diligence: {
    field: { id: "field", kind: "risk", response: "The field exam found credits and disputes running at 3.5% of sales, up from 1.5% a year ago, mostly with Coastal.", why: "Rising dilution at the largest customer is the warning for the event." },
    coastal: { id: "coastal", kind: "risk", response: "Coastal pays on 45-day terms but has short-paid three invoices in the last quarter, citing quality.", why: "Coastal is both the biggest exposure and the source of disputes." },
    harbor: { id: "harbor", kind: "data", response: "Harbor Hotels is renegotiating its own bank debt and has slowed all supplier payments.", why: "Confirms that cross-aging is the right treatment." },
    landlord: { id: "landlord", kind: "unavailable", response: "The landlord hasn't answered and the lease doesn't require a waiver.", why: "Without a waiver, reserve for up to three months' rent." },
    perishable: { id: "perishable", kind: "data", response: "Perishables turn in about 9 days; dry goods in 45.", why: "Perishable stock loses value fast in a liquidation: cap the inventory advance." },
    affiliate: { id: "affiliate", kind: "data", response: "Baybridge pays the affiliate $3.2M a year for truck leases, netted against what the affiliate owes.", why: "Affiliate receivables can be offset: exclude them." },
    oldBank: { id: "oldBank", kind: "data", response: "The old bank is exiting middle-market food distribution generally.", why: "A strategic exit, not a credit event, but ask for its last field exam." },
  },
  topDiligence: ["field", "coastal", "landlord"],
  discrepancy: { title: "The borrower's certificate shows $40M of availability; policy supports about $31.8M", resolution: "Baybridge's certificate applies no concentration limit: Coastal is 45% of eligible receivables against a 25% cap. With the cap, Harborline's 85% / 50% / $8M-cap rates and $1.5M of reserves, the base is $31.8M, so a $37M draw would be overadvanced on day one. Fund about $25–26.5M.", exhibit: "bbc" },
  adjustments: { noCap: "Not supported: policy caps any customer at 25% of eligible receivables. Coastal is 45%." },
  negotiate: negotiator([
    { when: (t) => (t.drawn ?? 37) < 25, outcome: "reject", message: "We need at least $25M at closing to repay the old bank. Below that there's no deal.", why: "The borrower must repay its old bank ($24.5M)." },
    { when: (t) => (t.arAdvance ?? 0.9) < 0.8, outcome: "counter", message: "Every ABL lender gives at least 80% on investment-grade grocery receivables.", counter: (t) => ({ ...t, arAdvance: 0.85 }), why: "Market minimum is 80%." },
    { when: (t) => (t.reserves ?? 0.5) > 2.5, outcome: "counter", message: "That's more reserve than the risk. We'll take $1.5M.", counter: (t) => ({ ...t, reserves: 1.5 }), why: "Reserves above the identified risks are pushed back." },
    { when: (t) => (t.commitment ?? 40) < 35, outcome: "counter", message: "We need a $40M line to fund the warehouse later.", counter: (t) => ({ ...t, commitment: 40 }), why: "Borrower wants growth headroom." },
  ], "Agreed. Send the credit agreement.", "Within the borrower's limits: first draw ≥ $25M and an advance rate ≥ 80%."),
  event: BAYBRIDGE_EVENT,
  challenges: [
    metricChallenge({ id: "excess", persona: "risk", when: () => true, metric: "remaining", which: "stress", unit: "usd_m", tol: { abs: 0.05 }, prompt: () => "After the Coastal dispute, how much excess availability does your frozen facility have?", guide: (c) => `$${fmt(c.metric("remaining", "stress"), "usd_m")}M, against the $3M minimum.` }),
    metricChallenge({ id: "base", persona: "partner", when: () => true, metric: "base", which: "stress", unit: "usd_m", tol: { abs: 0.05 }, prompt: () => "What is the net borrowing base after the dispute on your terms?", guide: (c) => `$${fmt(c.metric("base", "stress"), "usd_m")}M.` }),
    textChallenge({ id: "noCap", persona: "risk", when: (c) => (c.adjustments.noCap ?? "accept") === "accept", prompt: "You counted Coastal in full. What share of eligible receivables is it?", guide: "45%: $16.5M of $37.0M. Policy caps any customer at 25%, so $7.25M is excess." }),
    textChallenge({ id: "rent", persona: "pm", when: () => true, prompt: "Why reserve for rent when Baybridge pays it on time?", guide: "Without a landlord waiver, in a liquidation the landlord can block access to the inventory or claim unpaid rent ahead of the lender." }),
  ],
  fallbackChallenges: [
    { id: "concAfter", persona: "risk", prompt: "After the dispute, how much of Coastal's remaining $7.5M is concentration excess?", answer: { value: 0.5, unit: "usd_m", tolerance: { abs: 0.05 } }, guide: "Eligible total is $28.0M; 25% is $7.0M; Coastal's $7.5M exceeds it by $0.5M." },
    { id: "dominion", persona: "pm", prompt: "What is cash dominion?", guide: "Customer collections go into an account the lender controls and sweep the revolver daily, so the loan falls as collateral is collected." },
  ],
  interview: [
    { q: "What is a borrowing base?", a: "The amount an asset-based lender will advance: advance rates times eligible collateral, less reserves, capped at the commitment." },
    { q: "Why are receivables over 90 days ineligible?", a: "The older an invoice, the less likely it is to be collected. Policy draws a line, and cross-aging excludes a customer's whole balance if most of it is past due." },
    { q: "Why do lenders cap concentration?", a: "If one customer is a large share of the receivables, its dispute or failure wipes out a large share of the collateral at once." },
    { q: "Why advance against NOLV, not cost?", a: "In a liquidation the lender gets what the inventory sells for in an orderly sale, after costs, not what the borrower paid." },
    { q: "What is an overadvance and how is it cured?", a: "When the loan exceeds the borrowing base. The borrower repays the excess or posts more collateral, usually within a few days, often under cash dominion." },
  ],
  defensible: [
    { decision: "Lend $40M at 85% / 50% capped at $8M, $1.5M reserves, first draw about $25–26.5M", when: "Excess availability stays at least $3M after the $9M Coastal dispute." },
    { decision: "Pass", when: "If Baybridge needs more than about $27M at closing: the collateral doesn't support it." },
  ],
  drills: {},
  fixtures: [
    { label: "Eligible receivables (policy)", value: 29.75, unit: "usd_m", check: { scenario: "base", metric: "eligibleAr", set: { concentrationCap: 0.25 }, tol: 1e-9 } },
    { label: "Eligible receivables (no cap)", value: 37, unit: "usd_m", check: { scenario: "base", metric: "eligibleAr", set: { concentrationCap: 1 }, tol: 1e-9 } },
    { label: "Concentration excess", value: 7.25, unit: "usd_m", check: { scenario: "base", metric: "concExcess", set: { concentrationCap: 0.25 }, tol: 1e-9 } },
    { label: "Net borrowing base, standard terms", value: 31.7875, unit: "usd_m", check: { scenario: "base", metric: "base", set: { concentrationCap: 0.25, arAdvance: 0.85, invAdvance: 0.5, invCap: 8, reserves: 1.5 }, tol: 1e-9 } },
    { label: "Remaining at borrower terms, $37M draw", value: 0.795, unit: "usd_m", check: { scenario: "base", metric: "remaining", set: { concentrationCap: 0.25 }, tol: 1e-9 } },
    { label: "Remaining on the borrower's certificate", value: 3, unit: "usd_m", check: { scenario: "base", metric: "remaining", set: { concentrationCap: 1 }, tol: 1e-9 } },
    { label: "Downside remaining at borrower terms", value: -2.085, unit: "usd_m", check: { scenario: "downside", metric: "remaining", set: { concentrationCap: 0.25 }, tol: 1e-9 } },
    { label: "Overadvance after the dispute, borrower terms", value: 1.23, unit: "usd_m", check: { scenario: "event", metric: "overadvance", tol: 1e-9 } },
    { label: "Remaining after the dispute, standard terms, $26M", value: 3.875, unit: "usd_m", check: { scenario: "event", metric: "remaining", set: { arAdvance: 0.85, invAdvance: 0.5, invCap: 8, reserves: 1.5, drawn: 26 }, tol: 1e-9 } },
  ],
};
