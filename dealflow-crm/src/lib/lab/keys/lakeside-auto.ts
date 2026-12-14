import type { CaseKey } from "../types";
import { fmt } from "../format";
import { lakesideAuto } from "../cases/lakeside-auto";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const LAKESIDE_EVENT: CaseKey["event"] = {
  id: "default-spike",
  date: "2026-10-05",
  title: "Defaults spike to 14% a year",
  body:
    "October servicer report, Lakeside Auto Receivables Trust 2026-1: annualized defaults are running at 14%, and repossessed cars are selling for less as used-car prices fall, so severity is 60%. Lakeside says a new collections platform 'caused temporary disruption'.\n\nAt this pace cumulative net loss would reach about 18% of the original pool, roughly 1.75 times the 2024-vintage expectation.",
  changes: { cdr: 0.14, severity: 0.6 },
  changeNotes: ["Defaults at 14% a year and severity at 60% for the life of the deal.", "This is the 1.75x stress Meridale requires the Class B to survive."],
  question: "Trace the losses through the structure. Where do they land?",
  paths: [
    { id: "trace", label: "Excess spread, then equity, then Class B", consequence: "On the banker's 8% equity, Class B loses about $9.2M of principal and misses interest. With 10% equity it loses nothing." },
    { id: "pro", label: "Pro rata", consequence: "Securitizations allocate losses bottom-up, not pro rata." },
    { id: "none", label: "Excess spread covers it", consequence: "Excess spread covers a 10% CNL, not 18%." },
  ],
};

