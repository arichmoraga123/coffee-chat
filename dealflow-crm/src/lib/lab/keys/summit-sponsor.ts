import type { CaseKey, Challenge, TermsContext } from "../types";
import { n, pct } from "../format";
import { metricValue } from "../runtime";
import { SUMMIT_DILIGENCE_RESPONSES, SUMMIT_EVENT } from "./summit-shared";

/** Same rebid facts; the lender's balloon-recovery overlay is not a sponsor input. */
const SPONSOR_EVENT = {
  ...SUMMIT_EVENT,
  changes: { ebitda1: 18, growth: 0.02, capex: 3.5, nwc: 3, taxes: 1, baseRate: 0.045 },
  changeNotes: SUMMIT_EVENT.changeNotes.filter((x) => !x.startsWith("Balloon")),
  paths: [
    { id: "support", label: "Commit equity to keep the loan current", consequence: "About $1.6 of dated support over Years 1–3; IRR falls to roughly −8.6% at $250 with a 10.0x exit." },
    { id: "rebid", label: "Re-bid lower", consequence: "Price falls toward what the stressed cash flows support; the seller may walk." },
    { id: "walk", label: "Walk away", consequence: "Lose diligence costs; keep the fund's capital." },
  ],
};

function gradeSponsorTerms(ctx: TermsContext) {
  const irrBase = metricValue(ctx.base, "sponsorIrr");
  const check = metricValue(ctx.base, "sponsorEquity");
  const price = ctx.terms.price ?? 250;
  const face = ctx.terms.face ?? 100;
  const ebitda = ctx.inputs.ebitda1 ?? 25;
  if (ctx.decision === "decline" || ctx.decision === "info") {
    return { fraction: (irrBase ?? 1) < 0.15 ? 1 : 0.6, feedback: (irrBase ?? 1) < 0.15 ? `A disciplined walk: at your terms the base case earns ${pct(irrBase)} against a 15% hurdle.` : "You walked from a deal that clears your hurdle; defensible only with a risk the model doesn't capture." };
  }
  const lines: string[] = [];
  let f = 0;
  if (ebitda <= 23.05) {
    f += 0.2;
    lines.push("Base case is built on documented EBITDA.");
  } else lines.push(`Base case uses $${n(ebitda, 1)} of EBITDA — more than you can document ($23).`);
  if (irrBase !== null && irrBase >= 0.15 - 1e-9) {
    f += 0.4;
    lines.push(`Base IRR ${pct(irrBase)} clears 15% at $${n(price, 0)}.`);
  } else lines.push(`Base IRR ${pct(irrBase)} misses 15% at $${n(price, 0)} — the highest bid that clears is about $212 on $23.`);
  if (check !== null && check <= 175 + 1e-9) {
    f += 0.2;
    lines.push(`Equity check ${n(check)} is inside the $175 cap.`);
  } else lines.push(`Equity check ${n(check)} breaks the $175 cap.`);
  if (face / 18 <= 5 + 1e-9) {
    f += 0.2;
    lines.push(`$${n(face, 0)} of debt is financeable even on stressed EBITDA (${n(face / 18)}x).`);
  } else lines.push(`$${n(face, 0)} of debt is ${n(face / 18)}x stressed EBITDA — the lender will cut it.`);
  return { fraction: f, feedback: lines.join(" ") };
}

