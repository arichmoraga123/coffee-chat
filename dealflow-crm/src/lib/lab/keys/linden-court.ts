import type { CaseKey } from "../types";
import { mx, pct } from "../format";
import { lindenCourt } from "../cases/linden-court";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const LINDEN_EVENT: CaseKey["event"] = {
  id: "tax-insurance",
  date: "2026-05-18",
  title: "Insurance renewal and tax reassessment",
  body:
    "Two letters arrive during due diligence, 18 May 2026:\n\n1. The county assessor confirms the property will be reassessed at the sale price. At $27.0M, taxes rise by about $80,000 a year.\n2. The insurance broker's renewal quote is $40,000 a year higher than the current policy after a regional hail season.\n\nYour property manager's revised Year 1 operating budget, including the site staff, is $1.07M.",
  changes: { opex: 1.07 },
  changeNotes: ["Year 1 operating expenses rise to $1.07M (T-12 $0.95M including payroll, plus $0.08M of taxes and $0.04M of insurance)."],
  question: "Expenses rose $120,000 a year before you closed. How do you respond?",
  paths: [
    { id: "retrade", label: "Re-trade the price by the capitalized cost increase", consequence: "$0.12M ÷ a 5.0% cap ≈ $2.4M. At about $24.0M the plan earns 14.5% and Year 1 DSCR is 1.28x." },
    { id: "delever", label: "Keep the price and borrow less", consequence: "DSCR passes at a lower loan, but the levered IRR falls further: the problem is the price, not the loan." },
    { id: "hold", label: "Hold the bid and hope rents outrun costs", consequence: "At $27.0M the IRR falls to about 8.3% and Year 1 DSCR to 1.14x, below the lender's 1.20x." },
  ],
};

const T12_NOI = 1.281;
const IO_DS = 0.06 * 0.65 * 27;

