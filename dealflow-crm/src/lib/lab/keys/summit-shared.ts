import type { CaseEvent, DiligenceResponse } from "../types";
import { exhibit, row } from "../cases/helpers";

/** Server-only Summit content shared by both seats. */
export const SUMMIT_DILIGENCE_RESPONSES: Record<string, DiligenceResponse> = {
  "route-plan": { id: "route-plan", kind: "unavailable", response: "Management: “We're still evaluating two routing software vendors. There's no signed plan or quote yet; we expect savings to start in the second half of next year.”", why: "This is the evidence test for the $2 add-back. Without a plan, a lender cannot document it today; the debt should be sized on $23." },
  settlement: { id: "settlement", kind: "data", response: "Settlement agreement dated 14 Oct 2025 for a closed contractor injury claim. $1.0M paid on 2 Nov 2025; mutual release signed; no other open claims per counsel's letter.", why: "Documents the $1 add-back as genuinely one-time." },
  "parent-list": {
    id: "parent-list",
    kind: "data",
    response: "Re-cut by ultimate parent: Crestline Property Management Group 24.0% (three entities, one master service agreement renewing 30 Apr 2026); Halvorsen 6.5%; Northgate 5.5%; no other parent above 2%.",
    why: "Concentration was masked by subsidiaries. A 24% customer on 60-day notice is the main credit risk.",
    exhibit: exhibit({ id: "parents", title: "Diligence response · Customers by ultimate parent", kind: "customers", date: "2026-02-18", source: "Company CRM re-cut at lender request", unit: "% of FY2025 revenue", columns: ["Parent", "% revenue", "Entities"], rows: [row("p1", ["Crestline Property Management Group", "24.0%", "3"]), row("p2", ["Halvorsen Medical Campus", "6.5%", "1"]), row("p3", ["Northgate Housing Authority", "5.5%", "1"])] }),
  },
  renewals: { id: "renewals", kind: "risk", response: "Logo retention 93–95% a year. Two notices of cancellation in FY2025 (both small). Crestline's procurement team asked for 'updated pricing' in January; no formal notice yet.", why: "Early warning that the Crestline MSA may be put out to bid at the April renewal." },
  techs: { id: "techs", kind: "risk", response: "Attrition 24% vs ~15% industry; 18 open roles covered by overtime; wage inflation 4.5% in FY2025 and a union reopener in 2027.", why: "Margin pressure and service-level risk if the largest customer rebids." },
  capex: { id: "capex", kind: "data", response: "Maintenance capex ~2.4 a year plus 0.6 for growth vans. 40 vans (about a third of the fleet) are due for replacement in the next two years, adding about 0.5 a year.", why: "Supports a stress capex of ~3.5." },
  revolver: { id: "revolver", kind: "data", response: "Sponsor: “We'd consider a $10M revolver at the same spread and an equity cure right capped at two uses. We won't sign an unlimited support commitment.”", why: "Tells you which liquidity paths are actually available if cash runs short." },
  nwc: { id: "nwc", kind: "risk", response: "Working capital use is 1.5 in a normal year. In FY2023, when a large customer slowed payment during a rebid, it was 3.1.", why: "Supports a stress working capital use of ~3.0." },
};

export const SUMMIT_EVENT: CaseEvent = {
  id: "rebid",
  date: "2026-03-02",
  title: "Crestline puts its maintenance contracts out to rebid",
  body:
    "Crestline Property Management Group (24% of revenue across three subsidiaries) has issued a formal request for proposals covering all of its elevator maintenance. Summit may keep the account at lower prices or lose part of it. The same week, SOFR rose 50 basis points. Management's revised view of the next twelve months is below.",
  exhibit: exhibit({
    id: "rebid",
    title: "Notice · Crestline request for proposals and management's revised Year 1",
    kind: "notice",
    date: "2026-03-02",
    source: "Crestline procurement letter; Summit management update",
    unit: "USD millions",
    columns: ["Item", "Before", "After notice"],
    rows: [
      row("e1", ["Year 1 EBITDA", 25, 18], { status: "management" }),
      row("g", ["Growth from Year 2", "6%", "2%"], { status: "management" }),
      row("cx", ["Capex (van replacement pulled forward)", 3, 3.5], { status: "management" }),
      row("wc", ["Working capital use (slower Crestline payments)", 1.5, 3], { status: "management" }),
      row("tx", ["Cash taxes", 2.5, 1], { status: "management" }),
      row("sofr", ["SOFR", "4.00%", "4.50%"], { status: "reported" }),
      row("rec", ["Balloon collection (recovery overlay, separate from forecast)", "100%", "85%"], { status: "student" }),
    ],
  }),
  changes: { ebitda1: 18, growth: 0.02, capex: 3.5, nwc: 3, taxes: 1, baseRate: 0.045, recovery: 0.85 },
  changeNotes: ["Year 1 EBITDA 25 → 18", "Growth 6% → 2%", "Capex 3.0 → 3.5", "Working capital use 1.5 → 3.0", "Cash taxes 2.5 → 1.0", "SOFR 4.00% → 4.50% (cash rate 9.50%)", "Balloon collection 100% → 85% (overlay)"],
  question: "You still pass interest coverage. What exactly goes wrong first, and how much additional cash is needed?",
  paths: [
    { id: "support", label: "Sponsor commits equity to fund shortfalls", consequence: "Contractual payments continue; sponsor support appears as dated negative sponsor cash flows. Lender IRR ≈ 8.59% if 85% of the balloon is collected." },
    { id: "revolver", label: "Negotiate a revolver", consequence: "Draws fund the gap but add a super-senior claim and interest cost." },
    { id: "waiver", label: "Grant a covenant waiver only", consequence: "Cures the leverage breach on paper. It cannot create the missing $1 of cash, so the payment is still missed." },
    { id: "default", label: "No support: default and recovery", consequence: "Year 1 payment shortfall triggers default; recovery is paid in priority order and equity receives nothing." },
  ],
};

export const SUMMIT_INTERVIEW = [
  { q: "Why does interest coverage pass under the rebid stress while the borrower still can't pay?", a: "Coverage is EBITDA ÷ cash interest = 18 ÷ 9.5 = 1.89x, which ignores capex, working capital, taxes and scheduled principal. Cash after all of those is 18 − 9.5 − 3.5 − 3 − 1 − 2 = −1. A coverage test is not a liquidity test." },
  { q: "The sponsor offers to switch 2% of the cash coupon to PIK to ease Year 1. Good idea?", a: "It helps Year 1 cash by 2% × face (≈$2 at $100) but adds that amount plus compounding to the balloon. You trade a near-term liquidity problem for a larger refinancing problem when EBITDA growth is 2%. It can also lower realized returns if the larger balloon is less recoverable." },
  { q: "How much debt can Summit support at entry under the stress case?", a: "Three ceilings: leverage 5.0 × 18 = 90; coverage 18 ÷ (1.75 × 9.5%) = 108.3; cash break-even 10.5 ÷ (9.5% + 2%) = 91.3. The lowest, 90, binds — before any buffer. At 90 the borrower has zero EBITDA cushion to the leverage limit." },
  { q: "Why can a higher coupon reduce a lender's realized return?", a: "A higher coupon raises cash interest, which shrinks free cash flow, increases the chance of a funding gap or default, and lowers recovery. Contractual yield rises; expected collected yield can fall." },
  { q: "The seller says EBITDA is $25. What do you lend against and why?", a: "$23: the $1 legal add-back is documented (settlement agreement, paid, released); the $2 route savings has no signed plan and is a forecast, not earnings. At $250, $23 means the sponsor pays 10.87x, not 10.0x." },
];
