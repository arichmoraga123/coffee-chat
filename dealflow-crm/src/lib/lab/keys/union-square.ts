import type { CaseKey } from "../types";
import { n, pct } from "../format";
import { unionSquare } from "../cases/union-square";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const UNION_SQUARE_EVENT: CaseKey["event"] = {
  id: "takeout-ltv",
  date: "2026-09-29",
  title: "Takeout lending update",
  body:
    "From Ardent's capital-markets desk, 29 September 2026:\n\nTwo of the three life companies that refinance stabilized office buildings have cut maximum loan-to-value from 55% to 50%. Debt-yield requirements are unchanged. We'd underwrite any Year 3 takeout at 50%.",
  changes: { refiLtv: 0.5 },
  changeNotes: ["Takeout lenders now lend 50% of value, not 55%."],
  question: "The takeout loan will be about 9% smaller. How much bridge debt can the deal carry now?",
  paths: [
    { id: "lower", label: "Approve at 55% LTV", consequence: "No refinancing gap even at 50% takeout; LP IRR about 10.8%." },
    { id: "call", label: "Keep 65% and reserve an LP capital call", consequence: "A $5.7M gap at maturity: you fund 90% of it, or the GP sells into a weak market." },
    { id: "decline", label: "Decline", consequence: "Defensible if Halden won't lower leverage." },
  ],
};

