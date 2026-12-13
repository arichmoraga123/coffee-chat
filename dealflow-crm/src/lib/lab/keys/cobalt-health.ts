import type { CaseKey } from "../types";
import { mx, n, pct } from "../format";
import { cobaltHealth } from "../cases/cobalt-health";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const COBALT_EVENT: CaseKey["event"] = {
  id: "q2-cohorts",
  date: "2026-08-10",
  title: "Q2 cohort data and Series B feedback",
  body:
    "From the Q2 board pack, 10 August 2026:\n\nSingle-site clinics signed in Q1 churned 4.5% a month in their first quarter; two regional competitors now offer free migration. We met four Series B investors. All liked the product; all asked for a burn multiple under 2x and net revenue retention above 100% before leading. Realistic timing is month 24, at a pre-money near $80M.",
  changes: { churn: 0.045, nextMonth: 24, nextPre: 80 },
  changeNotes: ["Monthly churn on new cohorts rises to 4.5%.", "The Series B moves to month 24 at an $80M pre-money."],
  question: "Retention is getting worse and the next round needs efficiency you don't have. What do you push for?",
  paths: [
    { id: "fix", label: "Slow sales hiring and fund a retention team", consequence: "Growth slows for two quarters, but each new dollar of MRR lasts longer; the burn multiple falls and the Series B story is credible." },
    { id: "bridge", label: "Reserve an insider bridge and keep the plan", consequence: "You buy time, not efficiency: at 4.5% churn, sales spending refills a leaking bucket." },
    { id: "hold", label: "Change nothing", consequence: "The burn multiple is about 9.6x at the proposed plan: Series B investors will pass or price a down round." },
  ],
};

