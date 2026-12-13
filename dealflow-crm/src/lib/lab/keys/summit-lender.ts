import type { CaseKey, Challenge, TermsContext } from "../types";
import { n, pct, mx } from "../format";
import { metricValue } from "../runtime";
import { SUMMIT_DILIGENCE_RESPONSES, SUMMIT_EVENT, SUMMIT_INTERVIEW } from "./summit-shared";

function gradeLenderTerms(ctx: TermsContext) {
  const d = ctx.decision;
  const stress = ctx.stress;
  const lines: string[] = [];
  if (!stress) return { fraction: 0.5, feedback: "Terms recorded; the stress result was unavailable." };
  const lev = metricValue(stress, "closingLeverage");
  const cush = metricValue(stress, "cushion1");
  const irrBase = metricValue(ctx.base, "lenderIrr");
  if (d === "decline" || d === "info") {
    const ok = (lev ?? 99) > 5 || (cush ?? -1) < 0;
    return {
      fraction: ok ? 1 : 0.6,
      feedback: ok
        ? `A disciplined pass. At your proposed terms the stress fails (leverage ${mx(lev)}, Year 1 cash after amortization ${n(cush)}). Full marks if you named what would change your mind.`
        : "You passed on a structure that survives the stress. Defensible only if your concerns are about something the model doesn't capture.",
    };
  }
  let f = 0;
  if (lev !== null && lev <= 5 + 1e-9) {
    f += 0.45;
    lines.push(`Closing leverage under stress ${mx(lev)} passes 5.00x.`);
  } else lines.push(`Closing leverage under stress ${mx(lev)} fails 5.00x — size is too large for $18 of stressed EBITDA.`);
  const supported = (ctx.terms.revolver ?? 0) >= 1 || ctx.inputs.support === 0;
  if (cush !== null && cush >= 0) {
    f += 0.35;
    lines.push(`Year 1 cash after scheduled debt service ${n(cush)} is positive.`);
  } else if (supported && (ctx.terms.revolver ?? 0) >= 1) {
    f += 0.25;
    lines.push(`Year 1 cash is short ${n(cush)}, but you negotiated a ${n(ctx.terms.revolver)} revolver to fund it.`);
  } else lines.push(`Year 1 cash after scheduled debt service is ${n(cush)} with no committed source to fund it.`);
  if (irrBase !== null && irrBase >= 0.09) {
    f += 0.2;
    lines.push(`Base-case lender IRR ${pct(irrBase)} meets the 9% hurdle.`);
  } else lines.push(`Base-case lender IRR ${pct(irrBase)} misses the 9% hurdle — repricing would help.`);
  return { fraction: Math.min(1, f), feedback: lines.join(" ") };
}

