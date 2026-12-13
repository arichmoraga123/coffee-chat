import type { CaseKey } from "../types";
import { n, pct } from "../format";
import { patchbay } from "../cases/patchbay";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const PATCHBAY_EVENT: CaseKey["event"] = {
  id: "pilots-series-a",
  date: "2026-04-20",
  title: "Founder update: pilots and Series A timing",
  body:
    "From the founders, 20 April 2026:\n\nBoth enterprise pilots finished in March. Neither converted to a paid annual plan, so February's $12k of implementation fees will not recur. A mid-size customer churned in April, and new bookings have been flat for six weeks. We met three Series A leads: all said 'come back with $2M of ARR', which we now expect around month 24, at a pre-money closer to $25M than $40M.",
  changes: { mrr0: 0.088, churn: 0.03, newMrrGrowth: 0, nextMonth: 24, nextPre: 25 },
  changeNotes: ["Recurring MRR is $88k (pilots did not convert).", "Monthly churn rises to 3.0%.", "New bookings stop growing.", "Series A moves to month 24 at a $25M pre-money."],
  question: "The next milestone moved six months out. How do you respond?",
  paths: [
    { id: "phase", label: "Work with the founders on a phased hiring plan so the cash reaches month 24", consequence: "Holding operating expenses flat at about $0.40M a month extends runway by close to a year; growth slows but the company reaches the Series A metrics." },
    { id: "reserve", label: "Reserve $1.0M for an insider bridge and skip pro rata at a $25M Series A", consequence: "You protect the company's survival at the cost of more dilution for everyone, and your reserve is no longer available for other companies." },
    { id: "hold", label: "Change nothing and let the founders raise when they can", consequence: "At current burn the company runs out of cash about 11 months in, well before the investors' new milestone: a likely down round or shutdown." },
  ],
};