const challenges: CaseKey["challenges"] = [
  {
    when: (c) => (c.metric("bridgeMultiple") ?? 0) > 0.5,
    build: (c): Challenge => ({ id: "no-expansion", persona: "lp", prompt: `Your return includes ${n(c.metric("bridgeMultiple"))} of multiple expansion. Remove it: what IRR is left, and is the thesis still there?`, guide: "Set exit = entry multiple on documented EBITDA. If the deal only works with expansion, the bid is too high." }),
  },
  {
    when: (c) => (c.terms.price ?? 250) >= 245,
    build: (): Challenge => ({ id: "what-paying", persona: "partner", prompt: "At ~$250, what multiple of documented EBITDA are you paying?", answer: { value: 250 / 23, unit: "x", tolerance: { abs: 0.01 } }, guide: "250 ÷ 23 = 10.87x, not the 10.0x on the seller's $25." }),
  },
  {
    when: (c) => (c.adjustments.route ?? "accept") === "accept",
    build: (): Challenge => ({ id: "route-savings", persona: "ops", prompt: "Your model includes $2 of route savings. What has to be true operationally, and who owns delivering it?", guide: "Routing software selected and deployed, technician territories redrawn, overtime cut from 11% back toward 7% — with attrition at 24%. No plan exists today, so it belongs in the upside, not the base." }),
  },
  {
    when: (c) => c.decision === "decline" || c.decision === "info",
    build: (): Challenge => ({ id: "what-price", persona: "partner", prompt: "You walked. At what price would you bid?", answer: { value: 212.05, unit: "usd_m", tolerance: { abs: 1.5 } }, guide: "≈ $212 on $23 of EBITDA, 6% growth, 10.0x exit, $100 of debt (15% hurdle). Lower again if the lender caps debt at $85." }),
  },
  {
    when: (c) => (c.terms.face ?? 100) > 90,
    build: (): Challenge => ({ id: "debt-cut", persona: "lp", prompt: "The lender just cut you to $85. Where does the extra equity come from, and what does it do to your IRR?", answer: { value: 14.7, unit: "usd_m", tolerance: { abs: 0.05 } }, guide: "Funding never disappears: 98 − 83.30 = $14.70 more equity (157 → 171.70), or bid ~$15 lower. IRR falls because the same exit equity is spread over a bigger check." }),
  },
];

