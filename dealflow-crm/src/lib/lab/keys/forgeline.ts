import type { CaseKey } from "../types";
import { mx, n } from "../format";
import { forgeline } from "../cases/forgeline";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const FORGELINE_EVENT: CaseKey["event"] = {
  id: "kessler-terms",
  date: "2026-03-20",
  title: "Kessler moves to 90-day terms and cuts orders",
  body:
    "Kessler Trucks to ForgeLine, 20 March 2026:\n\nEffective 1 April, all supplier invoices will be paid on 90-day terms (previously 45). Our 2026 build plan is reduced by 12%.\n\nForgeLine's CFO now expects 2026 EBITDA of about $9.5M, growth of about 2% a year after that, and about $2.0M a year absorbed by receivables and inventory. The sponsor has said it will not commit additional equity.",
  changes: { ebitda1: 9.5, nwc: 2, growth: 0.02, support: 1 },
  changeNotes: ["Year 1 EBITDA $9.5M; growth 2% a year.", "Working capital absorbs $2.0M a year.", "No sponsor equity support: a cash gap is covered only by a committed revolver, if there is one."],
  question: "The loan hasn't funded. Your largest borrower risk just showed up as a cash problem, not an EBITDA problem. How do you respond?",
  paths: [
    { id: "revolver", label: "Cut the term loan to $45M and require a $4M committed revolver", consequence: "Leverage 4.7x on $9.5M; the revolver bridges the receivables and the term loan is repaid in full." },
    { id: "smaller", label: "Cut the term loan to about $42M with no revolver", consequence: "Opening cash just covers the Year 1 gap: no missed payment, but no cushion for another squeeze." },
    { id: "fund", label: "Fund $55M as proposed", consequence: "Year 1 cash is $2.0M short and the sponsor won't fund it: a missed payment and roughly $25M of principal loss." },
  ],
};