export const cobaltHealthKey: CaseKey = {
  caseId: "cobalt-health",
  checkpoints: {
    churnPick: { kind: "choice", correct: ["35"], feedback: { "15": "The blended rate is held down by contracted 2021–2022 groups that can't cancel until 2027. No new customer looks like them.", "02": "That cohort is contracted and closed: no new bookings come from it.", "25": "Averaging cohorts gives the old contracted groups as much weight as the clinics you are actually signing." }, worked: "Every customer signed since 2023 is a monthly single-site clinic. The 2024 and 2025 cohorts churn about 3.5% a month, so forecast with 3.5%.", hints: ["Which customers will new bookings look like?", "Read the cohort footnote.", "The 2024 and 2025 cohorts: about 3.5%."] },
    evidence: { kind: "evidence", required: ["cohorts:c2024"], alternatives: [["cohorts:c2025"], ["metrics:fn0"]], accepted: ["cohorts:c2024", "cohorts:c2025", "cohorts:c2023", "cohorts:c2122", "cohorts:fn0", "metrics:fn0", "metrics:churn"], worked: "Recent cohorts churn 3.5–3.6% a month, while the 2021–2022 contracted groups (0.2%) hold the blended rate down to 1.5%.", hints: ["Compare Exhibit 2's blended rate with Exhibit 3.", "Which cohorts are most like new customers?", "Pin the 2024 or 2025 cohort row."] },
    annualRetention: { kind: "numeric", answer: Math.pow(0.965, 12), tolerance: { abs: 0.005 }, mistakes: [{ value: 0.58, code: "wrong", message: "That's 1 − 12 × 3.5%. Churn compounds on the remaining balance." }, { value: 0.833748, code: "stale", message: "That uses the blended 1.5%." }], worked: "(1 − 0.035)^12 = 65.2%: a third of each cohort's revenue is gone within a year.", hints: ["Each month keeps 96.5% of the prior month.", "Raise it to the 12th power.", "0.965^12 ≈ 65.2%."] },
    lifetime: { kind: "numeric", answer: 1 / 0.035, tolerance: { abs: 0.3 }, mistakes: [{ value: 66.67, code: "stale", message: "That's 1 ÷ 1.5%, the blended rate." }], worked: "Average lifetime ≈ 1 ÷ monthly churn = 1 ÷ 0.035 ≈ 28.6 months, against about 67 months at the blended rate.", hints: ["Lifetime ≈ 1 ÷ churn for a constant churn rate.", "Use 3.5%.", "≈ 28.6 months."] },
    ownershipCalc: { kind: "numeric", answer: 8 / 60, tolerance: { abs: 0.0005 }, mistakes: [{ value: 8 / 48, code: "wrong", message: "Divide by the post-money ($60M), not the pre-money." }, { value: 12 / 60, code: "wrong", message: "That's the whole round. Your check is $8.0M." }], worked: "Post-money = 48 + 12 = $60M. Ownership = 8 ÷ 60 = 13.33%, below the 15% mandate.", hints: ["Post-money = pre-money + all new money.", "The pool top-up is inside the pre-money.", "8 ÷ 60 = 13.33%."] },
    predict: { kind: "prediction", answer: 1.666667, tolerance: { abs: 0.25 }, worked: "A $60M Series B pre-money dilutes you to about 12.2%. A $150M sale pays about $18.3M on $11.0M invested: 1.7x.", hints: ["Ownership after a $30M Series B at $60M pre is about 12%.", "12.2% × $150M ≈ $18.3M.", "÷ $11.0M ≈ 1.7x."] },
    terms: { kind: "terms", worked: "Lead $9M of a $15M round at a $40M pre-money (16.4%), with operating expenses held near $0.95M a month until single-site churn falls. Burn multiple about 3.8x, runway beyond three years, 5.1x at a $400M exit.", grade: mandateGrader(cobaltHealth.tests, { passDecisions: ["pass", "small"], bonus: (ctx) => ((ctx.inputs.churn ?? 0.015) >= 0.035 - 1e-9 ? { points: 0.05, note: "You underwrote cohort churn." } : null) }), hints: ["Reject the blended churn adjustment first.", "Use the solvers for pre-money (15% ownership) and opex (4.0x burn multiple).", "About $40M pre, $15M round, flat opex near $0.95M."] },
    eventBurn: { kind: "numeric", answer: 9.559516, tolerance: { abs: 0.1 }, mistakes: [{ value: 5.785114, code: "stale", message: "That's before the update: use the 'After event' scenario." }], worked: "At 4.5% churn, $13.2M of burn over 12 months buys only $1.4M of net new ARR: about 9.6x.", hints: ["Open the 'After event' scenario at the proposed terms.", "Burn multiple = 12-month net burn ÷ net new ARR.", "About 9.6x."] },
    revised: { kind: "choice", correct: ["fix"], feedback: { same: "At 4.5% churn new bookings barely outrun losses: more sales people make the burn multiple worse.", more: "Accelerating spend into a leaking bucket raises the burn multiple further.", exit: "Selling now at a weak burn multiple and 4.5% churn locks in a low price." }, worked: "Fix retention before scaling sales: slow hiring and put money into onboarding and support.", hints: ["What does the Series B investor want to see?", "Which lever cuts the burn multiple?", "Slow hiring and fix retention."] },
    defend: { kind: "text", sample: "Lead $9M of a $15M Series A at $40M pre: 16.4% ownership. The dashboard's 1.5% churn is held down by contracted 2021–2022 groups; every clinic signed since 2023 churns about 3.5% a month, so a cohort keeps only 65% of its revenue after a year. On that churn the founders' plan burns 5.8x net new ARR. We hold opex near $0.95M a month until single-site churn is under 2.5%, which brings the burn multiple to about 3.8x and runway past three years. I'm wrong if Q3 cohorts churn above 4%.", worked: "Self-assessed against the rubric.", hints: ["Open with check, price and ownership.", "Use cohort churn and the burn multiple.", "Tie spending to a retention milestone."] },
  },
  diligence: {
    cohorts: { id: "cohorts", kind: "data", response: "Single-site clinics: 3.4% monthly churn in 2024, 3.6% in 2025; net revenue retention 64% after 12 months.", why: "The cohorts new bookings come from churn more than twice the blended rate." },
    contracts: { id: "contracts", kind: "risk", response: "The 41 group contracts renew in 2027; three groups have asked about competitor pricing.", why: "Even the 'safe' cohort may churn at renewal." },
    why: { id: "why", kind: "data", response: "Exit surveys: onboarding takes six weeks and support response times average two days.", why: "Retention is fixable, but it needs spending on onboarding, not sales." },
    cac: { id: "cac", kind: "unavailable", response: "The company does not track acquisition cost by segment; marketing spend is not tagged by customer type.", why: "You can't confirm payback on single-site clinics." },
    bank: { id: "bank", kind: "data", response: "Cash was $3.0M at 31 May; burn about $0.75M a month.", why: "Confirms starting cash and burn." },
    hiring: { id: "hiring", kind: "data", response: "The founders could hold sales hiring at four reps until churn improves, keeping expenses near $0.95M.", why: "The lever that changes the burn multiple." },
    competition: { id: "competition", kind: "data", response: "Two regional competitors offer free migration and month-to-month pricing 20% lower.", why: "Churn may rise, not fall." },
  },
  topDiligence: ["cohorts", "why", "hiring"],
  discrepancy: { title: "1.5% blended churn hides 3.5% churn in every cohort Cobalt still sells to", resolution: "The blended rate includes contracted 2021–2022 groups that can't cancel until 2027. Single-site clinics, the only customers signed since 2023, churn about 3.5% a month: 65% revenue retention after a year. On that churn the plan's burn multiple is about 5.8x, not 2.9x.", exhibit: "cohorts" },
  adjustments: { blended: "Not representative: contracted groups hold the blended rate down; new customers churn 3.5%." },
  negotiate: negotiator([
    { when: (t) => (t.preMoney ?? 48) < 36, outcome: "reject", message: "Below $36M pre the founders won't take the round.", counter: (t) => ({ ...t, preMoney: 38 }), why: "Founders' floor is a $36M pre-money." },
    { when: (t) => (t.investment ?? 0) + (t.coInvest ?? 0) > 18, outcome: "counter", message: "We don't want to raise more than $18M: too much dilution.", counter: (t) => ({ ...t, coInvest: Math.max(0, 15 - (t.investment ?? 9)) }), why: "Bigger rounds dilute founders more." },
    { when: (t, h) => (t.preMoney ?? 48) < 44 && h.length === 0, outcome: "counter", message: "Another fund has indicated $46M. Can you meet $44M?", counter: (t) => ({ ...t, preMoney: 44 }), why: "Founders test price with competing interest." },
  ], "Deal. We'll circulate the final term sheet.", "Within the founders' limits: pre ≥ $36M, round ≤ $18M."),
  event: COBALT_EVENT,
  challenges: [
    metricChallenge({ id: "burn", persona: "skeptic", when: () => true, metric: "burnMultiple", which: "stress", unit: "x", tol: { abs: 0.1 }, prompt: () => "After the Q2 update, what is the burn multiple on your frozen plan?", guide: (c) => `${mx(c.metric("burnMultiple", "stress"))} on your plan. Series B investors want under 2x.` }),
    metricChallenge({ id: "rtf", persona: "partner", when: () => true, metric: "returnFund", which: "base", unit: "usd_m", tol: { rel: 0.02 }, prompt: () => "What exit value returns our $250M fund from this investment alone?", guide: (c) => `About $${n(c.metric("returnFund"), 0)}M at ${pct(c.metric("dilutedOwnership"))} diluted ownership.` }),
    textChallenge({ id: "blended", persona: "skeptic", when: (c) => (c.adjustments.blended ?? "accept") === "accept", prompt: "Your model uses 1.5% churn. Which customers churn at 1.5%?", guide: "Only the contracted 2021–2022 groups. Everyone Cobalt signs now churns about 3.5%." }),
    textChallenge({ id: "platform", persona: "platform", when: () => true, prompt: "What would you do in the first 90 days to cut churn?", guide: "Shorten onboarding, set a support response target, and track 90-day logo retention by cohort at every board meeting." }),
  ],
  fallbackChallenges: [
    { id: "expected", persona: "partner", prompt: "What are your probability-weighted proceeds at the proposed terms?", answer: { value: 30.6, unit: "usd_m", tolerance: { rel: 0.01 } }, guide: "40% × 0 + 40% × $19.0M + 20% × (12.78% × 900) ≈ $30.6M on $11.0M. At $150M the Series B (including your $3M) keeps its preference: $3M plus 13.33% of the remaining $120M. Expected cash, not an averaged IRR." },
    { id: "ltv", persona: "skeptic", prompt: "How does churn change the lifetime value of a $1,000-a-month clinic at 70% gross margin?", guide: "LTV ≈ $1,000 × 70% ÷ churn: about $20,000 at 3.5% vs about $46,700 at 1.5%." },
  ],
  interview: [
    { q: "Why can blended churn mislead?", a: "It mixes old, sticky or contracted customers with new ones. If new bookings come from a different segment, the blended rate understates future churn." },
    { q: "What is a cohort analysis?", a: "Tracking each group of customers by start date to see what share of revenue or logos remains over time." },
    { q: "What is the burn multiple?", a: "Net burn ÷ net new ARR over a period. It measures how much cash the company spends to add a dollar of recurring revenue; under 2x is efficient for growth-stage SaaS." },
    { q: "How does churn affect lifetime value?", a: "Lifetime ≈ 1 ÷ monthly churn, so doubling churn halves how long each dollar of revenue lasts and halves LTV." },
    { q: "Why might a VC take less valuation for a bigger stake?", a: "Ownership drives the return; a lower price also leaves room for a flat or up Series B if metrics disappoint." },
  ],
  defensible: [
    { decision: "Lead at a lower price with a slower burn plan", when: "About $40M pre, ≥ 15% ownership, opex held near $0.95M until churn improves." },
    { decision: "Small check or pass", when: "If the founders insist on $48M and the hiring plan at 3.5% churn." },
    { decision: "Lead as proposed", when: "Not defensible: 13.3% ownership and a 5.8x burn multiple on cohort churn." },
  ],
  drills: { annualRetention: "retention", lifetime: "retention", ownershipCalc: "ownership", predict: "ownership", eventBurn: "runway" },
  fixtures: [
    { label: "Post-money", value: 60, unit: "usd_m", check: { scenario: "base", metric: "postMoney", tol: 1e-9 } },
    { label: "Round price per share", value: 3.1875, unit: "usd", check: { scenario: "base", metric: "pricePerShare", tol: 1e-9 } },
    { label: "Our ownership at close", value: 8 / 60, unit: "pct", check: { scenario: "base", metric: "ownership", tol: 1e-9 } },
    { label: "Burn multiple at 3.5% churn", value: 5.785114, unit: "x", check: { scenario: "base", metric: "burnMultiple", set: { churn: 0.035 }, tol: 1e-5 } },
    { label: "Burn multiple at 1.5% blended churn", value: 2.89807, unit: "x", check: { scenario: "base", metric: "burnMultiple", set: { churn: 0.015 }, tol: 1e-5 } },
    { label: "Runway at proposed terms", value: 18, unit: "months", check: { scenario: "base", metric: "runway", set: { churn: 0.035 }, tol: 0 } },
    { label: "Downside multiple", value: 1.666667, unit: "x", check: { scenario: "downside", metric: "moic", tol: 1e-5 } },
    { label: "Event burn multiple", value: 9.559516, unit: "x", check: { scenario: "event", metric: "burnMultiple", tol: 1e-5 } },
    { label: "Expected proceeds", value: 30.6, unit: "usd_m", check: { scenario: "base", metric: "expectedProceeds", tol: 1e-6 } },
    { label: "Plan burn multiple ($0.95M flat opex)", value: 3.824533, unit: "x", check: { scenario: "base", metric: "burnMultiple", set: { churn: 0.035, preMoney: 40, investment: 9, coInvest: 6, opex0: 0.95, opexGrowth: 0 }, tol: 1e-5 } },
    { label: "Twelve-month retention at 3.5%", value: 0.652120, unit: "pct" },
  ],
};