export const lakesideAutoKey: CaseKey = {
  caseId: "lakeside-auto",
  checkpoints: {
    vintagePick: { kind: "choice", correct: ["recent"], feedback: { early: "Seasoned, but flattered by stimulus and record used-car prices. And the 2026-1 pool matches the 2024 credit box.", all: "Averaging in the stimulus years understates losses for a 2024-style pool.", "2019": "One vintage from a different credit box isn't the right anchor." }, worked: "The 2026-1 pool was underwritten like 2024. The 2022–2024 vintages project 8.9–10.3% lifetime CNL; use about 10%, not the 5.4% from 2019–2021.", hints: ["Which vintages were underwritten like this pool?", "Read the footnote about 2020–2021.", "2022–2024."] },
    evidence: { kind: "evidence", required: ["static:v2024"], alternatives: [["static:fn0"], ["static:v2023"]], accepted: ["static:v2024", "static:v2023", "static:v2022", "static:fn0", "book:cnl"], worked: "The 2024 vintage projects 10.3% CNL and the footnote says 2026-1 matches its credit box; the 5.4% comes from the stimulus-era vintages.", hints: ["Compare the marketing book's basis with the static pool.", "Which vintage matches the new pool?", "Pin the 2024 row or the footnote."] },
    ce: { kind: "numeric", answer: 0.08, tolerance: { abs: 0.001 }, mistakes: [{ value: 0.22, code: "wrong", message: "That's Class A's enhancement (Class B + equity). Below Class B there's only the equity." }, { value: 0.14, code: "wrong", message: "That's Class B's own size." }], worked: "1 − 78% − 14% = 8% of equity below Class B, plus excess spread (soft enhancement).", hints: ["Hard enhancement = everything junior to you.", "Only the equity is junior to Class B.", "1 − 0.78 − 0.14."] },
    excess: { kind: "numeric", answer: 21.6, tolerance: { abs: 0.1 }, mistakes: [{ value: 25.68, code: "wrong", message: "Defaulted loans stop paying interest: charge 14% on $368M, not $400M." }, { value: 34.4, code: "wrong", message: "Deduct both coupons, not just Class A." }, { value: 4, code: "wrong", message: "That's what's left after covering year-1 losses. The question asks for excess spread before losses." }], worked: "Interest = 14% × (400 − 32) = $51.52M, less 2% × 400 servicing = $43.52M. Less Class A $17.16M and Class B $4.76M = $21.6M. It covers the year's $17.6M of losses first, leaving $4.0M for equity.", hints: ["Interest is earned on performing loans only.", "Pay servicing, then Class A, then Class B.", "43.52 − 17.16 − 4.76."] },
    cnl: { kind: "numeric", answer: 0.102922, tolerance: { abs: 0.002 }, mistakes: [{ value: 0.053836, code: "stale", message: "That's the banker's 4% default rate. Use 8%." }, { value: 0.22, code: "wrong", message: "Defaults apply to the declining balance, not the original pool every year." }], worked: "8% of a balance that amortizes and prepays each year: defaults total about $74.9M over five years; × 55% severity = $41.2M, 10.3% of the $400M pool.", hints: ["Use the model's cumulative net loss.", "Defaults × severity, summed, ÷ original pool.", "About 10.3%."] },
    predict: { kind: "prediction", answer: 0.161066, tolerance: { abs: 0.04 }, worked: "At 12% defaults and 60% severity, CNL is about 16.1% of the pool: twice the equity and most of the excess spread.", hints: ["CNL rises with both default rate and severity.", "Roughly 1.5 × 8% defaults and a little more severity.", "About 16%."] },
    terms: { kind: "terms", worked: "Require at least 10% equity below Class B: Class A 78% and Class B 12% (or Class A 76% and Class B 14%). At 18.4% CNL, Class B then loses nothing and misses no interest. On the banker's 8%, it loses $9.2M. Lakeside's limit is 10% retained, so there's no room for less.", grade: mandateGrader(lakesideAuto.tests, { passDecisions: ["none"], bonus: (ctx) => ((ctx.inputs.ocTrigger ?? 1.12) < 1.05 ? { points: -0.05, note: "A trigger that low barely protects anyone: it only trips after the damage is done." } : null) }), hints: ["Stress at about 1.75x the 2024-vintage loss.", "Use the solver for the largest Class B that survives.", "Equity of at least 10%."] },
    eventLoss: { kind: "numeric", answer: 9.248182, tolerance: { abs: 0.05 }, mistakes: [{ value: 0, code: "stale", message: "That's before the spike. Use the 'After event' scenario on the banker's structure." }, { value: 0.524696, code: "wrong", message: "That's the interest shortfall. The question asks for principal loss." }], worked: "At 14% defaults and 60% severity, losses consume excess spread and all $32M of equity; the remaining $9.2M writes down Class B. Class B also misses about $0.5M of interest.", hints: ["Open the 'After event' scenario.", "Read Class B principal loss.", "About $9.2M."] },
    revised: { kind: "choice", correct: ["trace"], feedback: { pro: "Securitizations are tranched: losses hit the most junior class first.", senior: "Class A is the most senior. It's last in line for losses.", none: "Excess spread is only about $20M a year falling fast; 18% CNL is $73M." }, worked: "Losses are absorbed bottom-up: excess spread first each year, then the equity, then Class B. Class A is protected by everything below it. On the banker's structure, Class B loses $9.2M and misses $0.5M of interest.", hints: ["Losses go to the most junior class first.", "What is between Class B and the losses?", "Excess spread, equity, then Class B."] },
    defend: { kind: "text", sample: "We buy Class B at 8.5% only with 10% equity below it: Class A 78%, Class B 12%. The banker's 5.4% loss comes from stimulus-era vintages; this pool matches 2024, which projects 10.3%. Our stress is 1.75x: defaults at 14% and 60% severity, about 18% CNL. Losses go to excess spread first, then equity, then us. With 8% equity we'd lose $9.2M of principal and miss interest; with 10% we lose nothing. Class A is untouched either way.", worked: "Self-assessed against the rubric.", hints: ["Lead with the structure you required.", "Explain the vintage choice and the stress.", "Trace the loss order."] },
  },
  diligence: {
    box: { id: "box", kind: "data", response: "Lakeside widened its credit box in 2023: minimum FICO fell from 580 to 540 and maximum loan-to-value rose to 140%.", why: "The new pool is weaker than the early vintages." },
    extensions: { id: "extensions", kind: "risk", response: "11% of 2024-vintage loans have had at least one payment extension.", why: "Extensions delay defaults: reported losses understate the trend." },
    auction: { id: "auction", kind: "risk", response: "Auction recovery rates fell from 52% to 44% over the past year.", why: "Lower recoveries mean higher severity." },
    servicer: { id: "servicer", kind: "data", response: "A backup servicer is named but would need 90 days to take over.", why: "A servicer failure would itself spike losses." },
    retention: { id: "retention", kind: "data", response: "Risk-retention rules require Lakeside to keep at least 5% for five years.", why: "Lakeside keeps skin in the game, but only the minimum." },
    rating: { id: "rating", kind: "unavailable", response: "The rating agency's model isn't shared with investors before pricing.", why: "Run your own stress: don't outsource it to the rating." },
    delinquency: { id: "delinquency", kind: "data", response: "60+ day delinquencies in the 2024 vintage are 6.8%, against 3.1% for 2021 at the same age.", why: "Supports the higher loss expectation." },
  },
  topDiligence: ["box", "auction", "delinquency"],
  discrepancy: { title: "The 5.4% expected loss comes from stimulus-era vintages", resolution: "The 2026-1 pool matches the 2024 credit box, which projects 10.3% CNL. At 1.75x, about 18% CNL, the banker's 8% equity is wiped out and Class B loses $9.2M. Require at least 10% equity below Class B.", exhibit: "static" },
  adjustments: { vintages: "Not supported: the pool matches the 2024 credit box, and 2020–2021 losses were held down by stimulus." },
  negotiate: negotiator([
    { when: (t) => 1 - (t.seniorPct ?? 0.78) - (t.mezzPct ?? 0.14) > 0.1 + 1e-9, outcome: "counter", message: "Lakeside won't retain more than 10% of the pool. That's the most equity we can offer.", counter: (t) => ({ ...t, mezzPct: 0.9 - (t.seniorPct ?? 0.78) }), why: "Lakeside's retention limit is 10%." },
    { when: (t) => (t.mezzCoupon ?? 0.085) > 0.095, outcome: "counter", message: "9.5% is the most we'll pay on the B.", counter: (t) => ({ ...t, mezzCoupon: 0.095 }), why: "Coupon cap 9.5%." },
    { when: (t) => (t.seniorPct ?? 0.78) < 0.74, outcome: "reject", message: "AAA investors need at least 74% of the deal to fill their orders.", why: "Class A must be at least 74%." },
  ], "Agreed. We'll reprint the structure.", "Within the issuer's limits: equity ≤ 10%, Class B coupon ≤ 9.5%, Class A ≥ 74%."),
  event: LAKESIDE_EVENT,
  challenges: [
    metricChallenge({ id: "loss", persona: "risk", when: (c) => c.decision !== "none", metric: "mezzLoss", which: "stress", unit: "usd_m", tol: { abs: 0.05 }, prompt: () => "After the default spike, how much Class B principal does your frozen structure lose?", guide: (c) => `$${fmt(c.metric("mezzLoss", "stress"), "usd_m")}M.` }),
    metricChallenge({ id: "cnl", persona: "partner", when: () => true, metric: "cumLoss", which: "stress", unit: "pct", tol: { abs: 0.003 }, prompt: () => "What cumulative net loss does the spike produce?", guide: (c) => `${fmt(c.metric("cumLoss", "stress"), "pct")} of the original pool.` }),
    textChallenge({ id: "vintages", persona: "risk", when: (c) => (c.adjustments.vintages ?? "accept") === "accept", prompt: "You used the 2019–2021 loss curves. Why?", guide: "They're flattered by stimulus and record used-car prices; 2026-1 matches 2024, which projects about 10%." }),
    textChallenge({ id: "trigger", persona: "pm", when: () => true, prompt: "Does the OC trigger help or hurt Class B?", guide: "Both: when it trips it diverts Class B interest to pay Class A down faster. That protects Class A and can cause Class B interest shortfalls, but it also stops cash leaking to equity." }),
  ],
  fallbackChallenges: [
    { id: "aCe", persona: "risk", prompt: "In the structure with 10% equity and a 12% Class B, what is Class A's hard credit enhancement?", answer: { value: 0.22, unit: "pct", tolerance: { abs: 0.001 } }, guide: "12% + 10% = 22% below Class A." },
    { id: "excessFall", persona: "partner", prompt: "Why does excess spread fall each year?", guide: "Interest is earned on a shrinking pool, and defaulted loans stop paying, while servicing is charged on the opening balance." },
  ],
  interview: [
    { q: "What is a static pool and why does it matter?", a: "Loss data tracked by origination vintage. It shows how loans like these actually performed over their lives, and which vintages resemble the new pool." },
    { q: "What is excess spread?", a: "Collateral interest left after servicing and note coupons. It absorbs each period's losses before they reach the tranches." },
    { q: "What is credit enhancement?", a: "Everything that protects a tranche from losses: subordination below it, overcollateralization, reserves and excess spread." },
    { q: "How does sequential pay work?", a: "All principal goes to the most senior class until it's repaid, then the next. Senior notes shorten; junior notes stay outstanding and exposed longer." },
    { q: "What does an OC trigger do?", a: "If collateral falls too close to the senior balance, cash that would go to junior classes or equity is redirected to pay the senior down." },
  ],
  defensible: [
    { decision: "Buy Class B with at least 10% equity below it", when: "No principal loss or interest shortfall at about 18% CNL." },
    { decision: "Pass", when: "If Lakeside won't retain 10% equity: at 8% the Class B fails the 1.75x stress." },
  ],
  drills: {},
  fixtures: [
    { label: "Class B hard enhancement", value: 0.08, unit: "pct" },
    { label: "Year-1 excess spread (base)", value: 21.6, unit: "usd_m" },
    { label: "CNL at 8% defaults", value: 0.1029220029, unit: "pct", check: { scenario: "base", metric: "cumLoss", set: { cdr: 0.08 }, tol: 1e-8 } },
    { label: "CNL at 4% defaults (banker)", value: 0.05383600611, unit: "pct", check: { scenario: "base", metric: "cumLoss", set: { cdr: 0.04 }, tol: 1e-8 } },
    { label: "Downside CNL", value: 0.1610658544, unit: "pct", check: { scenario: "downside", metric: "cumLoss", tol: 1e-8 } },
    { label: "Class B loss after the spike, banker's structure", value: 9.248181613, unit: "usd_m", check: { scenario: "event", metric: "mezzLoss", tol: 1e-6 } },
    { label: "Class B interest shortfall after the spike", value: 0.5246956912, unit: "usd_m", check: { scenario: "event", metric: "mezzShortfall", tol: 1e-6 } },
    { label: "Class B loss after the spike, 12% Class B", value: 0, unit: "usd_m", check: { scenario: "event", metric: "mezzLoss", set: { mezzPct: 0.12 }, tol: 1e-9 } },
    { label: "Class B loss after the spike, 12.5% Class B", value: 0.8600842053, unit: "usd_m", check: { scenario: "event", metric: "mezzLoss", set: { mezzPct: 0.125 }, tol: 1e-6 } },
    { label: "Class A loss after the spike", value: 0, unit: "usd_m", check: { scenario: "event", metric: "seniorLoss", tol: 1e-9 } },
  ],
};