export const forgelineKey: CaseKey = {
  caseId: "forgeline",
  checkpoints: {
    adj: { kind: "choice", correct: ["11", "10"], feedback: { "125": "The steel add-back has no signed price increases behind it.", "13": "Peak-year EBITDA plus an unsupported add-back is the most aggressive number available." }, worked: "Underwrite the audited $11.0M. A through-cycle $10M is also defensible; the $1.5M surcharge isn't documented.", hints: ["Which lines in the QoE are audited?", "Read the footnote on the steel add-back.", "$11.0M (or a conservative through-cycle $10M)."] },
    evidence: { kind: "evidence", required: ["qoe:steel"], alternatives: [["qoe:fn0"]], accepted: ["qoe:steel", "qoe:fn0", "qoe:reported", "qoe:adjusted"], worked: "The steel surcharge row ('management expects to recover') or the footnote that no price increases are signed.", hints: ["The evidence is in Exhibit 2.", "Look at the add-back's support column.", "Pin the steel row or the footnote."] },
    lev: { kind: "numeric", answer: 5, tolerance: { abs: 0.01 }, mistakes: [{ value: 4.4, code: "stale", message: "That uses the sponsor's $12.5M adjusted EBITDA." }, { value: 0.2, code: "wrong", message: "Leverage is debt ÷ EBITDA, not EBITDA ÷ debt." }], worked: "Leverage = $55M ÷ $11.0M = 5.0x: right at the fund's limit, with no room for the cycle.", hints: ["Leverage = debt ÷ EBITDA.", "Use documented EBITDA.", "55 ÷ 11 = 5.0x."] },
    cov: { kind: "numeric", answer: 2, tolerance: { abs: 0.01 }, mistakes: [{ value: 2.27, code: "stale", message: "That uses $12.5M of EBITDA." }, { value: 1.83, code: "wrong", message: "SOFR (4.00%) is above the 1.00% floor, so the rate is 4.00% + 6.00% = 10.0%." }], worked: "Cash rate = max(4.00%, 1.00%) + 6.00% = 10.0%. Interest = $5.5M. Coverage = 11.0 ÷ 5.5 = 2.0x.", hints: ["Cash rate = max(SOFR, floor) + spread.", "Interest = 10% × $55M.", "11 ÷ 5.5 = 2.0x."] },
    wc: { kind: "numeric", answer: 0.3 * 100 * 45 / 365, tolerance: { abs: 0.05 }, mistakes: [{ value: 0.3 * 100 * 90 / 365, code: "wrong", message: "Only the extra 45 days is new cash tied up; the first 45 were already in receivables." }, { value: 100 * 45 / 365, code: "wrong", message: "Only Kessler's 30% of revenue changes terms." }], worked: "Kessler revenue = 30% × $100M = $30M, or $82k a day. 45 extra days × $82k = $3.7M tied up once.", hints: ["Daily Kessler revenue = 30M ÷ 365.", "Multiply by the 45 extra days.", "≈ $3.7M."] },
    predict: { kind: "prediction", answer: -3.05, tolerance: { abs: 0.5 }, worked: "EBITDA $8.0M − interest $5.5M − taxes $1.0M − capex $2.5M − working capital $1.5M = −$2.5M, less $0.55M of amortization = −$3.05M.", hints: ["Start with EBITDA and subtract cash interest at 10%.", "Then taxes, capex, working capital and amortization.", "About −$3M."] },
    terms: { kind: "terms", worked: "Lend about $45M (4.1x documented, 4.7x after the shock) with a committed revolver of at least $4M sized to the Kessler receivables; or about $42M with no revolver. Either survives the notice without a missed payment.", grade: mandateGrader(forgeline.tests, { passDecisions: ["decline"], bonus: (ctx) => ((ctx.terms.revolver ?? 0) >= 3.5 ? { points: 0.05, note: "You sized a revolver to the working capital swing." } : null) }), hints: ["Size for the trough: test the downside before you set the face.", "Ask what happens to cash, not just leverage, if Kessler pays later.", "About $45M plus a revolver near the $3.7M receivables swing."] },
    gap: { kind: "numeric", answer: -2.05, tolerance: { abs: 0.05 }, mistakes: [{ value: 2.05, code: "sign", message: "It's a shortfall: negative." }, { value: -1.5, code: "wrong", message: "Subtract scheduled amortization ($0.55M) too." }], worked: "EBITDA $9.5M − interest $5.5M − taxes $1.0M − capex $2.5M − working capital $2.0M = −$1.5M; less $0.55M amortization = −$2.05M.", hints: ["Use the 'After event' scenario at $55M.", "Free cash flow before principal is −$1.5M.", "−1.5 − 0.55 = −2.05."] },
    revised: { kind: "choice", correct: ["revolver"], feedback: { waiver: "A waiver cures a covenant breach. It can't pay interest: the problem is cash.", pik: "PIK saves cash now but grows the loan against a shrinking EBITDA.", same: "At $55M Year 1 is $2.05M short with no sponsor support: a missed payment." }, worked: "Cut the term loan and require a committed revolver sized to the receivables swing (about $3.7M). Liquidity, not covenants, is what fails here.", hints: ["Is the problem EBITDA, or cash timing?", "What instrument funds receivables?", "Smaller term loan plus a revolver."] },
    defend: { kind: "text", sample: "Approve $45M, not $55M: 4.1x audited EBITDA of $11.0M (the $1.5M steel add-back isn't signed), 2.4x coverage. Require a $4M committed revolver: Kessler moving to 90 days ties up about $3.7M of receivables, and the sponsor won't fund equity. After the notice the loan is 4.7x on $9.5M and the revolver covers the Year 1 gap, so the term loan is repaid in full at about 10.5%. I decline if EBITDA falls below $9M with Kessler still on 90 days, or if the sponsor won't commit the revolver.", worked: "Self-assessed against the rubric.", hints: ["Start with size and documented EBITDA.", "Give leverage and coverage.", "Explain the revolver with the receivables number."] },
  },
  diligence: {
    kessler: { id: "kessler", kind: "risk", response: "Kessler's procurement team has told several suppliers it is 'reviewing payment terms'. No letter yet.", why: "Advance warning of the working capital squeeze." },
    surcharge: { id: "surcharge", kind: "risk", response: "No customer has signed. Kessler has rejected the surcharge twice.", why: "The $1.5M add-back has no support." },
    backlog: { id: "backlog", kind: "data", response: "Q1 backlog is 9% below last year; Q2 is 14% below.", why: "Volumes are already falling." },
    inventory: { id: "inventory", kind: "data", response: "Inventory is $14.2M, up from $12.1M a year ago, mostly steel bought before price cuts.", why: "Another source of working capital pressure." },
    sponsor: { id: "sponsor", kind: "unavailable", response: "Granite Ridge says it 'does not pre-commit equity cures'.", why: "No sponsor support in a squeeze." },
    capex: { id: "capex", kind: "data", response: "One press line ($1.2M) was deferred from 2025 to 2026.", why: "Capex is at maintenance level already." },
    abl: { id: "abl", kind: "data", response: "Eligible receivables of about $11M and inventory of $14M could support a $6–8M asset-based revolver.", why: "A revolver is available if you require it." },
  },
  topDiligence: ["kessler", "surcharge", "abl"],
  discrepancy: { title: "$12.5M 'adjusted' EBITDA at the top of the truck cycle", resolution: "The $1.5M steel surcharge add-back has no signed price increases, so documented EBITDA is $11.0M, and 2025 is near the cycle peak. At $55M the loan is 5.0x with 2.0x coverage: no room for the forecast 10–15% downturn or for Kessler's move to 90-day terms, which ties up about $3.7M of cash.", exhibit: "qoe" },
  adjustments: { steel: "Not documented: no customer has signed the surcharge." },
  negotiate: negotiator([
    { when: (t) => (t.face ?? 55) < 45, outcome: "reject", message: "We can't do the deal with less than $45M of term debt.", counter: (t) => ({ ...t, face: 45 }), why: "Sponsor's minimum term debt is $45M." },
    { when: (t) => (t.revolver ?? 0) > 8, outcome: "counter", message: "We'll commit to a revolver, but not more than $8M: the fees add up.", counter: (t) => ({ ...t, revolver: 8 }), why: "Sponsor's revolver limit." },
    { when: (t) => (t.maxLev ?? 5.5) < 5, outcome: "counter", message: "A covenant inside 5.0x leaves us no room in a normal downturn. 5.0x is our limit.", counter: (t) => ({ ...t, maxLev: 5 }), why: "Sponsor won't accept a covenant tighter than 5.0x." },
    { when: (t, h) => (t.face ?? 55) < 50 && h.length === 0, outcome: "counter", message: "$50M and we'll add a $3M revolver.", counter: (t) => ({ ...t, face: 50, revolver: Math.max(3, t.revolver ?? 0) }), why: "Sponsors test whether the lender will move." },
  ], "Agreed. We'll send the commitment letter.", "Within the sponsor's limits: term debt ≥ $45M, revolver ≤ $8M, covenant ≥ 5.0x."),
  event: FORGELINE_EVENT,
  challenges: [
    metricChallenge({ id: "lev-event", persona: "risk", when: () => true, metric: "closingLeverage", which: "stress", unit: "x", tol: { abs: 0.01 }, prompt: () => "On the CFO's new $9.5M EBITDA, what is leverage on your frozen loan?", guide: (c) => `${mx(c.metric("closingLeverage", "stress"))}: your limit is 5.0x.` }),
    metricChallenge({ id: "loss-event", persona: "partner", when: (c) => (c.metric("principalLoss", "stress") ?? 0) > 0.01, metric: "principalLoss", which: "stress", unit: "usd_m", tol: { abs: 0.1 }, prompt: () => "Your loan misses a payment after the notice. How much principal do we lose?", guide: (c) => `About $${n(c.metric("principalLoss", "stress"))}M after a 55% recovery. A committed revolver or a smaller loan would have avoided the missed payment.` }),
    textChallenge({ id: "steel", persona: "partner", when: (c) => (c.adjustments.steel ?? "accept") === "accept", prompt: "You sized on $12.5M. Show me the signed surcharge.", guide: "There isn't one: Kessler rejected it twice. Underwrite $11.0M." }),
    textChallenge({ id: "decline-what", persona: "pm", when: (c) => c.decision === "decline", prompt: "You declined. What structure would you have approved?", guide: "Be specific: e.g. $45M with a $4M committed revolver and 1% amortization, 4.1x on documented EBITDA." }),
  ],
  fallbackChallenges: [
    { id: "wc", persona: "risk", prompt: "How much cash does Kessler moving from 45 to 90 days tie up?", answer: { value: 3.69863, unit: "usd_m", tolerance: { abs: 0.05 } }, guide: "$30M ÷ 365 × 45 ≈ $3.7M, a one-time cash need, which is why a revolver matters." },
    { id: "cycle", persona: "pm", prompt: "Why size a cyclical borrower on through-cycle EBITDA?", guide: "Peak EBITDA makes leverage look low exactly when the next downturn is closest. 2020 EBITDA was $6.5M: the loan must survive something like it." },
  ],
  interview: [
    { q: "Why is a covenant waiver not a liquidity solution?", a: "A waiver stops a covenant breach from becoming a default. It doesn't create cash; if the company can't pay interest, it still misses the payment." },
    { q: "How do longer customer payment terms hurt a borrower that is still profitable?", a: "Sales are booked but cash arrives later, so receivables grow. The extra days × daily sales is cash the company must fund, often with debt." },
    { q: "Why do lenders care about the cycle when EBITDA looks stable?", a: "Five years of data can sit mostly in an upcycle. Sizing on peak EBITDA leaves no room when volumes fall, and fixed interest doesn't fall with them." },
    { q: "Why does a revolver rank ahead of the term loan in recovery, and why might a term lender still want one?", a: "Revolver lenders lend against the most liquid collateral and are repaid first. A term lender accepts that because a funded revolver can prevent a payment default that would cost far more." },
    { q: "What does an amortization requirement do for the lender?", a: "It returns principal each year and forces the borrower to generate cash, reducing the balloon at maturity, but it also raises the cash needed each year." },
  ],
  defensible: [
    { decision: "Approve about $45M with a $4M+ revolver", when: "Leverage 4.1x on documented EBITDA; survives the Kessler shock without a missed payment." },
    { decision: "Approve about $42M with no revolver", when: "Survives the shock on opening cash alone, but with no liquidity cushion." },
    { decision: "Decline", when: "If the sponsor insists on $55M or refuses a revolver." },
  ],
  drills: { lev: "leverage", cov: "leverage", predict: "fcf", gap: "fcf", terms: "maxdebt" },
  fixtures: [
    { label: "Closing leverage at $55M (documented)", value: 5, unit: "x", check: { scenario: "base", metric: "closingLeverage", set: { ebitda1: 11 } } },
    { label: "Coverage at $55M (documented)", value: 2, unit: "x", check: { scenario: "base", metric: "closingCoverage", set: { ebitda1: 11 } } },
    { label: "Kessler receivables tied up", value: 3.69863, unit: "usd_m" },
    { label: "Downside Year 1 cash after debt service", value: -3.05, unit: "usd_m", check: { scenario: "downside", metric: "cushion1", tol: 1e-9 } },
    { label: "Event Year 1 gap at $55M", value: -2.05, unit: "usd_m", check: { scenario: "event", metric: "cushion1", tol: 1e-9 } },
    { label: "Event principal loss at $55M, no revolver", value: 24.525, unit: "usd_m", check: { scenario: "event", metric: "principalLoss", tol: 1e-6 } },
    { label: "Event at $45M with no revolver: principal loss", value: 19.70604, unit: "usd_m", check: { scenario: "event", metric: "principalLoss", set: { face: 45 }, tol: 1e-5 } },
    { label: "Event at $45M + $4M revolver: lender IRR", value: 0.1054477, unit: "pct", check: { scenario: "event", metric: "lenderIrr", set: { face: 45, revolver: 4 }, tol: 1e-6 } },
    { label: "Base lender IRR at $55M (documented)", value: 0.1055772, unit: "pct", check: { scenario: "base", metric: "lenderIrr", set: { ebitda1: 11 }, tol: 1e-6 } },
  ],
};