export const unionSquareKey: CaseKey = {
  caseId: "union-square",
  checkpoints: {
    freePick: { kind: "choice", correct: ["10"], feedback: { "4": "Nothing supports 4 months: every comparable 10-year lease gave 10–11.", "8": "8 months was a 7-year lease; longer leases get more free rent.", "0": "Free rent is lost income in the lease year and reduces the NOI the refinancing is sized on." }, worked: "Use the market average for 10-year deals: 10 months.", hints: ["Compare Halden's plan with Exhibit 3.", "Use deals with the same lease term.", "10 months."] },
    evidence: { kind: "evidence", required: ["comps:avg"], alternatives: [["comps:c1", "comps:c2"]], accepted: ["comps:avg", "comps:c1", "comps:c2", "comps:c3", "memo:free"], worked: "Comparable 10-year leases gave 10–11 months of free rent against Halden's 4.", hints: ["The evidence is in Exhibit 3.", "Look at the 10-year deals.", "Pin the average row."] },
    ti: { kind: "numeric", answer: 6.4, tolerance: { abs: 0.05 }, mistakes: [{ value: 16, code: "wrong", message: "Only the 80,000 vacant SF needs TI." }, { value: 1.6, code: "wrong", message: "That's one floor: four floors are vacant." }], worked: "80,000 SF × $80 = $6.4M, funded by equity as floors lease.", hints: ["Four floors of 20,000 SF are vacant.", "TI per SF × vacant SF.", "80,000 × 80 = $6.4M."] },
    gapCalc: { kind: "numeric", answer: 44.2 - (5.769 / 0.075) * 0.55, tolerance: { abs: 0.03 }, mistakes: [{ value: 0, code: "wrong", message: "Value = $76.9M; 55% of that is $42.3M, less than $44.2M." }, { value: 5.739, code: "stale", message: "That uses 50%. Today's takeout is 55%." }], worked: "Value = $5.769M ÷ 7.5% = $76.9M. Takeout = 55% × $76.9M = $42.3M. Gap = $44.2M − $42.3M = $1.89M.", hints: ["Value = NOI ÷ cap rate.", "Takeout = 55% of value.", "44.2 − 42.31 ≈ $1.89M."] },
    split: { kind: "numeric", answer: 7.2, tolerance: { abs: 0.05 }, mistakes: [{ value: 9, code: "wrong", message: "That ignores the promote: the GP takes 20% first." }, { value: 8, code: "wrong", message: "80% goes to all equity pro rata, and the LP owns 90% of it." }], worked: "The GP takes 20% ($2.0M) as promote; the remaining $8.0M is split 90/10: you get $7.2M. The GP gets $2.8M on 10% of the equity.", hints: ["Promote comes off the top above the pref.", "Split the rest by equity share.", "0.8 × 0.9 × 10 = $7.2M."] },
    predict: { kind: "prediction", answer: 0.060083, tolerance: { abs: 0.03 }, worked: "With flat rents and an 8.0% exit cap, the project earns about 6%: below the 8% pref, so the GP earns no promote and your net IRR equals the project IRR.", hints: ["Does the project clear the 8% pref?", "If not, there is no promote.", "About 6%."] },
    terms: { kind: "terms", worked: "Approve at 55% LTV, ideally with a 15% promote: no refinancing gap even at a 50% takeout, and about 11.0% net to the LP. At 60% LTV the deal refinances today but not after the lender update.", grade: mandateGrader(unionSquare.tests, { passDecisions: ["decline"], bonus: (ctx) => ((ctx.inputs.freeMonths ?? 4) >= 10 - 1e-9 ? { points: 0.05, note: "You underwrote market free rent." } : null) }), hints: ["Reject Halden's free-rent assumption first.", "Use the leverage solver for the Year 3 refinancing.", "About 55–60% LTV; push the promote toward 15%."] },
    eventGap: { kind: "numeric", answer: 5.738116, tolerance: { abs: 0.03 }, mistakes: [{ value: 1.891927, code: "stale", message: "That's at a 55% takeout. Use the 'After event' scenario." }], worked: "Takeout = 50% × $76.9M = $38.5M against a $44.2M balance: a $5.74M gap.", hints: ["Open the 'After event' scenario at 65% LTV.", "Read the refinancing gap.", "About $5.7M."] },
    revised: { kind: "choice", correct: ["lower", "decline"], feedback: { same: "Hope isn't a refinancing plan: the gap is $5.7M at 65%.", call: "A planned capital call means you fund 90% of a shortfall in a weak market; the mandate requires no gap." }, worked: "Cut bridge leverage to about 55% (the solver gives 56.6%) so the takeout covers the balance, or decline.", hints: ["Run the leverage solver on the 'After event' scenario.", "What does the mandate say about the refinancing?", "Lower leverage or decline."] },
    defend: { kind: "text", sample: "Approve at 55% LTV with a 15% promote over an 8% pref. Halden's 4 months of free rent is off-market; 10-year comps gave 10–11, so Year 4 NOI is $5.77M, not $6.25M. At 65% LTV the Year 3 takeout fell $1.9M short even before lenders cut to 50%; now it would be $5.7M. At 55% there's no gap and we earn about 11.0% net. I decline if Halden insists on more than 57% leverage or if floor 9 isn't leased by Year 2.", worked: "Self-assessed against the rubric.", hints: ["Start with leverage and economics.", "Quantify the refinancing.", "Name the decline condition."] },
  },
  diligence: {
    pipeline: { id: "pipeline", kind: "data", response: "Two tenants are touring floor 8; both asked for 11–12 months free and $85/SF of TI.", why: "Live negotiations confirm market concessions." },
    lenders: { id: "lenders", kind: "risk", response: "Takeout quotes for stabilized office: 50–55% LTV, 10% debt yield, and lenders want two years of leased-up history.", why: "Refinancing capacity is tight and getting tighter." },
    gp: { id: "gp", kind: "data", response: "Halden's last three lease-ups each took 6–12 months longer than plan; two needed extra equity.", why: "The sponsor is optimistic on timing." },
    tenants: { id: "tenants", kind: "data", response: "One in-place tenant (20,000 SF) can terminate in 2029 with a fee of six months' rent.", why: "A second leasing risk after the hold's midpoint." },
    capex: { id: "capex", kind: "data", response: "The lobby and elevators need about $1.5M to compete; Halden's plan includes it in TI.", why: "Check the TI budget covers it." },
    keyman: { id: "keyman", kind: "data", response: "Two Halden principals run the deal; a key-person clause would let the LP replace the GP.", why: "Governance protection." },
    market: { id: "market", kind: "unavailable", response: "The leasing broker won't share sublease inventory without a paid engagement.", why: "An open question about competing supply." },
  },
  topDiligence: ["pipeline", "lenders", "gp"],
  discrepancy: { title: "A lease-up plan that refinances only if tenants take 4 months of free rent instead of 10", resolution: "Market 10-year deals give about 10 months free. On that basis Year 4 NOI is $5.77M, worth $76.9M at 7.5%; a 55% takeout ($42.3M) can't repay a $44.2M bridge loan. Leverage must fall to about 60% (55% after lenders cut to 50%).", exhibit: "comps" },
  adjustments: { gpFree: "Not supported: comparable 10-year leases gave 10–11 months." },
  negotiate: negotiator([
    { when: (t) => (t.ltv ?? 0.65) < 0.55, outcome: "reject", message: "Below 55% leverage our returns don't work. We'd rather find another LP.", counter: (t) => ({ ...t, ltv: 0.55 }), why: "GP's floor is 55% LTV." },
    { when: (t) => (t.promote ?? 0.2) < 0.15, outcome: "counter", message: "We can go to a 15% promote, not lower.", counter: (t) => ({ ...t, promote: 0.15 }), why: "GP's floor is a 15% promote." },
    { when: (t) => (t.prefRate ?? 0.08) > 0.09, outcome: "counter", message: "A pref above 9% isn't market.", counter: (t) => ({ ...t, prefRate: 0.08 }), why: "GP's cap is a 9% preferred return." },
    { when: (t, h) => (t.ltv ?? 0.65) < 0.6 && (t.promote ?? 0.2) < 0.2 && h.length === 0, outcome: "counter", message: "Lower leverage and a lower promote? Pick one: 55% with a 20% promote, or 60% with 15%.", counter: (t) => ({ ...t, promote: 0.2 }), why: "The GP trades leverage against promote." },
  ], "Halden accepts. Counsel will update the joint-venture agreement.", "Within Halden's limits: LTV ≥ 55%, promote ≥ 15%, pref ≤ 9%."),
  event: UNION_SQUARE_EVENT,
  challenges: [
    metricChallenge({ id: "gap", persona: "capital", when: () => true, metric: "refiGap", which: "stress", unit: "usd_m", tol: { abs: 0.05 }, prompt: () => "After the lender update, what is the refinancing gap on your frozen terms?", guide: (c) => `$${n(c.metric("refiGap", "stress"))}M on your terms; the mandate needs zero.` }),
    metricChallenge({ id: "lp", persona: "ic", when: () => true, metric: "lpIrr", which: "stress", unit: "pct", tol: { abs: 0.0025 }, prompt: () => "What net IRR does the LP earn on your terms?", guide: (c) => `${pct(c.metric("lpIrr", "stress"))} after the promote, against a 10% target.` }),
    textChallenge({ id: "free", persona: "am", when: (c) => (c.adjustments.gpFree ?? "accept") === "accept", prompt: "Your model gives tenants 4 months free. Which tenant has agreed to that?", guide: "None: the two tenants touring floor 8 asked for 11–12 months. Underwrite 10." }),
    textChallenge({ id: "gov", persona: "ic", when: () => true, prompt: "What protections do you want in the joint-venture agreement if the lease-up falls behind?", guide: "Major-decision rights over refinancing and leverage, a key-person clause, and the right to replace the GP if the plan misses by a set margin." }),
  ],
  fallbackChallenges: [
    { id: "promoteValue", persona: "ic", prompt: "At 60% LTV, how much does cutting the promote from 20% to 15% add to the LP's IRR?", answer: { value: 0.0019, unit: "pct", tolerance: { abs: 0.001 } }, guide: "About 0.2 percentage points (11.15% → 11.34%): the promote only applies above the 8% pref." },
    { id: "pref", persona: "capital", prompt: "Why does a preferred return protect the LP in a weak outcome?", guide: "The GP earns no promote until the LP has its capital back plus the pref; in the downside (about 6%) the GP earns only on its 10% co-invest." },
  ],
  interview: [
    { q: "What's a lease-up deal, and what's the main risk?", a: "Buying a partly vacant building to lease it. The risks are how long it takes and what concessions it costs, and whether the debt can be refinanced before leasing is done." },
    { q: "How do free rent and TI affect value?", a: "Free rent lowers NOI in the lease year (and the effective rent); TI is capital spent to win the tenant. Both reduce cash to equity and can shrink refinancing capacity." },
    { q: "What is a refinancing gap?", a: "The loan balance at maturity minus what a new lender will lend, which is the smaller of LTV × value and NOI ÷ required debt yield. Equity must fund the gap." },
    { q: "How does a promote work?", a: "After LPs receive capital plus a preferred return, the GP takes a share of further profits (the promote) on top of its co-investment share." },
    { q: "Why do LPs negotiate leverage in a joint venture?", a: "Leverage raises the GP's promote potential but puts LP capital at risk at refinancing; LPs cap it to what the business plan can refinance." },
  ],
  defensible: [
    { decision: "Approve at about 55% LTV", when: "No refinancing gap even after lenders cut to 50%; LP net IRR about 10.8–11.0%." },
    { decision: "Decline", when: "If Halden won't go below about 57% leverage." },
    { decision: "Approve as proposed", when: "Not defensible: a $1.9M refinancing gap on market free rent, $5.7M after the lender update." },
  ],
  drills: { gapCalc: "loan_sizing", eventGap: "loan_sizing", split: "waterfall", predict: "irr", ti: "cap_rate" },
  fixtures: [
    { label: "LP IRR on market free rent, 65% LTV", value: 0.115331, unit: "pct", check: { scenario: "base", metric: "lpIrr", set: { freeMonths: 10 }, tol: 1e-5 } },
    { label: "Refinancing gap on market free rent", value: 1.891927, unit: "usd_m", check: { scenario: "base", metric: "refiGap", set: { freeMonths: 10 }, tol: 1e-5 } },
    { label: "Refinancing gap on Halden's free rent", value: 0, unit: "usd_m", check: { scenario: "base", metric: "refiGap", tol: 1e-9 } },
    { label: "Downside LP IRR", value: 0.060083, unit: "pct", check: { scenario: "downside", metric: "lpIrr", set: { freeMonths: 10 }, tol: 1e-5 } },
    { label: "Event refinancing gap at 65%", value: 5.738116, unit: "usd_m", check: { scenario: "event", metric: "refiGap", set: { freeMonths: 10 }, tol: 1e-5 } },
    { label: "Event refinancing gap at 60%", value: 2.338116, unit: "usd_m", check: { scenario: "event", metric: "refiGap", set: { freeMonths: 10, ltv: 0.6 }, tol: 1e-5 } },
    { label: "Event LP IRR at 55% with a 15% promote", value: 0.110053, unit: "pct", check: { scenario: "event", metric: "lpIrr", set: { freeMonths: 10, ltv: 0.55, promote: 0.15 }, tol: 1e-5 } },
    { label: "TI for four floors", value: 6.4, unit: "usd_m" },
    { label: "LP share of $10M above the pref", value: 7.2, unit: "usd_m" },
  ],
};
