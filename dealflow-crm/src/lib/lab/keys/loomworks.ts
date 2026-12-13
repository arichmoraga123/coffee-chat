import type { CaseKey } from "../types";
import { mx, n } from "../format";
import { loomworks } from "../cases/loomworks";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const LOOMWORKS_EVENT: CaseKey["event"] = {
  id: "q2-bookings",
  date: "2026-07-20",
  title: "Q2 bookings and acquirer feedback",
  body:
    "From the LoomWorks CFO, 20 July 2026:\n\nQ2 new bookings came in at half of plan: about $60k of new MRR a month. Two strategic buyers we spoke to informally valued the company at about $300M today. We still want to close the Series D this month.",
  changes: { newMrr0: 0.06, exitValue: 300 },
  changeNotes: ["New MRR booked falls to $0.06M a month.", "The strategic sale value falls to $300M."],
  question: "The likely sale value fell from $400M to $300M. Which structure still protects you?",
  paths: [
    { id: "multiple", label: "Switch to a 1.5x senior non-participating preference", consequence: "1.5x holds at a $300M sale (you take $105M ahead of everyone); upside above about $825M is shared less." },
    { id: "keep", label: "Keep the 1x senior participating structure", consequence: "About 1.29x at $300M: participation is worth less as the exit falls." },
    { id: "pass", label: "Pass", consequence: "Defensible if the board won't accept a senior preference." },
  ],
};