const challenges: CaseKey["challenges"] = [
  {
    when: (c) => c.decision === "approve" && (c.terms.face ?? 0) >= 99.5,
    build: (c): Challenge => ({ id: "cash-after-amort", persona: "risk", prompt: `You approved $${n(c.terms.face, 0)} because coverage passes (${mx(c.metric("closingCoverage", "stress"))} under the rebid). Reconcile $18 of EBITDA to cash remaining after scheduled amortization in Year 1.`, answer: { value: (c.metric("cushion1", "stress") ?? -1), unit: "usd_m", tolerance: { abs: 0.06 } }, guide: "18 − 9.5 interest − 3.5 capex − 3.0 working capital − 1.0 taxes − 2.0 amortization = −1.0. Coverage passes; cash does not.", followUp: "Who funds that $1, and is that commitment in writing?" }),
  },
  {
    when: (c) => Math.abs((c.terms.face ?? 0) - 90) < 0.6,
    build: (): Challenge => ({ id: "ebitda-cushion-90", persona: "risk", prompt: "You cut the loan to $90. How much more EBITDA can Summit lose at close before the 5.00x leverage limit breaks?", answer: { value: 0, unit: "usd_m", tolerance: { abs: 0.05 } }, guide: "90 ÷ 5.0 = 18, which is exactly stressed EBITDA. The cushion is zero: any further miss breaks the covenant on day one. A buffer (e.g. $85, cushion $1.0) is prudent." }),
  },
  {
    when: (c) => (c.adjustments.route ?? "accept") === "accept",
    build: (): Challenge => ({ id: "which-adjustments", persona: "partner", prompt: "Your model uses the seller's $25. Of the $3 of adjustments, how many dollars could you document to this committee today?", answer: { value: 1, unit: "usd_m", tolerance: { abs: 0.01 } }, guide: "Only the $1 legal matter (signed settlement, paid). The $2 route savings has no plan — it's a forecast, not earnings." }),
  },
  {
    when: (c) => (c.terms.pikToggle ?? 0) > 0 || (c.terms.pikRate ?? 0) > 0.0101,
    build: (c): Challenge => {
      const face = c.terms.face ?? 100;
      const extra = ((c.terms.pikToggle ?? 0) * (0.045 + (c.terms.spread ?? 0.05)) + Math.max(0, (c.terms.pikRate ?? 0.01) - 0.01)) * face;
      return { id: "pik-tradeoff", persona: "pm", prompt: `You moved interest into PIK. Show the Year 1 cash benefit and what it does to the Year 5 refinancing need.`, answer: { value: extra, unit: "usd_m", tolerance: { rel: 0.05 } }, guide: `Year 1 cash relief ≈ ${n(extra)} (the PIK'd coupon on $${n(face, 0)}). The same amount compounds into the balloon, raising refinancing leverage when growth is only 2%.` };
    },
  },
  {
    when: (c) => c.decision === "decline" || c.decision === "info",
    build: (): Challenge => ({ id: "reconsider", persona: "pm", prompt: "You passed. What price, size or protection would make you reconsider?", guide: "A strong answer is specific: e.g. $85 face (4.72x stressed leverage, +0.725 Year 1 cash cushion), a committed $10 revolver or equity cure, a Crestline renewal before close, and pricing ≥ SOFR + 5.00%. A disciplined pass can earn full marks." }),
  },
  {
    when: (c) => c.diligence.length < 3,
    build: (): Challenge => ({ id: "diligence-gap", persona: "partner", prompt: "You asked management very little. Which single request would most change your view, and why?", guide: "Re-cutting customers by parent (reveals the 24% Crestline exposure on one MSA renewing 30 April) or the route-savings plan (proves the $2 add-back isn't documented)." }),
  },
];

