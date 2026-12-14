import type { CaseKey } from "../types";
import { fmt } from "../format";
import { beaconAnalytics } from "../cases/beacon-analytics";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const BEACON_EVENT: CaseKey["event"] = {
  id: "halvorsen",
  date: "2026-06-12",
  title: "Halvorsen renews at a third of its spend",
  body:
    "12 June 2026, before closing: Halvorsen Group, Beacon's largest customer, has renewed early, but for $2M of ARR instead of $6M. It is moving two business units to a competitor's bundled product. Management says the cost plan is fixed for 2026.\n\nThe banker says the founders still want their secondary and asks whether Ridgeline will sign on the current terms.",
  changes: { customerShrink: 4, expansionPct: 0.12 },
  changeNotes: ["$4M of ARR is lost in year 1 and costs stay on plan, so the lost revenue comes straight out of cash flow.", "Expansion is underwritten at the 12% upsell rate: subsidiary contracts are new logos."],
  question: "The company just lost a tenth of its ARR before your money arrives. Who should get the fresh cash?",
  paths: [
    { id: "shift", label: "Shift dollars from secondary to primary and re-price", consequence: "The company stays funded through the plan and the price reflects 90% net retention this year." },
    { id: "same", label: "Sign the current terms", consequence: "Two-thirds of the round goes to sellers while the company's cash runs out in year 3." },
    { id: "walk", label: "Walk away", consequence: "Defensible if you can't get the split changed, but one customer's loss doesn't break a 300-customer business." },
  ],
};