export const loomworksKey: CaseKey = {
  caseId: "loomworks",
  checkpoints: {
    arrPick: { kind: "choice", correct: ["36"], feedback: { "42": "Signed contracts that aren't live don't pay bills: two are delayed indefinitely.", "48": "Doubling the backlog has no basis.", "40": "Even on-schedule brands won't bill for about seven months; the cash forecast starts from live revenue." }, worked: "Use $36M of live ARR ($3.0M MRR). The $6M of signed-not-live contracts start billing later, and some may never.", hints: ["Which revenue pays this month's bills?", "Read the 'signed, not live' row and the footnote.", "$36M."] },
    evidence: { kind: "evidence", required: ["metrics:carr"], alternatives: [["metrics:fn0"], ["metrics:live"]], accepted: ["metrics:carr", "metrics:fn0", "metrics:live", "metrics:arr"], worked: "$6M of the $42M is signed but not live; two brands have delayed go-live indefinitely.", hints: ["The evidence is in Exhibit 3.", "Compare the company's ARR with live ARR.", "Pin the 'signed, not live' row."] },
    stack: { kind: "numeric", answer: 198, tolerance: { abs: 0.5 }, mistakes: [{ value: 138, code: "stale", message: "That's before the Series D." }, { value: 60, code: "wrong", message: "Include the A, B and C preferences." }], worked: "$8M + $30M + $100M + $60M = $198M must be paid (or converted away) before common gets anything.", hints: ["Exhibit 2 totals the existing preferences.", "Add the new round at 1x.", "138 + 60 = 198."] },
    commonPx: { kind: "numeric", answer: 240 / 54, tolerance: { abs: 0.02 }, mistakes: [{ value: 400 / 70.666667, code: "wrong", message: "That's the as-converted value if every class converted; C and D keep their preferences." }, { value: 202 / 36, code: "wrong", message: "A and B convert, so they share the residual with common and the pool." }], worked: "$400M − $100M (C) − $60M (D) = $240M shared by 30 + 6 + 8 + 10 = 54M shares: $4.44 a share. The C would get only $44M by converting, so it keeps $100M.", hints: ["Pay the preferences that are not converting.", "Share the rest over common, pool, A and B shares.", "240 ÷ 54 = $4.44."] },
    predict: { kind: "prediction", answer: 0.757576, tolerance: { abs: 0.15 }, worked: "At $150M all $198M of preferences are pari passu and nobody converts, so each class gets 150/198 = 75.8% of its preference. You get $45.5M on $60M.", hints: ["Is $150M enough to pay every preference?", "Pari passu: everyone takes the same share of their preference.", "150 ÷ 198 ≈ 0.76x."] },
    structure: { kind: "choice", correct: ["senior"], feedback: { price: "A lower price gives you more shares, but at $150M nobody converts: shares don't matter, preferences do.", part: "Participation helps when there is something left after preferences. At $150M there isn't.", size: "Investing more raises your preference and your exposure by the same proportion." }, worked: "Senior: you take $60M before the A–C share the remaining $90M. That's 1.0x instead of 0.76x.", hints: ["At $150M, does anyone convert?", "What decides who is paid first?", "Seniority."] },
    terms: { kind: "terms", worked: "Two structures meet the mandate within the board's limits: $70M at about $400M pre with a 1x senior participating preference (1.56x at $400M, 32 months), or $70M at up to about $480M with a 1.5x senior non-participating preference (1.5x). The $60M round fails the 30-month runway on live revenue.", grade: mandateGrader(loomworks.tests, { passDecisions: ["pass"], bonus: (ctx) => ((ctx.inputs.seniorNew ?? 0) >= 1 ? { points: 0.05, note: "You took seniority over the $138M stack." } : null) }), hints: ["Reject the signed-not-live adjustment, then check runway.", "Use the solvers for the round size and the highest pre-money.", "Try a senior preference with participation at 1x, or 1.5x without."] },
    eventMoic: { kind: "numeric", answer: 1.289855, tolerance: { abs: 0.02 }, mistakes: [{ value: 1.564417, code: "stale", message: "That's at $400M: use the 'After event' scenario." }, { value: 1, code: "wrong", message: "With participation you also share in what's left after preferences." }], worked: "At $300M you take $70M, then share the remainder as converted: about $90.3M in total, 1.29x.", hints: ["Open the 'After event' scenario and set $70M, $400M, 1x participating, senior.", "Read the multiple.", "About 1.29x."] },
    revised: { kind: "choice", correct: ["multiple", "pass"], feedback: { same: "1x participating gives about 1.29x at $300M: below the mandate.", more: "A higher price with the same structure lowers your multiple further." }, worked: "A 1.5x senior non-participating preference pays $105M at any exit from $105M to about $825M: it holds 1.5x at $300M. Or pass if the board won't agree.", hints: ["Compare the two structures at $300M.", "Which one depends less on the exit value?", "1.5x non-participating, or pass."] },
    defend: { kind: "text", sample: "Lead $70M at $480M pre with a 1.5x senior, non-participating preference. Live ARR is $36M, not $42M, and $70M funds 32 months. The headline price matters less than the structure: with $138M of preferences already pari passu, a pari passu 1x returns only 0.76x in a $150M fire sale. Senior, we get $105M (1.5x) anywhere from $105M to about $825M of exit value, including the $300M buyers now indicate; above that we convert. I walk away if the board won't make us senior or if Q3 bookings fall again.", worked: "Self-assessed against the rubric.", hints: ["Lead with size, price and structure.", "Give outcomes at $150M, $400M and $1.2B.", "Name the walk-away."] },
  },
  diligence: {
    golive: { id: "golive", kind: "data", response: "Seven brands go live over the next 4–10 months; two have paused projects with no date.", why: "Contracted ARR arrives slowly; some may never bill." },
    c: { id: "c", kind: "risk", response: "The Series C holder will vote for a senior Series D only if the price stays above $6 a share.", why: "Seniority needs the existing preferred's consent." },
    buyers: { id: "buyers", kind: "data", response: "Three ERP vendors bought planning tools in 2024–2025 at 7–10x ARR.", why: "On $36M of live ARR, that is about $250–360M." },
    nrr: { id: "nrr", kind: "data", response: "Net revenue retention is 104% for live customers.", why: "The installed base is healthy; new bookings are the problem." },
    burn: { id: "burn", kind: "data", response: "Management could cut $0.4M a month of marketing without slowing go-lives.", why: "A lever for runway." },
    mgmt: { id: "mgmt", kind: "risk", response: "At a $400M sale under a 1x senior participating structure, the common is worth about $3.53 a share; many options are struck above $5.", why: "A heavy structure can leave the team with nothing." },
    debt: { id: "debt", kind: "unavailable", response: "The CFO hasn't approached venture lenders and has no term sheets.", why: "No alternative to compare against." },
  },
  topDiligence: ["golive", "c", "buyers"],
  discrepancy: { title: "A 'flat' $576M round that returns 1.0x at a $400M sale, on ARR that isn't all billing", resolution: "$6M of the $42M ARR is signed but not live; on live revenue a $60M round funds 27 months. With $138M of pari passu preferences ahead of common, the headline price barely matters: a 1x pari passu Series D gets 1.0x at $400M and 0.76x at $150M. Structure (seniority, then participation or a higher multiple) is what protects new money.", exhibit: "cap" },
  adjustments: { signed: "Not billing: nine brands signed but not live; two paused indefinitely." },
  negotiate: negotiator([
    { when: (t) => (t.preMoney ?? 576) < 300, outcome: "reject", message: "The board will not approve a pre-money below $300M.", counter: (t) => ({ ...t, preMoney: 320 }), why: "Board floor: $300M pre-money." },
    { when: (t) => (t.investment ?? 60) > 80, outcome: "counter", message: "We don't need more than $80M.", counter: (t) => ({ ...t, investment: 80 }), why: "Board limit on round size." },
    { when: (t) => (t.participating ?? 0) >= 1 && (t.prefMultiple ?? 1) > 1, outcome: "counter", message: "Participation on top of a multiple above 1x leaves nothing for employees. Pick one.", counter: (t) => ({ ...t, prefMultiple: 1 }), why: "Board won't accept participation above 1x." },
    { when: (t) => (t.prefMultiple ?? 1) > 1.5, outcome: "counter", message: "1.5x is the most we can take to the Series C holder.", counter: (t) => ({ ...t, prefMultiple: 1.5 }), why: "Existing preferred must consent." },
  ], "The board accepts. Counsel will circulate the Series D documents.", "Within the board's limits: pre ≥ $300M, round ≤ $80M, no participation above 1x, multiple ≤ 1.5x."),
  event: LOOMWORKS_EVENT,
  challenges: [
    metricChallenge({ id: "moic-event", persona: "partner", when: () => true, metric: "moic", which: "stress", unit: "x", tol: { abs: 0.02 }, prompt: () => "At the new $300M sale value, what multiple does your frozen structure earn?", guide: (c) => `${mx(c.metric("moic", "stress"))} on your terms; the mandate needs 1.5x.` }),
    metricChallenge({ id: "runway", persona: "skeptic", when: () => true, metric: "runway", which: "stress", unit: "months", tol: { abs: 0.5 }, prompt: () => "After the bookings miss, how many months does your round fund?", guide: (c) => `Month ${n(c.metric("runway", "stress"), 0)} on your terms.` }),
    textChallenge({ id: "carr", persona: "skeptic", when: (c) => (c.adjustments.signed ?? "accept") === "accept", prompt: "Your forecast bills $3.5M of MRR from today. Which brands are paying the extra $0.5M?", guide: "None yet: it's signed, not live. Start from $3.0M." }),
    textChallenge({ id: "team", persona: "platform", when: (c) => (c.inputs.seniorNew ?? 0) >= 1, prompt: "Your senior preference pushes common down. How do you keep the team?", guide: "A refreshed option pool or a management carve-out tied to a sale; otherwise underwater options make the team leave." }),
  ],
  fallbackChallenges: [
    { id: "breakeven", persona: "partner", prompt: "With a 1.5x non-participating preference on $70M at $480M pre, above what exit value would you rather convert?", answer: { value: 825, unit: "usd_m", tolerance: { abs: 15 } }, guide: "Converting pays 12.73% of the exit, so it beats $105M above about $825M." },
    { id: "pari", persona: "skeptic", prompt: "Why do existing preferred holders resist a senior new round?", guide: "Seniority moves them behind the new money: in a low exit they get paid only after the new preference." },
  ],
  interview: [
    { q: "What's the difference between a participating and a non-participating preference?", a: "Non-participating takes the greater of its preference or its as-converted share. Participating takes its preference and then also shares pro rata in what's left." },
    { q: "What does seniority mean in a preference stack?", a: "The order of payment. Senior preferred is paid in full before junior classes; pari passu classes share pro rata until all are paid." },
    { q: "Why is the headline valuation in a structured round misleading?", a: "Investors can accept a high price in exchange for preferences that pay them first, so the 'flat' price says little about what common is worth." },
    { q: "When does a non-participating holder convert?", a: "When its pro rata share of the residual exceeds its preference, which depends on the exit value and on what other classes do." },
    { q: "What is contracted ARR and why discount it?", a: "Annualized value of signed contracts not yet billing. It may start late or never, so cash forecasts use live revenue." },
  ],
  defensible: [
    { decision: "Lead $70M with a 1.5x senior non-participating preference", when: "Pre up to about $480M; holds 1.5x from about $105M to $825M of exit value." },
    { decision: "Lead $70M at about $400M with a 1x senior participating preference", when: "Meets the mandate at $400M but falls to about 1.29x after the update." },
    { decision: "Pass", when: "If the board or Series C won't accept seniority." },
    { decision: "Lead as proposed", when: "Not defensible: 1.0x at $400M, 0.76x at $150M, and 27 months of runway on live revenue." },
  ],
  drills: { stack: "waterfall", commonPx: "waterfall", predict: "waterfall", eventMoic: "waterfall" },
  fixtures: [
    { label: "Series D price per share", value: 9, unit: "usd", check: { scenario: "base", metric: "pricePerShare", tol: 1e-9 } },
    { label: "Proposal multiple at $400M", value: 1, unit: "x", check: { scenario: "base", metric: "moic", tol: 1e-9 } },
    { label: "Downside multiple, pari passu", value: 0.757576, unit: "x", check: { scenario: "downside", metric: "moic", tol: 1e-5 } },
    { label: "Downside multiple, senior", value: 1, unit: "x", check: { scenario: "downside", metric: "moic", set: { seniorNew: 1 }, tol: 1e-9 } },
    { label: "Runway on live MRR", value: 27, unit: "months", check: { scenario: "base", metric: "runway", set: { mrr0: 3 }, tol: 0 } },
    { label: "Runway on company ARR", value: 31, unit: "months", check: { scenario: "base", metric: "runway", tol: 0 } },
    { label: "Plan multiple ($70M, $400M, 1x senior participating)", value: 1.564417, unit: "x", check: { scenario: "base", metric: "moic", set: { mrr0: 3, investment: 70, preMoney: 400, participating: 1, seniorNew: 1 }, tol: 1e-5 } },
    { label: "Plan multiple after event", value: 1.289855, unit: "x", check: { scenario: "event", metric: "moic", set: { mrr0: 3, investment: 70, preMoney: 400, participating: 1, seniorNew: 1 }, tol: 1e-5 } },
    { label: "1.5x senior non-participating after event", value: 1.5, unit: "x", check: { scenario: "event", metric: "moic", set: { investment: 70, preMoney: 480, prefMultiple: 1.5, seniorNew: 1 }, tol: 1e-9 } },
    { label: "Common per share at $400M (proposal)", value: 240 / 54, unit: "usd" },
  ],
};