export const summitLenderKey: CaseKey = {
  caseId: "summit-lender",
  checkpoints: {
    adj: { kind: "choice", correct: ["legal"], feedback: { both: "The $2 route savings has no signed plan — it's a forecast. Lending against it overstates capacity.", route: "Backwards: the legal item is documented; the route savings is not.", none: "Too conservative: the legal matter is closed, paid and released. It is genuinely one-time." }, worked: "Accept the $1 legal matter (settlement agreement, paid, release signed). Exclude the $2 route savings (no signed plan). Normalized EBITDA = 22 + 1 = 23.", hints: ["Look at the 'Support offered' column in Exhibit 3.", "An add-back is documentable only if it is historical, one-time and evidenced.", "Legal: signed and paid → $1 counts. Route: 'no signed implementation plan' → $2 is a forecast. 22 + 1 = 23."] },
    conc: { kind: "evidence", required: ["customers:c1", "customers:c2", "customers:c5"], alternatives: [["customers:fn0"]], accepted: ["customers:c1", "customers:c2", "customers:c5", "customers:fn0"], worked: "Crestline Residential (11%), Crestline Commercial (8%) and Harbor Crest (5%) share one parent and one MSA renewing 30 Apr 2026: 24% of revenue on 60-day notice.", hints: ["The customer list is sorted by legal entity.", "Read the footnote under Exhibit 4 and the 'Notes' column.", "Pin the three Crestline-owned rows: 11% + 8% + 5% = 24%."] },
    fcf: { kind: "numeric", answer: 9, tolerance: { abs: 0.01 }, mistakes: [{ value: 8, code: "wrong", message: "You subtracted PIK. PIK is non-cash: it is added to principal, not paid." }, { value: 7, code: "period", message: "That's cash after scheduled amortization. The question asks before principal." }, { value: 18, code: "wrong", message: "You left out cash interest (9)." }, { value: 6.5, code: "wrong", message: "You subtracted both PIK and amortization… and maybe taxes twice. FCF before principal = EBITDA − cash interest − taxes − capex − working capital." }], worked: "25 − 9 − 3 − 1.5 − 2.5 = 9.0", hints: ["Exhibit 6 lists the seller case and the coupon.", "FCF before principal = EBITDA − cash interest − cash taxes − capex − working capital use. PIK is not cash.", "25 − (9% × 100) − 3 − 1.5 − 2.5 = 9.0"] },
    pik: { kind: "choice", correct: ["principal"], feedback: { cash: "If PIK were a cash expense, Year 1 FCF would be 8, not 9 — and principal wouldn't grow. That double-counts once you also add it to the balloon.", both: "Counting it in both places double-counts PIK: once as cash out, once as more principal.", neither: "Ignoring PIK understates the balloon by about $5 over five years." }, worked: "PIK accrues on opening principal (1% × 100 = 1.0 in Year 1) and is added to principal. Year 1 closing debt = 100 + 1 − 2 − 3.5 = 95.5.", hints: ["Read the PIK row in Exhibit 6: 'added to principal'.", "PIK = paid in kind: the borrower pays with more debt, not cash.", "Year 1: cash interest 9 (expense), PIK 1 (principal goes 100 → 101 before amortization and sweep)."] },
    receipt: { kind: "numeric", answer: 14.5, tolerance: { abs: 0.01 }, mistakes: [{ value: 15.5, code: "wrong", message: "You counted PIK as a receipt. The lender only receives PIK later, through principal repayment." }, { value: 11, code: "wrong", message: "You left out the sweep: 50% × (9 − 2) = 3.5." }, { value: 18, code: "wrong", message: "You swept 100% of cash instead of 50%." }], worked: "Cash interest 9 + amortization 2 + sweep 50% × (9 − 2) = 3.5 → 14.5", hints: ["The sweep term is in Exhibit 6.", "Receipt = cash interest + scheduled principal + sweep. Sweep = 50% × (FCF before principal − amortization).", "9 + 2 + 0.5 × (9 − 2) = 14.5"] },
    multiple: { kind: "numeric", answer: 250 / 23, tolerance: { abs: 0.005 }, mistakes: [{ value: 10, code: "stale", message: "That's 250 ÷ 25 — the seller's adjusted EBITDA, not the documented $23." }, { value: 250 / 22, code: "wrong", message: "That uses reported EBITDA before the documented legal add-back." }], worked: "250 ÷ 23 = 10.87x", hints: ["Use the price from Exhibit 1 and your normalized EBITDA.", "Multiple = enterprise value ÷ EBITDA you can document.", "250 ÷ 23 = 10.8696x"] },
    predict: { kind: "prediction", answer: 100 / 21, tolerance: { rel: 0.03 }, worked: "100 ÷ 21 = 4.76x — inside 5.00x, but with only $1 of EBITDA cushion (100 ÷ 5 = 20).", hints: ["Leverage = face ÷ Year 1 EBITDA.", "Downside EBITDA is $21; face is $100.", "100 ÷ 21 = 4.76x"] },
    terms: { kind: "terms", grade: gradeLenderTerms, worked: "A defensible structure under the rebid stress: face ≤ $90 (4.72x at $85), amortization 2%, sweep 50%, SOFR + 5.00% or more, and either positive Year 1 cash or a committed revolver/equity cure. Passing is equally defensible.", hints: ["Run the downside and the solver before you freeze.", "Leverage must be ≤ 5.00x on the EBITDA you can defend; Year 1 cash after amortization must not be negative without support.", "Try $85: 85 ÷ 18 = 4.72x and Year 1 cash after scheduled payments = 0.725 under the stress."] },
    firstFail: { kind: "choice", correct: ["lev"], feedback: { cov: "Coverage is 18 ÷ 9.5 = 1.89x — it still passes 1.75x.", y3: "The problem shows up immediately: closing leverage is 5.56x and Year 1 cash is −1.", none: "Leverage is 100 ÷ 18 = 5.56x, above 5.00x, and Year 1 cash after amortization is −1." }, worked: "Closing leverage = 100 ÷ 18 = 5.56x (cushion −0.56x). Year 1 cash after scheduled debt service = 18 − 9.5 − 3.5 − 3 − 1 − 2 = −1. Coverage 1.89x still passes (+0.14x).", hints: ["Run the 'After event' scenario and look at the mandate tests.", "Test leverage, coverage and cash after amortization separately.", "100 ÷ 18 = 5.56x > 5.00x; 18 ÷ 9.5 = 1.89x ≥ 1.75x; cash after amortization −1."] },
    gap: { kind: "numeric", answer: 1, tolerance: { abs: 0.01 }, mistakes: [{ value: -1, code: "sign", message: "Right size, wrong sign: the question asks for the additional cash needed (a positive amount)." }, { value: 2, code: "wrong", message: "You may have subtracted amortization twice or added PIK." }], worked: "18 − 9.5 − 3.5 − 3 − 1 − 2 = −1 → the borrower needs $1.0 of additional cash. No sweep.", hints: ["Use the stress values in the rebid notice.", "Cash after scheduled debt service = EBITDA − cash interest − capex − working capital − taxes − amortization.", "18 − 9.5 − 3.5 − 3 − 1 − 2 = −1 → $1.0 needed."] },
    maxdebt: { kind: "numeric", answer: 90, tolerance: { abs: 0.05 }, mistakes: [{ value: 108.2707, code: "wrong", message: "That's only the coverage ceiling. Leverage (90) and cash break-even (91.3) are tighter." }, { value: 91.3043, code: "wrong", message: "That's the cash break-even. Leverage (5.0 × 18 = 90) is tighter." }, { value: 125, code: "stale", message: "That uses the seller's $25 of EBITDA, not the $18 stress." }], worked: "min(5.0 × 18 = 90, 18 ÷ (1.75 × 9.5%) = 108.27, 10.5 ÷ (9.5% + 2%) = 91.30) = 90 — before a buffer.", hints: ["Use the solver or the maximum debt metric under the 'After event' scenario.", "Compute three ceilings: leverage, coverage, and cash break-even (pre-debt cash ÷ (cash rate + amortization %)).", "90, 108.27, 91.30 → 90 binds."] },
    revised: { kind: "choice", correct: ["resize", "support", "info", "decline"], feedback: { keep: "Coverage passing is not enough: leverage fails 5.00x at close and Year 1 cash is −1. Keeping $100 unsupported ignores the new facts." }, worked: "Any response that cures the failing test or prices the risk is defensible: resize to ≤ $90 (85 leaves a 0.725 Year 1 cushion), keep size only with committed support, pause for the rebid outcome, or decline.", hints: ["Compare your frozen terms against the 'After event' tests.", "Which test fails, and what is the smallest change that cures it?", "At $85: 4.72x and +0.725 cash cushion. At $100 you need $1 of committed support in Year 1."] },
    defend: { kind: "text", sample: "Approve $85 first lien at SOFR + 5.00%, 2% OID, 2% amortization, 50% sweep, with a $10 revolver and equity-cure right. We size on $23 of documented EBITDA, not $25. Under the Crestline rebid stress, $85 is 4.72x with a $0.7 Year 1 cash cushion; $100 breaks 5.00x and runs $1 short. Key risk: Crestline is 24% on one MSA renewing 30 April. Walk away if Crestline gives notice to terminate before close or the sponsor won't fund the extra $14.70 of equity.", worked: "Rubric-based (self-assessed).", hints: ["Lead with the action and the number.", "Cite two exhibits: the bridge (Exhibit 3) and the customer list (Exhibit 4).", "State the binding constraint with a number and one fact that would change your mind."] },
  },
  diligence: SUMMIT_DILIGENCE_RESPONSES,
  topDiligence: ["parent-list", "route-plan", "revolver"],
  discrepancy: { title: "A 24% customer hiding behind three names, and a $2 add-back with no plan", resolution: "The customer list is sorted by legal entity; three entities (11% + 8% + 5%) roll up to Crestline. The seller's $25 includes $2 of route savings with no signed plan; documented EBITDA is $23 (10.87x at $250).", exhibit: "customers" },
  adjustments: { legal: "Documented: settlement signed and paid.", route: "Not documented: no implementation plan or quotes." },
  negotiate(terms, history) {
    const face = terms.face ?? 100;
    const spread = terms.spread ?? 0.05;
    if (face < 80) return { outcome: "reject", message: "Below $80 our equity check breaks our fund's concentration limit. We'd rather go to the other lender.", counter: { ...terms, face: 85 }, why: "The sponsor's walk-away is an equity check above ~$175; at $80 face they'd need $176.6." };
    if ((terms.sweepPct ?? 0.5) > 0.75) return { outcome: "counter", message: "A sweep that high starves the route program we're underwriting. We'll accept 50%.", counter: { ...terms, sweepPct: 0.5 }, why: "Sponsors protect discretionary cash for the value-creation plan." };
    if ((terms.amortPct ?? 0.02) > 0.05) return { outcome: "counter", message: "We can live with 5% amortization, not more.", counter: { ...terms, amortPct: 0.05 }, why: "High amortization cuts free cash flow in the years the plan needs investment." };
    if (face <= 92 && spread > 0.0551) return { outcome: "counter", message: `If you're cutting us to $${n(face, 0)}, we'll write the extra equity — but pricing comes down to SOFR + 5.50%.`, counter: { ...terms, spread: 0.055 }, why: "A sponsor trades lower leverage (more of its own money at risk) for cheaper debt." };
    if (face > 100) return { outcome: "accept", message: "Happy to take more debt.", why: "More debt lowers the sponsor's equity check and raises its IRR — at your risk." };
    if (face <= 92 && history.length === 0 && spread >= 0.05) return { outcome: "counter", message: "We can do $88 at SOFR + 5.00% if you add a $10 revolver for seasonality.", counter: { ...terms, face: 88, revolver: 10 }, why: "The sponsor wants liquidity; a revolver gives it without raising term debt." };
    return { outcome: "accept", message: "Agreed. Send the commitment papers.", why: "Within the sponsor's walk-away limits." };
  },
  event: SUMMIT_EVENT,
  challenges,
  fallbackChallenges: [
    { id: "recovery", persona: "pm", prompt: "If you hold to maturity, interim payments are funded and only 85% of the balloon is collected, what is your lender IRR on the original $100?", answer: { value: 0.085909, unit: "pct", tolerance: { abs: 0.0005 } }, guide: "≈ 8.59%: the stress schedule with sponsor-funded gaps and an 85% balloon. Below the 9% hurdle even with support." },
    { id: "crestline", persona: "partner", prompt: "What protection addresses the Crestline exposure specifically?", guide: "Condition precedent on the Crestline renewal, a lower opening size, tighter leverage step-downs, or an equity cure. Pricing alone doesn't fix concentration." },
  ],
  interview: SUMMIT_INTERVIEW,
  defensible: [
    { decision: "Approve at $85–90 with protections", when: "Sized on $23 or the $18 stress, with a buffer and committed liquidity." },
    { decision: "Approve $100 with committed support", when: "Only if a written equity cure / revolver funds Year 1 and the leverage breach is addressed." },
    { decision: "Request more information", when: "Pending Crestline's rebid outcome or a signed route plan." },
    { decision: "Decline", when: "If the sponsor won't fund more equity and the Crestline risk is unmitigated." },
  ],
  drills: { fcf: "fcf", receipt: "sweep", multiple: "multiple", predict: "leverage", gap: "fcf", maxdebt: "maxdebt", pik: "pik", adj: "adjustments" },
  fixtures: [
    { label: "Seller leverage", value: 4, unit: "x" },
    { label: "Seller coverage", value: 2.7778, unit: "x" },
    { label: "Seller Year 1 FCF", value: 9, unit: "usd_m" },
    { label: "Seller lender IRR", value: 0.105944, unit: "pct" },
    { label: "Normalized multiple", value: 10.8696, unit: "x" },
    { label: "Stress leverage", value: 5.5556, unit: "x" },
    { label: "Stress coverage", value: 1.8947, unit: "x" },
    { label: "Maximum debt", value: 90, unit: "usd_m" },
    { label: "Counteroffer cushion at 85", value: 0.725, unit: "usd_m" },
    { label: "Stress lender IRR with support", value: 0.085909, unit: "pct" },
  ],
};

