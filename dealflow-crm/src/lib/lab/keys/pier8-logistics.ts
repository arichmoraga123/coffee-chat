import type { CaseKey } from "../types";
import { mx, pct } from "../format";
import { pier8Logistics } from "../cases/pier8-logistics";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const PIER8_EVENT: CaseKey["event"] = {
  id: "harbor-notice",
  date: "2026-05-05",
  title: "Harbor Freight's notice",
  body:
    "From Harbor Freight Systems' real estate team to the seller, copied to bidders, 5 May 2026:\n\nWe will not exercise our renewal option for Building A and will vacate at expiry in January 2027.\n\nCorbin Industrial now expects a full year to re-lease the building, with $6.00/SF of tenant improvements for a new user.",
  changes: { downtime: 12, tiPerSize: 6 },
  changeNotes: ["Building A is vacant for all of Year 2.", "Tenant improvements rise to $6.00/SF."],
  question: "The vacancy is now certain. What price and loan survive a year with 44% of the park empty?",
  paths: [
    { id: "both", label: "Re-bid about $54M at 45% LTV", consequence: "About 12.7% levered, minimum DSCR 1.26x in the vacancy year: at the seller's floor." },
    { id: "hold", label: "Hold $58M at 60% LTV", consequence: "Minimum DSCR 0.88x in Year 2: the covenant breaks and cash is swept; IRR about 11.2%." },
    { id: "pass", label: "Pass", consequence: "Disciplined if the seller won't accept about $54M." },
  ],
};