export const lindenCourtKey: CaseKey = {
  caseId: "linden-court",
  checkpoints: {
    opex: { kind: "choice", correct: ["095"], feedback: { "083": "The affiliate that pays the site staff goes away at sale. A buyer must hire a manager and maintenance tech.", "071": "Management is a real cost to any owner, even one that self-manages.", "107": "Payroll is already inside the $0.95M T-12; adding it again double-counts." }, worked: "Underwrite the T-12 expenses including payroll: $0.83M + $0.12M = $0.95M. The pro forma's $0.83M only works for an owner whose affiliate pays the staff.", hints: ["Compare the two columns in Exhibit 2.", "One line is zero in the pro forma. Who will pay it after you buy?", "0.83 + 0.12 = 0.95."] },
    evidence: { kind: "evidence", required: ["t12:payroll"], alternatives: [["t12:fn0"]], accepted: ["t12:payroll", "t12:fn0", "t12:noi"], worked: "The payroll row (−$0.12M actual, $0 in the pro forma) or the footnote that the seller's affiliate pays the staff outside the property's books.", hints: ["The evidence is in Exhibit 2.", "Find the line where the T-12 and the pro forma disagree.", "Pin the payroll row or the footnote."] },
    capRate: { kind: "numeric", answer: T12_NOI / 27, tolerance: { abs: 0.0005 }, mistakes: [{ value: 1.401 / 27, code: "stale", message: "That's the broker's NOI without site payroll." }, { value: T12_NOI / (27 * 1.02), code: "wrong", message: "Cap rates are quoted on the purchase price, not price plus closing costs." }], worked: "Cap rate = NOI ÷ price = $1.281M ÷ $27.0M = 4.74%. The broker's 5.2% uses $1.401M of NOI without payroll.", hints: ["Cap rate = NOI ÷ price.", "Use the T-12 NOI, not the pro forma.", "1.281 ÷ 27 = 4.74%."] },
    dscrT12: { kind: "numeric", answer: T12_NOI / IO_DS, tolerance: { abs: 0.01 }, mistakes: [{ value: 1.401 / IO_DS, code: "stale", message: "That uses the broker's NOI without payroll." }, { value: T12_NOI / (17.55 * 0.06 / (1 - Math.pow(1.06, -30))), code: "wrong", message: "During the two interest-only years debt service is interest only." }], worked: "Loan = 65% × $27.0M = $17.55M. Interest = 6.0% × 17.55 = $1.053M. DSCR = 1.281 ÷ 1.053 = 1.22x: just above the 1.20x minimum.", hints: ["Loan = LTV × price; interest-only debt service = rate × loan.", "17.55 × 6.0% = 1.053.", "1.281 ÷ 1.053 = 1.22x."] },
    predict: { kind: "prediction", answer: -0.045799, tolerance: { abs: 0.02 }, worked: "The exit cap moving from 5.5% to 6.25% alone takes about $4M off the sale price, and a smaller premium cuts NOI growth. With 65% leverage the equity loses money: about −4.6% a year (0.80x).", hints: ["Start with the sale price: forward NOI ÷ 6.25%.", "Leverage magnifies the value loss on a thin equity check.", "Negative: about −5%."] },
    exitValue: { kind: "choice", correct: ["y6"], feedback: { y5: "A buyer at the end of Year 5 pays for the income it will receive: Year 6.", avg: "Buyers don't pay for income you already collected.", y1: "That ignores the renovation and the actual forecast." }, worked: "Sale price = Year 6 NOI ÷ exit cap. Then deduct selling costs and repay the loan once.", hints: ["What income does the next buyer receive?", "The forward year.", "Year 6 NOI ÷ 5.5%, less 2% costs, less the loan balance."] },
    terms: { kind: "terms", worked: "Bid near $24.0M with 65% LTV and the full renovation plan: 18.5% IRR on the T-12 basis, and still 14.5% after the tax and insurance notice with 1.28x DSCR. The seller's walk-away is $24.0M.", grade: mandateGrader(lindenCourt.tests, { passDecisions: ["pass"], bonus: (ctx) => ((ctx.inputs.opex ?? 0.83) >= 0.95 - 1e-9 ? { points: 0.05, note: "You priced off expenses that include site payroll." } : null) }), hints: ["Use the solver for the highest price that meets every test.", "Your bid must survive higher expenses, not just your base case.", "About $24M passes even after a $0.12M expense increase."] },
    eventIrr: { kind: "numeric", answer: 0.083077, tolerance: { abs: 0.0025 }, mistakes: [{ value: 0.125614, code: "stale", message: "That's before the notice: use the 'After event' scenario." }], worked: "With Year 1 expenses at $1.07M, levered cash flow is negative for three years and the sale price falls to $32.5M. Levered IRR ≈ 8.3% at $27.0M.", hints: ["Open the 'After event' scenario at the guidance price.", "Expenses $1.07M, price $27.0M, LTV 65%.", "About 8.3%."] },
    revised: { kind: "choice", correct: ["retrade", "pass"], feedback: { hold: "At guidance the IRR falls to about 8.3% and DSCR to 1.14x, below the lender's minimum.", delever: "Less debt fixes DSCR but lowers the levered IRR further; the issue is price." }, worked: "Re-trade: $0.12M of permanent expense at about a 5% cap is ≈ $2.4M of value, taking the bid to about $24.0M. Or withdraw if the seller won't move.", hints: ["Permanent expense increases reduce value at the cap rate.", "0.12 ÷ 0.05 ≈ 2.4.", "Re-trade or pass."] },
    defend: { kind: "text", sample: "Bid $24.0M with a 65% LTV agency loan and renovate 90 units as they turn. T-12 expenses are $0.95M including $0.12M of site payroll the broker removed, so the real going-in cap is 4.7%, not 5.2%. Year 1 DSCR is 1.28x even with 30 units dark for two months and after the $0.12M tax and insurance increase. We earn 14.5% levered with a 5.5% exit cap, wider than today's going-in yield, so we aren't relying on cap compression. I'm wrong if renovated units don't lease at a 10%+ premium: at 8% with a 6.25% exit cap we lose money, so we'll renovate group A first and stop if premiums miss.", worked: "Self-assessed against the rubric.", hints: ["Open with price, leverage and plan.", "Use T-12 expenses including payroll and say why.", "Give Year 1 DSCR during renovation and your exit cap relative to going-in."] },
  },
  diligence: {
    staff: { id: "staff", kind: "risk", response: "The site manager ($62k) and maintenance tech ($48k) are employed by the seller's affiliate, plus $10k of payroll taxes and benefits. They are happy to stay but would need to be hired by the buyer or its manager.", why: "This is the $0.12M missing from the broker's NOI." },
    comps: { id: "comps", kind: "data", response: "Eight renovated units at two nearby 1980s communities leased in the last six months at $1,800–$1,880 a month vs. about $1,600 unrenovated: a 12–17% premium.", why: "Supports the 15% premium but shows the range." },
    taxes: { id: "taxes", kind: "risk", response: "The county reassesses on sale. The current assessment is based on a 2019 value of about $19M.", why: "Taxes will reset higher at your price: an expense the T-12 does not show." },
    insurance: { id: "insurance", kind: "unavailable", response: "The seller's broker says the renewal quote isn't in yet.", why: "An open item. Ask again before your deposit goes hard." },
    turns: { id: "turns", kind: "data", response: "The last ten turns took 6–11 weeks from move-out to new lease, averaging about two months including make-ready.", why: "Supports two months of downtime per turned unit." },
    capex: { id: "capex", kind: "data", response: "Roofs replaced in 2018. Two of six boilers are original (1984) and should be budgeted within three years, about $60k each.", why: "Small, but belongs in the capital plan." },
    delinquency: { id: "delinquency", kind: "data", response: "Three tenants owe more than 60 days ($14k in total). Bad debt has averaged 1% of rent.", why: "Supports the 1% bad-debt assumption." },
  },
  topDiligence: ["staff", "taxes", "comps"],
  discrepancy: { title: "Broker NOI of $1.401M omits $0.12M of site payroll", resolution: "The seller's affiliate employs the site manager and maintenance tech and is reimbursed outside the property's books. Any buyer must pay them, so underwritten NOI is $1.281M: a 4.74% cap on $27.0M, not 5.2%. At guidance the plan earns about 12.6%, below the 14% target; the highest price that meets every test is about $26.3M before the tax and insurance increase.", exhibit: "t12" },
  adjustments: { payroll: "Not a valid adjustment: a buyer must employ the site staff." },
  negotiate: negotiator([
    { when: (t) => (t.price ?? 27) < 24, outcome: "reject", message: "The seller won't sell below $24.0M. Several groups are above that.", counter: (t) => ({ ...t, price: 24 }), why: "Seller's walk-away is $24.0M." },
    { when: (t, h) => (t.price ?? 27) < 25.5 && h.length === 0, outcome: "counter", message: "Best and final bids came in around $25.5M. Can you get there?", counter: (t) => ({ ...t, price: 25.5 }), why: "Brokers test whether you'll move before conceding." },
    { when: (t) => (t.ltv ?? 0.65) > 0.65, outcome: "reject", message: "Our lender won't go above 65% LTV, and the seller wants no financing contingency.", counter: (t) => ({ ...t, ltv: 0.65 }), why: "The quote caps LTV at 65%." },
  ], "The seller accepts. We'll send the purchase agreement.", "Within the seller's limits: price ≥ $24.0M, a 65% LTV loan with no financing contingency."),
  event: LINDEN_EVENT,
  challenges: [
    metricChallenge({ id: "dscr-event", persona: "capital", when: () => true, metric: "dscr", which: "stress", unit: "x", tol: { abs: 0.01 }, prompt: () => "With expenses at $1.07M, what is Year 1 DSCR on your frozen price and loan?", guide: (c) => `${mx(c.metric("dscr", "stress"))} on your terms. The lender's minimum is 1.20x; below it the loan must be resized at closing.` }),
    metricChallenge({ id: "irr-event", persona: "ic", when: () => true, metric: "levIrr", which: "stress", unit: "pct", tol: { abs: 0.0025 }, prompt: () => "After the notice, what levered IRR does your frozen bid earn?", guide: (c) => `${pct(c.metric("levIrr", "stress"))} on your terms. The mandate needs 14%.` }),
    textChallenge({ id: "payroll", persona: "am", when: (c) => (c.adjustments.payroll ?? "accept") === "accept", prompt: "Your model removes site payroll. Who runs the property on day one?", guide: "Nobody: the seller's affiliate pays the staff today and that ends at closing. Underwrite $0.95M of expenses." }),
    textChallenge({ id: "pass-what", persona: "ic", when: (c) => c.decision === "pass", prompt: "You passed. At what price would you have bought?", guide: "Give a number with the reason: e.g. about $24M, where the plan still earns 14% after the tax and insurance increase and DSCR is 1.28x." }),
  ],
  fallbackChallenges: [
    { id: "capvalue", persona: "ic", prompt: "Expenses rise $120,000 a year permanently. At a 5.0% cap rate, how much value is that?", answer: { value: 2.4, unit: "usd_m", tolerance: { rel: 0.01 } }, guide: "Value change = NOI change ÷ cap rate = 0.12 ÷ 0.05 = $2.4M." },
    { id: "exitcap", persona: "capital", prompt: "Why underwrite an exit cap above today's going-in yield?", guide: "Buildings age and rates may stay higher; assuming the next buyer pays a lower cap makes returns depend on market timing, not the business plan." },
  ],
  interview: [
    { q: "What is a cap rate, and why does the NOI behind it matter more than the rate?", a: "NOI ÷ price. A cap rate is only as good as its NOI: removing $0.12M of payroll turns a 4.7% deal into a 5.2% one on paper without changing the building." },
    { q: "Why can Year 1 DSCR fall during a value-add plan?", a: "Units are dark while they're renovated and re-leased, so income drops before the premium arrives, while debt service starts on day one." },
    { q: "Why does the sale price use the forward year's NOI?", a: "The next buyer pays for income it will receive. Capitalizing the last hold-year NOI understates (or misstates) value; selling costs and the loan come off once." },
    { q: "When does leverage hurt levered returns?", a: "When the property's yield is below the cost of debt. Here the going-in yield (≈4.9%) is below the 6% rate, so returns rely on NOI growth and the exit; less leverage lowers the IRR but makes the deal safer." },
    { q: "How do you turn a permanent expense increase into a price change?", a: "Divide the NOI change by the cap rate: $0.12M ÷ 5% ≈ $2.4M of value." },
  ],
  defensible: [
    { decision: "Bid about $24.0M with 65% LTV and the full plan", when: "If the seller takes $24.0M: 14.5% IRR and 1.28x DSCR even after the expense increase." },
    { decision: "Bid up to about $26.3M", when: "Only before the tax and insurance notice, on T-12 expenses including payroll." },
    { decision: "Pass", when: "If the seller won't go below about $24M, or renovated comps can't support at least a 12% premium." },
  ],
  drills: { capRate: "cap_rate", dscrT12: "dscr", predict: "irr", eventIrr: "irr", revised: "cap_rate" },
  fixtures: [
    { label: "Downside levered IRR (T-12 expenses)", value: -0.045799, unit: "pct", check: { scenario: "downside", metric: "levIrr", set: { opex: 0.95 }, tol: 1e-5 } },
    { label: "T-12 going-in cap at guidance", value: 1.281 / 27, unit: "pct" },
    { label: "Interest-only DSCR on T-12 NOI", value: 1.281 / IO_DS, unit: "x" },
    { label: "Year 1 DSCR on the plan (T-12 expenses)", value: 1.250727, unit: "x", check: { scenario: "base", metric: "dscr", set: { opex: 0.95 }, tol: 1e-5 } },
    { label: "Levered IRR at guidance (T-12 expenses)", value: 0.125614, unit: "pct", check: { scenario: "base", metric: "levIrr", set: { opex: 0.95 }, tol: 1e-5 } },
    { label: "Levered IRR at guidance (broker expenses)", value: 0.163889, unit: "pct", check: { scenario: "base", metric: "levIrr", tol: 1e-5 } },
    { label: "Levered IRR after the notice at $27.0M", value: 0.083077, unit: "pct", check: { scenario: "event", metric: "levIrr", tol: 1e-5 } },
    { label: "Year 1 DSCR after the notice at $27.0M", value: 1.136767, unit: "x", check: { scenario: "event", metric: "dscr", tol: 1e-5 } },
    { label: "Levered IRR after the notice at $24.0M", value: 0.144942, unit: "pct", check: { scenario: "event", metric: "levIrr", set: { price: 24 }, tol: 1e-5 } },
    { label: "Gross sale price, T-12 basis", value: 35.020123, unit: "usd_m", check: { scenario: "base", metric: "salePrice", set: { opex: 0.95 }, tol: 1e-4 } },
  ],
};