export const beaconAnalyticsKey: CaseKey = {
  caseId: "beacon-analytics",
  checkpoints: {
    nrrPick: { kind: "choice", correct: ["no"], feedback: { yes: "Same parent, but a new buyer and a new contract: Beacon's own CRM counts them as new logos.", half: "There's no basis for half. They're new contracts.", gross: "Gross retention excludes all growth. The question is whether they belong in net retention: they don't." }, worked: "Subsidiary contracts are new sales to new buyers. Excluding them, net retention is (30 − 2.4 − 1.2 + 3.6) ÷ 30 = 100%, not 110%.", hints: ["Net retention measures what the existing contracts do on their own.", "Read the footnote on how the CRM counts subsidiaries.", "Treat them as new logos."] },
    evidence: { kind: "evidence", required: ["bridge:subs"], alternatives: [["bridge:fn0"], ["kpi:nrr"]], accepted: ["bridge:subs", "bridge:fn0", "kpi:nrr", "bridge:expansion"], worked: "The subsidiary row in the ARR bridge ($3.0M, separate contracts, new buyers), its footnote, or the KPI deck's definition 'includes all revenue from existing parent accounts'.", hints: ["Compare the KPI deck's definition with the ARR bridge.", "Which bridge line is new contracts with existing parents?", "Pin the subsidiary row."] },
    nrr: { kind: "numeric", answer: 1, tolerance: { abs: 0.005 }, mistakes: [{ value: 1.1, code: "stale", message: "That includes the subsidiary contracts. They're new logos." }, { value: 0.88, code: "wrong", message: "That's gross retention. Net retention adds expansion back." }, { value: 1.333333, code: "wrong", message: "Leave out all new-logo ARR, including the $7M of other new logos." }], worked: "(30 − 2.4 − 1.2 + 3.6) ÷ 30 = 30 ÷ 30 = 100%. Gross retention is 88%; the 110% in the deck adds $3.0M of new subsidiary contracts.", hints: ["Net retention = (opening − churn − contraction + expansion) ÷ opening.", "Leave out all new contracts.", "30 ÷ 30."] },
    ownership: { kind: "numeric", answer: 0.159664, tolerance: { abs: 0.001 }, mistakes: [{ value: 0.142857, code: "wrong", message: "The secondary is bought at a 15% discount, so $40M buys 11.76M shares, not 10M." }, { value: 0.143627, code: "wrong", message: "Secondary shares already exist: don't add them to the post-money share count." }, { value: 0.15, code: "wrong", message: "Ownership is shares owned ÷ post-money shares, not dollars ÷ post-money value." }], worked: "Price = $400M ÷ 100M = $4.00. Primary: $20M ÷ $4.00 = 5.0M new shares. Secondary: $40M ÷ $3.40 = 11.76M existing shares. Post-money shares = 105M. Ownership = 16.76 ÷ 105 = 16.0%.", hints: ["Round price = pre-money ÷ shares.", "Secondary shares are bought at 85% of the round price and already exist.", "(5.0 + 11.76) ÷ 105."] },
    burn: { kind: "numeric", answer: 1.125, tolerance: { abs: 0.01 }, mistakes: [{ value: 1.35, code: "wrong", message: "Divide by net new ARR ($10M), not new-logo ARR alone." }, { value: 0.839286, code: "stale", message: "That uses management's 22% expansion. Use 12%." }], worked: "Year 1: ARR grows from $40M to $50M, so net new ARR is $10M. Burn = average ARR $45M × 25% = $11.25M. Burn multiple = 11.25 ÷ 10 = 1.13x.", hints: ["Net new ARR = ending − opening.", "Burn = −FCF in year 1.", "11.25 ÷ 10."] },
    predict: { kind: "prediction", answer: 1.259003, tolerance: { abs: 0.25 }, worked: "With 12% churn, ARR reaches about $89M by year 5 instead of $101M, and 5x instead of 7x cuts the exit value further. Ridgeline's $60M returns about $76M: 1.26x. The preference only protects the $20M of primary.", hints: ["Higher churn compounds every year.", "Only the primary dollars carry a preference.", "Around 1.3x."] },
    terms: { kind: "terms", worked: "About $300M pre-money with $28–30M of primary and $30–32M of secondary: minimum cash ≈ $7–9M after the Halvorsen loss and IRR ≈ 18.2–18.4%. At $400M, or with only $20M of primary, the deal fails a test.", grade: mandateGrader(beaconAnalytics.tests, { passDecisions: ["none"], bonus: (ctx) => ((ctx.inputs.primary ?? 0) >= (ctx.inputs.secondary ?? 0) * 0.85 ? { points: 0.05, note: "You put enough of the round into the company." } : null) }), hints: ["Underwrite expansion at 12%, then apply the Halvorsen loss.", "Secondary dollars never reach the company's bank account.", "About $300M pre with $28–30M primary."] },
    eventCash: { kind: "numeric", answer: -0.93975, tolerance: { abs: 0.05 }, mistakes: [{ value: 9.0725, code: "stale", message: "That's before the Halvorsen loss. Use the 'After event' scenario." }, { value: 39.06025, code: "wrong", message: "Secondary dollars go to the sellers, not the company." }], worked: "Costs stay on plan while $4M of ARR disappears, so each year's FCF is about $4M lower. Cash bottoms out at about −$0.9M in year 3: the company can't fund its plan on $20M of primary.", hints: ["Open the 'After event' scenario on the banker's terms.", "Read the minimum cash metric.", "Slightly negative."] },
    revised: { kind: "choice", correct: ["shift"], feedback: { same: "On the banker's split the company runs out of cash in year 3. That isn't a growth investment, it's a liquidity event for sellers.", more: "More secondary sends more cash out of the company, not in.", walk: "Defensible only if the banker won't move. The rest of the base is healthy; fix the split." }, worked: "Move about $8–10M from secondary to primary and cut the price to about $300M. The company keeps $7–9M of cash at the low point and Ridgeline's IRR stays above 18%.", hints: ["Which dollars reach the company?", "Does the plan still self-fund?", "Shift to primary and re-price."] },
    defend: { kind: "text", sample: "We invest $60M at $300M pre-money: $30M primary, $30M secondary. I underwrote 100% net retention, not 110%: the deck counts $3.0M of new subsidiary contracts as expansion. After Halvorsen cut $4M, net retention is 90% this year, and with costs on plan the banker's $20M primary would leave the company at −$0.9M in year 3. With $30M primary, cash stays above $9M and our IRR is 18.2%, 2.3x. Founders sell, but each keeps at least 60% of their shares, with a lock-up to exit.", worked: "Self-assessed against the rubric.", hints: ["Lead with price and split.", "Explain the retention and the cash test.", "Give the stress IRR and a condition."] },
  },
  diligence: {
    halvorsen: { id: "halvorsen", kind: "risk", response: "Management: 'Halvorsen's procurement wants 30% savings. We expect to keep the business at a modest discount.'", why: "Management expects a small discount; the customer is asking for consolidation. Underwrite the risk." },
    cohorts: { id: "cohorts", kind: "data", response: "Cohort data: 2022 and 2023 cohorts retain 97% and 101% of their year-1 ARR after two years, excluding subsidiary contracts.", why: "Confirms net retention near 100%, not 110%." },
    secondaryUse: { id: "secondaryUse", kind: "data", response: "The CEO and CTO would sell 40% of their shares; two seed funds want out entirely.", why: "Founders selling 40% before a step-up is a signal worth pricing, and a lock-up worth asking for." },
    costs: { id: "costs", kind: "risk", response: "The CFO: 'The 2026 hiring plan is committed; we could slow 2027 hiring by about $3M if needed.'", why: "Costs don't flex quickly: lost revenue hits cash directly." },
    pipeline: { id: "pipeline", kind: "data", response: "$6.5M of the $10M new-logo plan is in late-stage pipeline.", why: "The new-logo plan is reasonable; retention is the swing factor." },
    pricing: { id: "pricing", kind: "data", response: "A 7% list-price increase in January 2026 applied to renewals.", why: "Some 2026 expansion is price, not usage, and may face pushback." },
    audit: { id: "audit", kind: "unavailable", response: "Beacon's first audit covers FY2025 and won't be complete until August 2026.", why: "ARR isn't yet reconciled to audited revenue: ask for a quality-of-revenue review." },
  },
  topDiligence: ["halvorsen", "costs", "cohorts"],
  discrepancy: { title: "'110% net retention' counts new subsidiary contracts as expansion", resolution: "Net retention excluding new contracts is 100%, and gross retention 88%. At 100% NRR the $400M price earns only 14% and, once Halvorsen shrinks, the company's cash runs out on $20M of primary. Re-price to about $300M and move dollars to primary.", exhibit: "bridge" },
  adjustments: { subs: "Not supported: subsidiaries sign separate contracts with new buyers and are new logos in Beacon's own CRM." },
  negotiate: negotiator([
    { when: (t) => (t.preMoney ?? 400) < 300, outcome: "reject", message: "Below $300M the founders would rather wait a year. That's our floor.", why: "The banker's floor is $300M pre-money." },
    { when: (t) => (t.secondary ?? 40) < 25, outcome: "counter", message: "The seed funds have to get out. We need at least $25M of secondary.", counter: (t) => ({ ...t, secondary: 25 }), why: "Sellers need at least $25M of liquidity." },
    { when: (t) => (t.preMoney ?? 400) > 360, outcome: "accept", message: "Happy to sign at that price.", why: "Above the banker's target." },
    { when: (t) => (t.primary ?? 20) + (t.secondary ?? 40) > 65, outcome: "counter", message: "The founders want to keep control: the round is capped at $65M.", counter: (t) => ({ ...t, secondary: Math.max(25, 65 - (t.primary ?? 20)) }), why: "Total round capped at $65M." },
  ], "Agreed. We'll paper it this week.", "Within the banker's limits: at least $300M pre and $25M of secondary."),
  event: BEACON_EVENT,
  challenges: [
    metricChallenge({ id: "cash", persona: "skeptic", when: () => true, metric: "selfFunding", which: "stress", unit: "usd_m", tol: { abs: 0.1 }, prompt: () => "After the Halvorsen loss, what is the company's lowest cash balance on your terms?", guide: (c) => `$${fmt(c.metric("selfFunding", "stress"), "usd_m")}M, against Ridgeline's $5M floor.` }),
    metricChallenge({ id: "irr", persona: "partner", when: () => true, metric: "irr", which: "stress", unit: "pct", tol: { abs: 0.003 }, prompt: () => "What gross IRR does your frozen deal earn after the Halvorsen loss?", guide: (c) => `${fmt(c.metric("irr", "stress"), "pct")} against an 18% hurdle.` }),
    textChallenge({ id: "subs", persona: "skeptic", when: (c) => (c.adjustments.subs ?? "accept") === "accept", prompt: "You used 110% net retention. What's in it?", guide: "$3.0M of new subsidiary contracts with new buyers: new logos. Net retention is 100%." }),
    textChallenge({ id: "secondary", persona: "platform", when: () => true, prompt: "Why should the founders accept less liquidity?", guide: "Because the company needs the cash to reach profitability, and their remaining shares are worth more if it does. Offer a later secondary window." }),
  ],
  fallbackChallenges: [
    { id: "grr", persona: "skeptic", prompt: "After the Halvorsen loss, what is year-1 gross revenue retention?", answer: { value: 0.78, unit: "pct", tolerance: { abs: 0.005 } }, guide: "(40 − 3.2 − 1.6 − 4) ÷ 40 = 78%." },
    { id: "pref", persona: "partner", prompt: "Why does the 1x preference not protect the secondary dollars?", guide: "The secondary buys existing common shares. Only the new primary shares carry the preference." },
  ],
  interview: [
    { q: "What is the difference between gross and net revenue retention?", a: "Gross retention is opening ARR less churn and contraction, over opening. Net retention adds expansion from the same customers. Neither includes new logos." },
    { q: "What is the difference between primary and secondary capital?", a: "Primary buys new shares and the cash goes to the company. Secondary buys existing shares from holders, so the cash goes to the sellers and the company's balance sheet doesn't change." },
    { q: "What is a burn multiple?", a: "Cash burned divided by net new ARR. It measures how much cash it costs to add a dollar of recurring revenue; below 1x is efficient." },
    { q: "Why do growth investors care about self-funding?", a: "A company that can reach profitability on the cash it has doesn't need another round on someone else's terms. Running out of cash forces dilution or a down round." },
    { q: "How does a minority growth investor protect itself?", a: "Price, a preference on primary dollars, information and consent rights, and conditions such as founder lock-ups and a use-of-proceeds plan." },
  ],
  defensible: [
    { decision: "Invest about $60M at ~$300M pre with ~$30M primary", when: "IRR ≥ 18% and minimum cash ≥ $5M after the Halvorsen loss." },
    { decision: "Pass", when: "If the banker won't move below $360M or won't put more of the round into the company." },
  ],
  drills: {},
  fixtures: [
    { label: "FY2025 NRR excluding subsidiaries", value: 1, unit: "pct" },
    { label: "Year-1 NRR at 12% expansion", value: 1, unit: "pct", check: { scenario: "base", metric: "nrr", set: { expansionPct: 0.12 }, tol: 1e-9 } },
    { label: "Year-1 NRR on management's view", value: 1.1, unit: "pct", check: { scenario: "base", metric: "nrr", set: { expansionPct: 0.22 }, tol: 1e-9 } },
    { label: "Ownership on the banker's terms", value: (5 + 40 / 3.4) / 105, unit: "pct", check: { scenario: "base", metric: "ownership", set: { expansionPct: 0.12 }, tol: 1e-9 } },
    { label: "Year-1 burn multiple", value: 1.125, unit: "x", check: { scenario: "base", metric: "cashEfficiency", set: { expansionPct: 0.12 }, tol: 1e-9 } },
    { label: "Minimum cash, banker's terms", value: 9.0725, unit: "usd_m", check: { scenario: "base", metric: "selfFunding", set: { expansionPct: 0.12 }, tol: 1e-6 } },
    { label: "IRR, banker's terms, 12% expansion", value: 0.1434224, unit: "pct", check: { scenario: "base", metric: "irr", set: { expansionPct: 0.12 }, tol: 1e-6 } },
    { label: "IRR, banker's terms, management view", value: 0.2147638, unit: "pct", check: { scenario: "base", metric: "irr", set: { expansionPct: 0.22 }, tol: 1e-6 } },
    { label: "Downside MOIC, banker's terms", value: 1.2590028, unit: "x", check: { scenario: "downside", metric: "moic", set: { expansionPct: 0.12 }, tol: 1e-6 } },
    { label: "Minimum cash after Halvorsen, banker's terms", value: -0.93975, unit: "usd_m", check: { scenario: "event", metric: "selfFunding", tol: 1e-6 } },
    { label: "IRR after Halvorsen at $300M, 30/30", value: 0.1816046, unit: "pct", check: { scenario: "event", metric: "irr", set: { preMoney: 300, primary: 30, secondary: 30 }, tol: 1e-6 } },
    { label: "Minimum cash after Halvorsen at $300M, 30/30", value: 9.06025, unit: "usd_m", check: { scenario: "event", metric: "selfFunding", set: { preMoney: 300, primary: 30, secondary: 30 }, tol: 1e-6 } },
  ],
};