export const pier8LogisticsKey: CaseKey = {
  caseId: "pier8-logistics",
  checkpoints: {
    downPick: { kind: "choice", correct: ["6"], feedback: { "0": "The only support is the broker's 'strong interest'; Harbor is building an inland facility.", "12": "That's the outcome if Harbor leaves. Underwriting expects a probability-weighted case and stresses the 12 months separately.", "2": "Free rent is a concession to a new tenant; downtime is the time with no tenant at all." }, worked: "Expected downtime = 50% × 12 months = 6 months, plus 2 months of free rent for a new tenant. Stress the full 12 months.", hints: ["Read the leasing study.", "Multiply the probability of leaving by the downtime if it does.", "50% × 12 = 6 months."] },
    evidence: { kind: "evidence", required: ["leasing:prob"], alternatives: [["leasing:expected"]], accepted: ["leasing:prob", "leasing:expected", "leasing:down", "om:renew"], worked: "Corbin puts renewal at 50% because Harbor is consolidating into a new inland facility.", hints: ["The broker's memo has an opinion; the leasing study has evidence.", "Look at Exhibit 3.", "Pin the renewal probability."] },
    mtm: { kind: "numeric", answer: 0.5, tolerance: { abs: 0.005 }, mistakes: [{ value: 0.65, code: "wrong", message: "That uses all 450,000 SF at a mix of rents. Only Building A rolls." }, { value: 2.5, code: "unit", message: "That's per square foot: multiply by 200,000 SF." }], worked: "200,000 SF × ($9.50 − $7.00) = $0.50M a year of upside, if the space is leased.", hints: ["Only Building A rolls during the hold.", "Rent gap × square feet.", "200,000 × 2.50 = $0.50M."] },
    lost: { kind: "numeric", answer: 0.2 * 9.785 * 8 / 12, tolerance: { abs: 0.01 }, mistakes: [{ value: 0.978, code: "wrong", message: "That's downtime only. Add 2 months of free rent." }, { value: 1.2667, code: "stale", message: "Use Year 2 market rent: $9.50 grown 3% is $9.785." }], worked: "200,000 × $9.785 × 8/12 = $1.30M of Year 2 rent: about 40% of Year 1 NOI.", hints: ["Year 2 market rent is $9.50 × 1.03.", "8 of 12 months earn nothing.", "0.2M SF × 9.785 × 8/12 ≈ $1.30M."] },
    predict: { kind: "prediction", answer: 0.02671, tolerance: { abs: 0.03 }, worked: "Nine months empty, slow rent growth and a wider exit cap: about 2.7% levered.", hints: ["Year 2 cash flow turns negative after TI.", "Sale value falls about 20% at a 6.75% cap.", "Low single digits."] },
    terms: { kind: "terms", worked: "Bid about $54–55M at 45–50% LTV. Before the notice that earns 13%+ with a 1.5x+ minimum DSCR; after it, $54M at 45% earns about 12.7% with a 1.26x vacancy-year DSCR. The seller's floor is $54M.", grade: mandateGrader(pier8Logistics.tests, { passDecisions: ["pass"], bonus: (ctx) => ((ctx.inputs.downtime ?? 0) >= 6 - 1e-9 ? { points: 0.05, note: "You underwrote downtime on Building A." } : null) }), hints: ["Reject the renewal assumption first.", "Then stress the full 12-month vacancy: the solver shows the most leverage the covenant allows.", "About $54–55M at about 45% LTV."] },
    eventDscr: { kind: "numeric", answer: 0.879695, tolerance: { abs: 0.01 }, mistakes: [{ value: 1.53973, code: "stale", message: "That's Year 1. The covenant is tested every year; Year 2 is the vacancy." }, { value: 1.195919, code: "stale", message: "That's before the notice." }], worked: "Year 2 NOI falls to about $1.76M against $2.00M of interest: 0.88x. The covenant breaks.", hints: ["Use the 'After event' scenario at $58M and 60%.", "Read minimum DSCR.", "About 0.88x."] },
    revised: { kind: "choice", correct: ["both", "pass"], feedback: { hold: "At 0.88x the lender sweeps cash for the vacancy year and may call a default.", more: "More debt makes the vacancy-year coverage worse." }, worked: "Lower the leverage so Year 2 NOI covers 1.10x of debt service (about 48% LTV or less) and lower the price so the IRR still clears 12%: about $54M at 45%. Or pass.", hints: ["Which year tests the covenant?", "Use the leverage solver on the 'After event' scenario.", "Lower price and leverage, or pass."] },
    defend: { kind: "text", sample: "Bid $54M at 45% LTV. Building A (44% of the park) rolls in Year 2, and Harbor is leaving: a full year empty, then $6/SF of TI. The upside is real, $0.50M a year of mark-to-market, but the loan has to survive the vacancy year: at 60% LTV minimum DSCR is 0.88x against a 1.10x covenant. At 45% the vacancy year covers 1.26x and we earn about 12.7%. I walk away above $55M, or if comparable buildings take more than 12 months to lease.", worked: "Self-assessed against the rubric.", hints: ["State price and leverage.", "Give the vacancy-year DSCR.", "Name the walk-away."] },
  },
  diligence: {
    harbor: { id: "harbor", kind: "risk", response: "Harbor's real estate director says the inland facility opens in late 2026; a short-term extension 'might be possible' for part of the space.", why: "A renewal of the whole building is unlikely." },
    estoppel: { id: "estoppel", kind: "data", response: "Harbor will sign an estoppel; it confirms the lease ends in January 2027 with one five-year renewal option at 95% of market.", why: "Confirms terms; the option is Harbor's choice, not yours." },
    comps: { id: "comps", kind: "data", response: "Four similar buildings leased in the last year at $9.25–9.75/SF after 7–14 months vacant, with $3–6/SF of TI.", why: "Supports the market rent and the downtime." },
    roof: { id: "roof", kind: "data", response: "The roof has eight years of life; dock doors need about $0.2M of repairs, already in the reserve.", why: "No large capital surprise." },
    taxes: { id: "taxes", kind: "data", response: "Reassessment adds about $0.05M a year, recovered from tenants under triple-net leases.", why: "Mostly passed through." },
    credit: { id: "credit", kind: "data", response: "Coastline Parts is a subsidiary of a rated parts distributor (BBB).", why: "The long-term income is solid." },
    zoning: { id: "zoning", kind: "unavailable", response: "The city won't comment on a split until a permit application is filed.", why: "A two-tenant plan is unconfirmed." },
  },
  topDiligence: ["harbor", "comps", "estoppel"],
  discrepancy: { title: "'Mark-to-market upside' that assumes the largest tenant renews for free", resolution: "The memo assumes Harbor renews at market with no downtime, but Harbor is building its own facility (50% renewal odds). Underwrite 6 months of expected downtime, 2 months free and $4/SF of TI; stress 12 months. The upside is real only after a vacancy year that the loan must survive.", exhibit: "leasing" },
  adjustments: { renewal: "Not supported: only the broker's 'strong interest'; Harbor is consolidating elsewhere." },
  negotiate: negotiator([
    { when: (t) => (t.price ?? 58) < 54, outcome: "reject", message: "The seller won't sell below $54M.", counter: (t) => ({ ...t, price: 54 }), why: "Seller's floor is $54M." },
    { when: (t, h) => (t.price ?? 58) < 56 && h.length === 0, outcome: "counter", message: "We have another bid at $57M. Can you get to $56M?", counter: (t) => ({ ...t, price: 56 }), why: "Brokers test for a higher price." },
  ], "The seller accepts your bid; we'll send the purchase agreement.", "At or above the seller's $54M floor."),
  event: PIER8_EVENT,
  challenges: [
    metricChallenge({ id: "dscr", persona: "capital", when: () => true, metric: "minDscr", which: "stress", unit: "x", tol: { abs: 0.01 }, prompt: () => "After Harbor's notice, what is the lowest DSCR on your frozen loan?", guide: (c) => `${mx(c.metric("minDscr", "stress"))} on your terms; the covenant is 1.10x.` }),
    metricChallenge({ id: "irr", persona: "ic", when: () => true, metric: "levIrr", which: "stress", unit: "pct", tol: { abs: 0.0025 }, prompt: () => "After the notice, what levered IRR do you earn on your terms?", guide: (c) => `${pct(c.metric("levIrr", "stress"))} against a 12% target.` }),
    textChallenge({ id: "renewal", persona: "am", when: (c) => (c.adjustments.renewal ?? "accept") === "accept", prompt: "Your model has Harbor renewing with no downtime. What did Harbor tell you?", guide: "Nothing directly: the broker reports 'interest', and Harbor is opening its own facility. Underwrite 6 months expected and stress 12." }),
    textChallenge({ id: "plan", persona: "am", when: () => true, prompt: "What's your leasing plan for Building A?", guide: "Market it a year before expiry, price at about $9.50 with 2 months free, budget $4–6/SF of TI, and consider a split for two tenants if zoning allows." }),
  ],
  fallbackChallenges: [
    { id: "covenant", persona: "capital", prompt: "At 60% LTV and 5.75% interest-only, how much Year 2 NOI does the 1.10x covenant require?", answer: { value: 2.2011, unit: "usd_m", tolerance: { abs: 0.02 } }, guide: "Debt service = $34.8M × 5.75% = $2.00M; × 1.10 = $2.20M of NOI." },
    { id: "yield", persona: "ic", prompt: "Why is a 5.3% going-in cap misleading here?", guide: "It assumes the in-place NOI continues. 44% of the rent expires in Year 2, so the 'yield' depends on releasing." },
  ],
  interview: [
    { q: "What is downtime and why does it matter?", a: "Months a space earns no rent between tenants. It falls straight to NOI and can break debt covenants." },
    { q: "What is mark-to-market?", a: "The difference between in-place rent and current market rent. It's upside only if the space is re-leased at market." },
    { q: "Why do lenders test DSCR every year?", a: "Because coverage can fail later, when a lease rolls or rates reset, not just at closing." },
    { q: "How do TI and leasing commissions affect returns?", a: "They are capital costs paid when a space is leased: below NOI, but real cash out of equity." },
    { q: "How should you underwrite an uncertain renewal?", a: "Use probability-weighted downtime in the base case and stress the full vacancy for financing." },
  ],
  defensible: [
    { decision: "Bid about $54–55M at about 45% LTV", when: "Clears 12% and a 1.10x minimum DSCR even with a 12-month vacancy." },
    { decision: "Pass", when: "If the seller holds above about $55M." },
    { decision: "Bid at guidance with 60% LTV", when: "Not defensible: about 11.9% with expected downtime, and the covenant breaks if Harbor leaves." },
  ],
  drills: { mtm: "cap_rate", lost: "dscr", eventDscr: "dscr", predict: "irr" },
  fixtures: [
    { label: "Going-in cap at guidance", value: 3.081 / 58, unit: "pct", check: { scenario: "base", metric: "goingIn", tol: 1e-5 } },
    { label: "Levered IRR with 6 months downtime", value: 0.119392, unit: "pct", check: { scenario: "base", metric: "levIrr", set: { downtime: 6 }, tol: 1e-5 } },
    { label: "Levered IRR on the broker's renewal", value: 0.126782, unit: "pct", check: { scenario: "base", metric: "levIrr", tol: 1e-5 } },
    { label: "Minimum DSCR with 6 months downtime", value: 1.195919, unit: "x", check: { scenario: "base", metric: "minDscr", set: { downtime: 6 }, tol: 1e-5 } },
    { label: "Downside levered IRR", value: 0.02671, unit: "pct", check: { scenario: "downside", metric: "levIrr", tol: 1e-5 } },
    { label: "Event minimum DSCR at $58M / 60%", value: 0.879695, unit: "x", check: { scenario: "event", metric: "minDscr", tol: 1e-5 } },
    { label: "Event levered IRR at $58M / 60%", value: 0.111536, unit: "pct", check: { scenario: "event", metric: "levIrr", tol: 1e-5 } },
    { label: "Event at $54M / 45%: IRR", value: 0.126957, unit: "pct", check: { scenario: "event", metric: "levIrr", set: { price: 54, ltv: 0.45 }, tol: 1e-5 } },
    { label: "Event at $54M / 45%: minimum DSCR", value: 1.25981, unit: "x", check: { scenario: "event", metric: "minDscr", set: { price: 54, ltv: 0.45 }, tol: 1e-5 } },
    { label: "Year 2 rent lost (6 months + 2 free)", value: 0.2 * 9.785 * 8 / 12, unit: "usd_m" },
  ],
};
