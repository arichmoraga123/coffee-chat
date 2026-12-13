import type { CaseKey } from "../types";
import { mx, n } from "../format";
import { harborpoint } from "../cases/harborpoint";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const HARBORPOINT_EVENT: CaseKey["event"] = {
  id: "corvale-notice",
  date: "2026-06-24",
  title: "Corvale REIT gives notice",
  body:
    "From HarborPoint's CEO, 24 June 2026:\n\nCorvale REIT (11% of ARR) has given 12 months' notice that it will move its portfolio to an in-house system. Two of the signed implementations have also asked to push go-live into 2027.\n\nThe CFO's revised forecast is EBITDA of $12.5M next year, declining about 2% a year until new sales replace Corvale. Brightwell still wants the amendment.",
  changes: { ebitda1: 12.5, growth: -0.02 },
  changeNotes: ["Year 1 EBITDA $12.5M, then −2% a year."],
  question: "The borrower is shrinking. Does paying interest in kind help you or the sponsor?",
  paths: [
    { id: "conditions", label: "Approve a 25% toggle only with a $10M paydown and a 100% sweep", consequence: "The balloon ends near 5.7x EBITDA: refinanceable, with cash relief for the company." },
    { id: "approve", label: "Approve the 50% toggle as requested", consequence: "The balloon grows to about $90.8M, 7.7x final-year EBITDA: about $20M can't be refinanced at 6.0x." },
    { id: "refuse", label: "Refuse and keep current terms", consequence: "Year 1 cash is $0.2M short and the balloon is 6.5x: refusing alone doesn't protect you either." },
  ],
};