export const patchbayKey: CaseKey = {
  caseId: "patchbay-seed",
  checkpoints: {
    mrr: { kind: "choice", correct: ["88"], feedback: { "100": "$12k of February MRR is implementation fees that end in March — not recurring.", "112": "Adding fees that end makes it worse: they are one-time.", "74": "September is stale; February recurring MRR is $88k." }, worked: "Reported $100k − $12k implementation fees (non-renewable, Exhibit 2 footnote) = $88k of recurring MRR.", hints: ["Exhibit 2 splits February MRR into lines.", "Read the 'of which implementation fees' row and the footnote.", "100 − 12 = 88."] },
    evidence: { kind: "evidence", required: ["metrics:impl"], alternatives: [["metrics:fn0"]], accepted: ["metrics:impl", "metrics:fn0", "metrics:mrr"], worked: "The implementation-fee row ($12k in Jan and Feb) and the footnote ('end in March and are not renewable').", hints: ["The evidence is in Exhibit 2.", "Look for a sub-line under reported MRR.", "Pin 'of which implementation fees' or the footnote."] },
    post: { kind: "numeric", answer: 15, tolerance: { abs: 0.01 }, mistakes: [{ value: 16, code: "wrong", message: "The SAFE converts inside the pre-money here — it isn't added on top." }, { value: 14, code: "wrong", message: "Post-money adds all new money (yours and the angels') to the pre-money." }, { value: 12, code: "wrong", message: "That's the pre-money." }], worked: "Post-money = pre-money + new money = 12.0 + 2.0 + 1.0 = $15.0M. The pool top-up and the SAFE are inside the pre-money.", hints: ["Post-money = pre-money + new cash from this round.", "The term sheet says the pool and SAFE convert inside the pre-money.", "12 + 2 + 1 = 15."] },
    founders: { kind: "numeric", answer: 8 * 1.15625 / 15, tolerance: { abs: 0.0005 }, mistakes: [{ value: 8 / 8.5, code: "stale", message: "That's founder ownership before the round." }, { value: 0.8, code: "wrong", message: "Pre ÷ post (80%) ignores that the pool top-up and SAFE shares come out of the pre-money holders." }, { value: 8 / 12 * 0.8, code: "wrong", message: "Check the share count: founders own 8.0M of 12.97M post-money shares." }], worked: "Price = $1.15625. Post-money shares = 15 ÷ 1.15625 = 12.973M. Founders = 8.0 ÷ 12.973 = 61.67%. The 10% pool and the SAFE (converting at the 20% discount: $9.6M effective) both dilute the founders.", hints: ["Founders own 8.0M shares; find the post-money share count.", "Post-money shares = post-money ÷ price per share.", "8 × 1.15625 ÷ 15 = 61.67%."] },
    predict: { kind: "prediction", answer: 2.625, tolerance: { abs: 0.25 }, worked: "At a $24M Series A your $1.0M buys more shares: you end at 13.1% fully diluted. A $60M sale pays $7.9M on $3.0M invested: 2.6x. The modest outcome still returns money; it just can't return the fund.", hints: ["Ownership after the Series A is about 13%.", "13% × $60M ≈ $7.9M.", "÷ $3.0M ≈ 2.6x."] },
    proRata: { kind: "choice", correct: ["down"], feedback: { same: "Pro rata on $1.0M of an $8.0M round keeps 12.5% of the new shares, slightly less than your 13.33%: you still dilute a little.", up: "You only buy your share of the new shares, so you can't gain.", none: "A follow-on buys new shares, so it does change ownership." }, worked: "Without follow-on: 13.33% × 40/48 = 11.11%. With $1.0M: 13.19%. Ownership still falls, but much less.", hints: ["New shares are issued to everyone in the Series A.", "Compare your follow-on share of the round (1/8 = 12.5%) with your 13.33%.", "13.33% → 13.19% with pro rata, 11.11% without."] },
    terms: { kind: "terms", worked: "Strong answers raise more or cut burn so runway clears the milestone: e.g. a $4.0M round ($2.5M lead) at $12M pre with flat hiring reaches about 19 months even after the update, at 15.6% ownership.", grade: mandateGrader(patchbay.tests, { passDecisions: ["pass", "small"], bonus: (ctx) => ((ctx.inputs.opexGrowth ?? 0.02) < 0.02 || (ctx.inputs.opex0 ?? 0.45) < 0.45 ? { points: 0.05, note: "You tied the round to a slower burn plan." } : null) }), hints: ["Compare runway with the 18-month milestone at your terms.", "Bigger round, lower burn, or both: use the solver for the opex the round can fund.", "A $4.0M round with flat opex near $0.40M reaches about 19 months even after the update."] },
    stressRunway: { kind: "numeric", answer: 13, tolerance: { abs: 0.5 }, mistakes: [{ value: 11, code: "wrong", message: "11 is the month cash runs out; the question asks how far short of month 24 that is." }, { value: 7, code: "stale", message: "That compares with the old month-18 milestone." }], worked: "At the proposed $3.0M round cash runs out in month 11. The Series A is now month 24: 24 − 11 = 13 months short.", hints: ["Use the 'After event' scenario at the proposed terms.", "Runway is the first month cash is negative.", "24 − 11 = 13."] },
    revised: { kind: "choice", correct: ["burn", "bridge"], feedback: { same: "The milestone moved six months out and the round funds 11: doing nothing likely means a down round or shutdown.", exit: "Seed money isn't returnable; you protect the investment by changing the plan." }, worked: "Either tie spending to milestones (flat opex ≈ $0.40M stretches cash past month 19 on a $4M round) or reserve insider bridge capital. Both respond to the new date.", hints: ["Compare runway with the new Series A month.", "What levers does an investor have after signing?", "Phase hiring or reserve a bridge."] },
    defend: { kind: "text", sample: "Lead $2.5M of a $4.0M seed at $12M pre (15.6% post). Recurring MRR is $88k, not $100k — the $12k of pilot fees ended in March. At the proposed $3M and current hiring, cash lasts 11 months against an 18-month milestone, so we size up and tie hiring to revenue: flat opex of ~$0.40M a month funds about 19 months even if the Series A slips to month 24. A $300M exit returns about 0.75x the fund on our diluted 15%; returning the whole fund needs about $400M. I'm wrong if logo churn stays above 3% a month after the pilots.", worked: "Self-assessed against the rubric.", hints: ["Open with check, price and ownership.", "Use recurring MRR and runway in months.", "Name the exit needed to return the fund and one falsifiable condition."] },
  },
  diligence: {
    cohorts: { id: "cohorts", kind: "data", response: "Logo retention after 6 months is 85% for self-serve and 100% for the three teams on annual plans. Net revenue retention is about 103% because teams add seats.", why: "Retention tells you whether new bookings compound or leak." },
    pilots: { id: "pilots", kind: "risk", response: "Both pilots billed setup monthly ($6k each) through March. Neither has signed an annual plan; one is evaluating a competitor.", why: "This is the $12k of 'MRR' that isn't recurring." },
    bank: { id: "bank", kind: "data", response: "Cash was $0.90M at 28 February. Payroll is $0.31M a month; the rest is cloud and tools.", why: "Confirms the burn and the starting cash." },
    pipeline: { id: "pipeline", kind: "data", response: "Eleven qualified teams, $9k of potential MRR, average 60-day cycle. Two are on the free tier today.", why: "New MRR assumptions should trace to pipeline." },
    safe: { id: "safe", kind: "data", response: "Signed post-money-cap-free SAFE: $1.0M, $10.0M cap, 20% discount, standard MFN; no side letters.", why: "Confirms the SAFE converts at the discount (cheaper than the cap)." },
    hiring: { id: "hiring", kind: "data", response: "Founders could hold hiring to two engineers until MRR passes $150k, keeping expenses near $0.40M a month.", why: "This is the lever that changes runway the most." },
    competition: { id: "competition", kind: "unavailable", response: "The founders don't track competitor pricing; they say it 'varies by deal'.", why: "A gap to note, not a deal breaker at seed." },
  },
  topDiligence: ["pilots", "hiring", "cohorts"],
  discrepancy: { title: "$100k of MRR, of which $12k is one-time setup fees", resolution: "February MRR includes $12k of implementation fees from two pilots that end in March and are not renewable. Recurring MRR is $88k. The bigger issue: at current burn the round funds about 11 months, not the 18 the founders cite.", exhibit: "metrics" },
  adjustments: { impl: "Not recurring: setup fees end in March." },
  negotiate: negotiator([
    { when: (t) => (t.preMoney ?? 12) < 10, outcome: "reject", message: "Below $10M pre we'd give up too much of the company this early. We'll raise from angels instead.", counter: (t) => ({ ...t, preMoney: 11 }), why: "Founders' walk-away is a $10M pre-money." },
    { when: (t) => (t.investment ?? 0) + (t.coInvest ?? 0) > 4.5, outcome: "counter", message: "We don't want to raise more than $4.5M at this price — it's too much dilution. $4.0M total works.", counter: (t) => ({ ...t, coInvest: Math.max(0, 4 - (t.investment ?? 2)) }), why: "Bigger rounds dilute founders more at a fixed pre-money." },
    { when: (t) => (t.poolTarget ?? 0.1) > 0.12, outcome: "counter", message: "A pool that large comes straight out of our pre-money. 10% covers the hires we plan.", counter: (t) => ({ ...t, poolTarget: 0.1 }), why: "The pool shuffle is a hidden price cut paid by existing holders." },
    { when: (t, h) => (t.investment ?? 0) + (t.coInvest ?? 0) >= 3.75 && (t.preMoney ?? 12) <= 11 && h.length === 0, outcome: "counter", message: "If you want a bigger round, give us $12M pre and we'll commit to phased hiring.", counter: (t) => ({ ...t, preMoney: 12 }), why: "Founders trade size for price." },
  ], "Deal. We'll send the final term sheet tonight.", "Within the founders' limits: pre ≥ $10M, round ≤ $4.5M, pool ≤ 12%."),
  event: PATCHBAY_EVENT,
  challenges: [
    metricChallenge({ id: "runway", persona: "skeptic", when: (c) => (c.metric("runway", "stress") ?? 99) < 24, metric: "runway", which: "stress", unit: "months", tol: { abs: 0.5 }, prompt: () => "After the founder update, in which month does the company run out of cash on your frozen round?", guide: (c) => `Month ${n(c.metric("runway", "stress"), 0)} on your terms. The Series A is now month 24, so anything shorter needs a bridge or lower burn.` }),
    metricChallenge({ id: "rtf", persona: "partner", when: () => true, metric: "returnFund", which: "base", unit: "usd_m", tol: { rel: 0.02 }, prompt: () => "How big does the exit (equity value) have to be for this investment alone to return our $60M fund?", guide: (c) => `About $${n(c.metric("returnFund"), 0)}M: fund size ÷ your diluted ownership (${pct(c.metric("dilutedOwnership"))}), solved on the waterfall.` }),
    textChallenge({ id: "mrr-quality", persona: "skeptic", when: (c) => (c.adjustments.impl ?? "accept") === "accept", prompt: "Your model uses $100k of MRR. Defend counting implementation fees as recurring.", guide: "You can't: the fees end in March and are not renewable (Exhibit 2 footnote). Underwrite $88k." }),
    textChallenge({ id: "pass-what", persona: "platform", when: (c) => c.decision === "pass" || c.decision === "small", prompt: "You didn't lead. What would have to be true for you to lead the Series A?", guide: "Be specific: e.g. $2M ARR with logo retention above 90%, burn multiple under 2x, and a plan that reaches the round with six months of cash left." }),
  ],
  fallbackChallenges: [
    { id: "expected", persona: "partner", prompt: "Using the three exit scenarios in the case, what are your probability-weighted proceeds at the proposed terms?", answer: { value: 12.930556, unit: "usd_m", tolerance: { rel: 0.01 } }, guide: "50% × 0 + 30% × (13.19% × 60) + 20% × (13.19% × 400) ≈ $12.93M. Expected proceeds are not an IRR: never average scenario IRRs." },
    { id: "pool", persona: "skeptic", prompt: "Who pays for the 10% option pool top-up, and why does it matter to the founders?", guide: "The pool is created inside the pre-money, so existing holders (founders and the SAFE's conversion base) are diluted, not new investors. It's an effective price cut: $12M pre with a 10% pool is a lower 'clean' pre-money." },
  ],
  interview: [
    { q: "Why does your ownership equal check ÷ post-money even with a SAFE and a pool?", a: "Because both convert inside the pre-money. New investors buy new shares at the round price, so their share of the post-money share count equals their dollars ÷ post-money ($2.0 ÷ $15.0 = 13.33%)." },
    { q: "What is runway, and why did the founders' '18 months' fail?", a: "Months until cash goes negative without new money. Burn starts near $0.37M and grows with hiring, so $3.9M lasts about 11 months. They were quoting the Series A date, not runway." },
    { q: "Why do VCs focus on 'can this return the fund'?", a: "Venture returns are dominated by a few outcomes. If a strong exit of this company can't return the fund at your diluted ownership, it can't carry the portfolio's losses." },
    { q: "Why is expected proceeds shown separately from IRR?", a: "Averaging scenario IRRs is wrong: IRR is not linear in cash. Expected value should be computed on cash (probability × proceeds); returns are reported per scenario." },
    { q: "Does taking pro rata always make sense?", a: "No. It keeps ownership but adds dollars at a higher price. Take it when conviction has risen; at a down round with slower growth, reserves might be better used elsewhere or for a bridge." },
  ],
  defensible: [
    { decision: "Lead a larger round with phased hiring", when: "Round ≈ $4M and opex near $0.40M a month so cash clears month 18 (and ideally 24)." },
    { decision: "Small check or pass", when: "If the founders won't change the burn plan and recurring MRR is $88k with stalled bookings." },
    { decision: "Lead as proposed", when: "Only with a committed bridge or a clear plan to cut burn — otherwise the round runs out in month 11." },
  ],
  drills: { post: "ownership", founders: "ownership", predict: "ownership", stressRunway: "runway", proRata: "ownership", mrr: "retention" },
  fixtures: [
    { label: "Downside multiple (Series A at $24M pre, $60M exit)", value: 2.625, unit: "x", check: { scenario: "downside", metric: "moic", set: { mrr0: 0.088 }, tol: 1e-6 } },
    { label: "Post-money", value: 15, unit: "usd_m", check: { scenario: "base", metric: "postMoney" } },
    { label: "Round price per share", value: 1.15625, unit: "usd", check: { scenario: "base", metric: "pricePerShare", tol: 1e-6 } },
    { label: "Our ownership at close", value: 2 / 15, unit: "pct", check: { scenario: "base", metric: "ownership", tol: 1e-6 } },
    { label: "Ownership after Series A with $1M pro rata", value: 2.054054 / 15.567568, unit: "pct", check: { scenario: "base", metric: "dilutedOwnership", tol: 1e-5 } },
    { label: "Proceeds at $300M exit", value: 300 * (2.054054 / 15.567568), unit: "usd_m", check: { scenario: "base", metric: "ourProceeds", tol: 0.01 } },
    { label: "Runway at proposed terms (months)", value: 11, unit: "months", check: { scenario: "base", metric: "runway", tol: 0 } },
    { label: "Runway after event, $4M round, flat $0.40M opex", value: 19, unit: "months", check: { scenario: "event", metric: "runway", set: { investment: 2.5, coInvest: 1.5, opex0: 0.4, opexGrowth: 0 }, tol: 0 } },
    { label: "Expected proceeds", value: 12.930556, unit: "usd_m", check: { scenario: "base", metric: "expectedProceeds", tol: 0.001 } },
  ],
};