export const summitSponsorKey: CaseKey = {
  caseId: "summit-sponsor",
  checkpoints: {
    adj: { kind: "choice", correct: ["legal"], feedback: { both: "The $2 route savings has no plan. Paying for it in the base case means paying the seller for your own future work.", route: "Backwards — the legal item is documented, the savings is not.", none: "The legal matter is closed and paid: it's a genuine one-time cost." }, worked: "Underwrite $23 (22 + 1 legal). Keep route savings in the upside.", hints: ["Exhibit 3, 'Support offered'.", "Underwrite what is historical and evidenced; plan upside separately.", "22 + 1 = 23."] },
    conc: { kind: "evidence", required: ["customers:c1", "customers:c2", "customers:c5"], alternatives: [["customers:fn0"]], accepted: ["customers:c1", "customers:c2", "customers:c5", "customers:fn0"], worked: "Three Crestline entities: 11% + 8% + 5% = 24% on one MSA renewing 30 Apr 2026.", hints: ["Look past the legal entity names.", "Read the footnote under Exhibit 4.", "Pin Crestline Residential, Crestline Commercial and Harbor Crest."] },
    equity: { kind: "numeric", answer: 157, tolerance: { abs: 0.01 }, mistakes: [{ value: 155, code: "wrong", message: "You used face (100) instead of net proceeds (98). The OID is a cost you fund with equity." }, { value: 150, code: "wrong", message: "You left out the $5 of fees." }, { value: 152, code: "wrong", message: "Fees are a use; add them, don't subtract them." }], worked: "Uses 250 + 5 = 255; debt proceeds 100 × 98% = 98; equity 255 − 98 = 157.", hints: ["Sources must equal uses (Exhibit 1).", "Uses = price + fees. Debt source = face × (1 − OID).", "255 − 98 = 157."] },
    multiple: { kind: "numeric", answer: 250 / 23, tolerance: { abs: 0.005 }, mistakes: [{ value: 10, code: "stale", message: "That's on the seller's $25." }], worked: "250 ÷ 23 = 10.87x", hints: ["Price ÷ EBITDA you believe.", "Use $23.", "250 ÷ 23 = 10.8696x"] },
    pik: { kind: "choice", correct: ["principal"], feedback: { cash: "PIK is not paid in cash; it compounds into principal.", both: "That double-counts it.", neither: "It raises debt at exit by about $5 and lowers your exit equity." }, worked: "PIK adds to principal, so it shows up as more debt at exit and less exit equity.", hints: ["Exhibit 6, PIK row.", "Paid in kind = paid with more debt.", "Debt at exit is higher; equity value lower."] },
    predict: { kind: "prediction", answer: 0.088086, tolerance: { abs: 0.02 }, worked: "≈ 8.8%: exit equity ≈ $239 on a $157 check over five years (1.53x).", hints: ["MOIC ≈ exit equity ÷ $157.", "Exit EV ≈ 10.0 × Year 5 EBITDA (23 × 1.06⁴ ≈ 29.0) less ~$50 of net debt.", "≈ 239 ÷ 157 = 1.53x → about 8.8% a year."] },
    maxbid: { kind: "numeric", answer: 212.0495, tolerance: { abs: 0.75 }, mistakes: [{ value: 250, code: "stale", message: "That's the current price; at $250 the base case earns about 8.8%." }, { value: 119.05, code: "unit", message: "That's the maximum equity check, not the price. Add back $98 of debt proceeds and subtract $5 of fees." }], worked: "Exit equity is $239.45 regardless of price (debt fixed). Max equity = 239.45 ÷ 1.15⁵ = 119.05. Price = 119.05 + 98 − 5 = $212.05.", hints: ["Use the 'Highest bid' solver.", "Exit equity doesn't change with price when debt is fixed: equity₀ = exit equity ÷ (1.15)⁵.", "239.45 ÷ 2.0114 = 119.05; + 98 − 5 = 212.05."] },
    terms: { kind: "terms", grade: gradeSponsorTerms, worked: "A disciplined bid on $23: ~$212 or below with $100 of debt (or lower with $85), or hold $250 only with seller rollover/conditions — or walk.", hints: ["Run the maximum-bid solver before you freeze.", "Your fund needs 15% without multiple expansion and a check under $175.", "About $212 clears 15% on $23 with $100 of debt."] },
    support: { kind: "numeric", answer: 1, tolerance: { abs: 0.01 }, mistakes: [{ value: -1, code: "sign", message: "Size right, sign wrong: the injection is $1.0." }], worked: "18 − 9.5 − 3.5 − 3 − 1 − 2 = −1 → inject $1.0 (a dated negative sponsor flow).", hints: ["Cash after scheduled debt service under the 'After event' scenario.", "EBITDA − cash interest − capex − working capital − taxes − amortization.", "−1 → $1.0 of support."] },
    moreEquity: { kind: "numeric", answer: 14.7, tolerance: { abs: 0.01 }, mistakes: [{ value: 15, code: "wrong", message: "Use net proceeds: (100 − 85) × 98% = 14.70." }], worked: "Equity at $85: 255 − 83.30 = 171.70 vs 157 → $14.70 more.", hints: ["Funding never disappears.", "Lost proceeds = (100 − 85) × (1 − 2%).", "15 × 0.98 = 14.70."] },
    revised: { kind: "choice", correct: ["lower", "condition", "walk"], feedback: { same: "Writing $171.70 at $250 cuts your IRR further and leaves Crestline unpriced. Possible, but not without a reason the model doesn't see." }, worked: "Lower the bid, condition the price on Crestline's renewal / seller rollover, or walk. All are defensible.", hints: ["Re-run the max-bid solver with $85 of debt.", "Less debt at the same price = bigger check, lower IRR.", "Bid lower, add conditions, or walk."] },
    defend: { kind: "text", sample: "Bid $210 for Summit with $85–100 of first-lien and ~$120–130 of equity, underwriting $23 of documented EBITDA. We earn ~15% with no multiple expansion; route savings are upside. Crestline (24%) rebid is the key risk: condition signing on renewal or have the family roll $10. Walk above $215.", worked: "Rubric-based (self-assessed).", hints: ["Lead with the bid and the check.", "Show the return without expansion.", "Name the walk-away."] },
  },
  diligence: SUMMIT_DILIGENCE_RESPONSES,
  topDiligence: ["parent-list", "route-plan", "renewals"],
  discrepancy: { title: "Paying 10.0x for earnings that are really 10.87x", resolution: "The $25 includes $2 of undocumented savings. On $23, $250 is 10.87x; the highest bid clearing 15% is ~$212.", exhibit: "qoe" },
  adjustments: { legal: "Documented.", route: "Not documented." },
  negotiate(terms) {
    const price = terms.price ?? 250;
    const roll = terms.rollover ?? 0;
    if (price < 225) return { outcome: "reject", message: "We have a bidder at $240. We won't engage below $225.", counter: { ...terms, price: 235 }, why: "The seller anchors on the competing bid; below their floor they stop talking." };
    if (price < 240 && roll < 10) return { outcome: "counter", message: `We can get to $${n(Math.max(price, 238), 0)} if you let the family roll $10 alongside you.`, counter: { ...terms, price: Math.max(price, 238), rollover: 10 }, why: "Rollover lets the seller keep a higher headline while reducing your cash check — but you own less of the upside." };
    if (price < 240) return { outcome: "accept", message: "With the family rolling, we can accept.", why: "The seller values certainty and upside participation." };
    return { outcome: "accept", message: "Agreed — let's sign.", why: "At or above the competing bid." };
  },
  event: SPONSOR_EVENT,
  challenges,
  fallbackChallenges: [
    { id: "bridge", persona: "partner", prompt: "Walk me through your value-creation bridge: how much comes from EBITDA growth, multiple and debt paydown?", guide: "Read the bridge table: EBITDA growth × entry multiple, multiple change × exit EBITDA, net debt reduction, less fees/OID. It must reconcile to the equity gain." },
    { id: "stress-irr", persona: "lp", prompt: "In the rebid stress at $250 and $100 of debt, do you make money?", guide: "No: exit equity ≈ $101 on $157 plus ~$1.6 of support → about −8.6% IRR." },
  ],
  interview: [
    { q: "Why does the lender's 2% OID cost you, the sponsor, money?", a: "The lender funds $98 for $100 of face. Uses don't change, so your equity check rises by $2 and you still repay $100." },
    { q: "Why value EBITDA growth at the entry multiple in the bridge?", a: "So the multiple line isolates pure multiple change. Valuing growth at the exit multiple would mix expansion into the growth bar." },
    { q: "The lender cuts debt from $100 to $85. What happens to your IRR at the same price?", a: "Equity rises by $14.70 to $171.70; exit equity falls slightly less (less interest, less debt) — MOIC and IRR both fall. Either bid lower or accept a lower return." },
    { q: "What's your walk-away price and how did you get it?", a: "Reverse solve: with debt fixed, exit equity is independent of price. Max equity = exit equity ÷ (1 + hurdle)^5 = 239.45 ÷ 2.011 = 119.05; price = 119.05 + 98 − 5 ≈ $212." },
    { q: "Why can rollover help you win at a higher headline price?", a: "The seller keeps upside and a higher headline; your cash check falls. You give up ownership, so check returns on your share, not the headline." },
  ],
  defensible: [
    { decision: "Re-bid ~$205–215", when: "On documented $23, no multiple expansion." },
    { decision: "Hold ~$240–250 with rollover / conditions", when: "Only with a Crestline renewal condition and seller rollover reducing your check." },
    { decision: "Walk", when: "If the seller won't move below ~$225 and Crestline is unresolved." },
  ],
  drills: { equity: "sources_uses", multiple: "multiple", predict: "irr", maxbid: "irr", support: "fcf", moreEquity: "sources_uses", adj: "adjustments" },
  fixtures: [
    { label: "Sponsor equity", value: 157, unit: "usd_m" },
    { label: "Exit equity on $23", value: 239.45105, unit: "usd_m" },
    { label: "Sponsor IRR on $23", value: 0.088086, unit: "pct" },
    { label: "Max bid at 15%", value: 212.0495, unit: "usd_m" },
    { label: "Extra equity at $85", value: 14.7, unit: "usd_m" },
  ],
};