export const harborpointKey: CaseKey = {
  caseId: "harborpoint",
  checkpoints: {
    ebitda: { kind: "choice", correct: ["14"], feedback: { "16": "Three of five implementations have slipped and two customers are renegotiating: not yet EBITDA.", "15": "There's no basis for half: underwrite what's live.", "17": "Bookings aren't EBITDA, and retention is falling." }, worked: "Underwrite the reported $14.0M. Contracted ARR that isn't live, with a slipping schedule, isn't cash flow.", hints: ["Which line is reviewed by auditors?", "Read the footnote on implementations.", "$14.0M."] },
    evidence: { kind: "evidence", required: ["kpi:nrr"], alternatives: [["kpi:grr"], ["kpi:fn0"]], accepted: ["kpi:nrr", "kpi:grr", "kpi:fn0", "kpi:arr"], worked: "Net revenue retention fell from 108% to 96% in four quarters (gross retention 94% → 88%); two customers moved to a cheaper competitor.", hints: ["The evidence is in Exhibit 2.", "Look at the retention rows across quarters.", "Pin net or gross retention, or the footnote."] },
    lev: { kind: "numeric", answer: 80 / 14, tolerance: { abs: 0.01 }, mistakes: [{ value: 5, code: "stale", message: "That uses $16.0M of adjusted EBITDA." }], worked: "Leverage = $80M ÷ $14.0M = 5.71x.", hints: ["Debt ÷ EBITDA.", "Use reported EBITDA.", "80 ÷ 14 = 5.71x."] },
    burden: { kind: "numeric", answer: 5, tolerance: { abs: 0.01 }, mistakes: [{ value: 4.2, code: "wrong", message: "Add the 1.00% PIK premium on top of the toggled interest." }, { value: 0.8, code: "wrong", message: "That's only the premium. Half the 10.5% cash coupon also accrues." }], worked: "Toggled interest = 50% × 10.5% × $80M = $4.2M, plus the 1.0% premium = $0.8M. The loan grows $5.0M in Year 1.", hints: ["Cash rate = 4.00% + 6.50% = 10.5%.", "Half of it is PIK, plus 1.0%.", "(5.25% + 1.0%) × 80 = 5.0."] },
    coupon: { kind: "choice", correct: ["balloon"], feedback: { fee: "The fee isn't the issue: what matters is whether the principal comes back.", tax: "Tax isn't what drives the lender's risk here.", never: "A coupon is only earned if the balloon is repaid. PIK grows the claim against a shrinking business." }, worked: "PIK adds interest to principal. If EBITDA shrinks, the balloon at maturity becomes harder to refinance: a principal loss can wipe out several years of extra coupon.", hints: ["What does PIK do to the principal?", "What has to happen at maturity for you to be repaid?", "The balloon grows as EBITDA falls."] },
    predict: { kind: "prediction", answer: 92.67175, tolerance: { abs: 3 }, worked: "PIK adds about $5M a year while amortization and the small sweep take off less. On $12.0M of EBITDA falling 4% a year, the balloon reaches about $92.7M: 8.7x final-year EBITDA.", hints: ["The loan grows by about $5M of PIK each year.", "Amortization and sweep take off a few million.", "Above $90M."] },
    terms: { kind: "terms", worked: "Approve at most a 25% toggle, conditional on a $10M sponsor paydown (loan $70M) and a 100% sweep: the balloon ends at about 5.7x EBITDA even after the Corvale notice, with 11.8% to the lender. Or require the paydown with no toggle.", grade: mandateGrader(harborpoint.tests, { passDecisions: [], bonus: (ctx) => ((ctx.terms.face ?? 80) <= 70 && (ctx.terms.sweepPct ?? 0.5) >= 0.99 ? { points: 0.05, note: "You traded PIK relief for paydown and sweep." } : null) }), hints: ["Look at the balloon multiple, not cash coverage.", "Use the solver for the largest toggle that passes.", "A $10M paydown with a 100% sweep makes a 25% toggle work."] },
    refiGap: { kind: "numeric", answer: 20.23814, tolerance: { abs: 0.25 }, mistakes: [{ value: 90.8275, code: "wrong", message: "That's the whole balloon. Subtract what 6.0x of final-year EBITDA would refinance." }, { value: -20.23814, code: "sign", message: "Report the shortfall as a positive amount." }], worked: "Balloon $90.8M. Final-year EBITDA = 12.5 × 0.98³ = $11.76M. 6.0x refinances $70.6M. Gap ≈ $20.2M.", hints: ["Read the balloon from the 'After event' scenario.", "Final-year EBITDA is Year 4.", "90.8 − 6 × 11.76 ≈ 20.2."] },
    revised: { kind: "choice", correct: ["paydown"], feedback: { approve: "PIK on a shrinking company moves risk from the sponsor to you.", refuse: "Refusing leaves a loan that is already 6.4x and $0.2M short in Year 1: you need new equity either way.", fee: "A fee doesn't fix a balloon that can't be refinanced." }, worked: "Use the request as leverage: any PIK relief must come with sponsor equity (paydown) and a full sweep, so the balloon stays refinanceable.", hints: ["Who benefits from PIK on a shrinking company?", "What can you ask for in return?", "Paydown and sweep."] },
    defend: { kind: "text", sample: "Approve a 25% toggle only with a $10M Brightwell paydown and a 100% sweep. Reported EBITDA is $14.0M; the $2M of contracted ARR isn't live and NRR fell from 108% to 96%. After Corvale's notice EBITDA is $12.5M and shrinking; the requested 50% toggle grows the balloon to $90.8M, 7.7x final-year EBITDA, leaving about $20M we couldn't refinance at 6.0x. With the paydown and sweep the balloon is $67M, 5.7x, and we earn about 11.8%. I refuse if Brightwell won't put in equity, because refusing alone leaves a 6.4x loan.", worked: "Self-assessed against the rubric.", hints: ["State what you approve and what you require.", "Give the balloon multiple under both structures.", "Name the refusal condition."] },
  },
  diligence: {
    churn: { id: "churn", kind: "risk", response: "Two property managers (3% of ARR) moved to Leasewise, which prices 30% lower. Both cited price, not product.", why: "Price competition is the reason retention is falling." },
    corvale: { id: "corvale", kind: "risk", response: "Corvale's contract renews in June 2027. Its new CTO has said the REIT is 'evaluating build vs. buy'.", why: "11% of ARR at risk within a year." },
    backlog: { id: "backlog", kind: "data", response: "Two implementations are scheduled for Q4 2026; three have slipped into 2027 with no firm date.", why: "Most of the $2M add-back isn't near." },
    sponsor: { id: "sponsor", kind: "data", response: "Brightwell has $15M of reserves for HarborPoint and has said it would 'consider' a paydown if it gets PIK relief.", why: "Equity is available if you ask." },
    pricing: { id: "pricing", kind: "unavailable", response: "Management says competitor pricing is 'not comparable' and won't share win/loss data.", why: "A gap: you can't size the price pressure from the company's data." },
    cash: { id: "cash", kind: "data", response: "Cash is $3.1M, about the minimum the company needs to operate. The CFO wants $4M of cushion for a product rebuild.", why: "The toggle is about funding investment, not paying interest." },
    refi: { id: "refi", kind: "data", response: "Lenders are refinancing mid-size software at about 5.0–6.0x EBITDA when retention is above 100%, and lower when it isn't.", why: "Sets the 6.0x maturity test." },
  },
  topDiligence: ["corvale", "sponsor", "churn"],
  discrepancy: { title: "Adjusted EBITDA of $16.0M includes $2.0M that isn't live, while retention falls", resolution: "Reported EBITDA is $14.0M; the $2.0M of contracted ARR depends on slipping implementations. NRR fell from 108% to 96%. The requested toggle grows the loan by about $5M a year, so the balloon outruns a shrinking EBITDA: the higher coupon raises the risk of not being repaid at maturity.", exhibit: "kpi" },
  adjustments: { contracted: "Not live: implementations are slipping and customers are renegotiating." },
  negotiate: negotiator([
    { when: (t) => (t.face ?? 80) < 70, outcome: "counter", message: "We can put in $10M, no more.", counter: (t) => ({ ...t, face: 70 }), why: "Sponsor's equity limit is $10M." },
    { when: (t) => (t.pikToggle ?? 0.5) < 0.25 && (t.face ?? 80) < 80, outcome: "counter", message: "If we're putting in equity, we need at least a 25% toggle for the product rebuild.", counter: (t) => ({ ...t, pikToggle: 0.25 }), why: "The sponsor trades equity for cash relief." },
    { when: (t) => (t.spread ?? 0.065) > 0.075, outcome: "reject", message: "Repricing the whole loan above 7.50% isn't on the table.", counter: (t) => ({ ...t, spread: 0.065 }), why: "Sponsor won't reprice the cash spread." },
    { when: (t, h) => (t.face ?? 80) < 80 && h.length === 0, outcome: "counter", message: "Would $5M of equity do it?", counter: (t) => ({ ...t, face: 75 }), why: "Sponsors start low on new equity." },
  ], "Agreed. We'll send the amendment.", "Within the sponsor's limits: equity ≤ $10M, toggle ≥ 25% if equity goes in, spread ≤ 7.50%."),
  event: HARBORPOINT_EVENT,
  challenges: [
    metricChallenge({ id: "refi-x", persona: "risk", when: () => true, metric: "refiLeverage", which: "stress", unit: "x", tol: { abs: 0.02 }, prompt: () => "After the Corvale notice, what is your frozen loan's balloon as a multiple of final-year EBITDA?", guide: (c) => `${mx(c.metric("refiLeverage", "stress"))}. Your committee's limit is 6.0x: above it, part of the loan can't be refinanced.` }),
    metricChallenge({ id: "balloon", persona: "pm", when: () => true, metric: "preBalloon", which: "stress", unit: "usd_m", tol: { abs: 0.25 }, prompt: () => "How much is owed at maturity on your terms after the notice?", guide: (c) => `$${n(c.metric("preBalloon", "stress"))}M.` }),
    textChallenge({ id: "contracted", persona: "partner", when: (c) => (c.adjustments.contracted ?? "accept") === "accept", prompt: "You used $16.0M. When does the contracted ARR go live?", guide: "Mostly 2027 with no firm date, and two customers are renegotiating. Underwrite $14.0M." }),
    textChallenge({ id: "who-wins", persona: "partner", when: () => true, prompt: "Who benefits most from a PIK toggle on a shrinking company: us or the sponsor?", guide: "The sponsor: it keeps its option on a recovery while the lender's claim grows against less EBITDA. Relief should cost the sponsor equity." }),
  ],
  fallbackChallenges: [
    { id: "pik1", persona: "risk", prompt: "Under the requested terms, how much PIK accrues in Year 1?", answer: { value: 5, unit: "usd_m", tolerance: { abs: 0.05 } }, guide: "(50% × 10.5% + 1.0%) × $80M = $5.0M." },
    { id: "coupon", persona: "pm", prompt: "Why can a higher coupon reduce realized returns?", guide: "Because it's only realized if principal is repaid. PIK grows the balloon; if EBITDA shrinks the refinancing falls short and the loss outweighs the extra coupon." },
  ],
  interview: [
    { q: "What is a PIK toggle?", a: "The borrower's right to pay some or all interest by adding it to principal instead of in cash. It conserves cash now and increases the debt owed later." },
    { q: "Why does cash coverage improve under PIK, and why is that misleading?", a: "Cash interest falls, so EBITDA ÷ cash interest rises. Total interest cost actually increases; the burden just moves to maturity." },
    { q: "What do net and gross revenue retention tell a software lender?", a: "Gross retention shows revenue kept from existing customers before upsell; net adds expansion. Falling NRR below 100% means the installed base is shrinking." },
    { q: "Why ask for an equity paydown in exchange for an amendment?", a: "The sponsor gets relief; the lender gets lower exposure. Equity in front of the loan restores the cushion that the deterioration removed." },
    { q: "Why can a higher coupon reduce realized returns?", a: "A coupon is only worth something if the principal comes back. If PIK grows the balloon beyond what can be refinanced, the principal loss can exceed all the extra interest." },
  ],
  defensible: [
    { decision: "Approve a 25% toggle with a $10M paydown and 100% sweep", when: "Balloon ≈ 5.7x final-year EBITDA after the notice; about 11.8% to the lender." },
    { decision: "Require the paydown with no toggle", when: "Balloon ≈ 5.6x; the company gets less cash relief." },
    { decision: "Refuse the 50% toggle", when: "Always defensible as a negotiating position, but refusing alone leaves a 6.4x loan." },
  ],
  drills: { lev: "leverage", burden: "pik", predict: "pik", refiGap: "pik" },
  fixtures: [
    { label: "Leverage on reported EBITDA", value: 80 / 14, unit: "x", check: { scenario: "base", metric: "closingLeverage", set: { ebitda1: 14 }, tol: 1e-9 } },
    { label: "Year 1 PIK accrual (requested)", value: 5, unit: "usd_m" },
    { label: "Balloon, requested terms, $14M EBITDA", value: 85.716515, unit: "usd_m", check: { scenario: "base", metric: "preBalloon", set: { ebitda1: 14 }, tol: 1e-5 } },
    { label: "Downside balloon (requested)", value: 92.67175, unit: "usd_m", check: { scenario: "downside", metric: "preBalloon", tol: 1e-4 } },
    { label: "Event balloon (requested)", value: 90.827539, unit: "usd_m", check: { scenario: "event", metric: "preBalloon", tol: 1e-5 } },
    { label: "Event balloon multiple (requested)", value: 7.720213, unit: "x", check: { scenario: "event", metric: "refiLeverage", tol: 1e-5 } },
    { label: "Event: $70M, 25% toggle, 100% sweep — balloon multiple", value: 5.70261, unit: "x", check: { scenario: "event", metric: "refiLeverage", set: { face: 70, pikToggle: 0.25, sweepPct: 1 }, tol: 1e-5 } },
    { label: "Event: $70M, 25% toggle, 100% sweep — lender IRR", value: 0.118337, unit: "pct", check: { scenario: "event", metric: "lenderIrr", set: { face: 70, pikToggle: 0.25, sweepPct: 1 }, tol: 1e-5 } },
    { label: "Event: status quo Year 1 cash after debt service", value: -0.2, unit: "usd_m", check: { scenario: "event", metric: "cushion1", set: { pikToggle: 0, pikRate: 0, oid: 0 }, tol: 1e-9 } },
  ],
};
