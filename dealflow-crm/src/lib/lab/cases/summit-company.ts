import type { Adjustment, DiligenceRequest, Exhibit } from "../types";
import { exhibit, row } from "./helpers";

/**
 * Summit Elevator Services — shared company facts for the lender and buyout seats (as of 16 Feb 2026).
 * Fictional teaching case. All amounts USD millions unless stated.
 */
export const SUMMIT_AS_OF = "2026-02-16";

export const SUMMIT_EXHIBITS: Exhibit[] = [
  exhibit({
    id: "teaser",
    title: "Exhibit 1 · Financing request and transaction summary",
    kind: "teaser",
    date: "2026-02-09",
    source: "Granite Peak Partners (sponsor) financing memo",
    unit: "USD millions",
    intro:
      "Granite Peak Partners has signed an exclusivity letter to acquire Summit Elevator Services, a regional elevator and escalator maintenance company with 1,145 service accounts across four metro areas. The sponsor asks for a first-lien term loan to fund the purchase.",
    columns: ["Item", "Amount", "Basis"],
    rows: [
      row("ev", ["Enterprise value (cash-free, debt-free)", 250, "Purchase price"], { status: "contract" }),
      row("fees", ["Transaction fees", 5, "Uses at close"], { status: "contract" }),
      row("cash", ["Beginning cash requirement", 0, "Uses at close"], { status: "contract" }),
      row("face", ["First-lien term loan requested (face)", 100, "Sources at close"], { status: "contract" }),
      row("hold", ["Expected hold period", "5 years", "Sponsor plan"], { status: "management" }),
      row("ebitda", ["Seller-adjusted EBITDA", 25, "See Exhibit 3"], { status: "seller" }),
    ],
    footnotes: ["Lender credit committee meets in two weeks. The sponsor has another lender in the process."],
  }),
  exhibit({
    id: "income",
    title: "Exhibit 2 · Historical income statement",
    kind: "financials",
    date: "2026-01-31",
    source: "Audited FY2023–FY2024, FY2025 reviewed (fiscal year ends Dec 31)",
    unit: "USD millions",
    columns: ["Line", "FY2023", "FY2024", "FY2025"],
    rows: [
      row("rev", ["Revenue", 128.0, 136.0, 142.0], { status: "reported", emphasis: true }),
      row("rev-svc", ["  Service contract revenue", 104.3, 111.0, 116.4], { status: "reported", note: "82% of FY2025 revenue" }),
      row("rev-rep", ["  Repair and modernization", 23.7, 25.0, 25.6], { status: "reported" }),
      row("cos", ["Cost of services (technicians, parts)", -90.2, -95.6, -98.5], { status: "reported" }),
      row("gp", ["Gross profit", 37.8, 40.4, 43.5], { status: "reported" }),
      row("sga", ["SG&A excluding legal", -18.1, -19.2, -20.5], { status: "reported" }),
      row("legal", ["Legal matter expense", 0, -0.3, -1.0], { status: "reported" }),
      row("ebitda", ["Reported EBITDA", 19.7, 20.9, 22.0], { status: "reported", emphasis: true }),
      row("da", ["Depreciation and amortization", -2.6, -2.8, -3.0], { status: "reported" }),
      row("ebit", ["EBIT", 17.1, 18.1, 19.0], { status: "reported" }),
    ],
    footnotes: ["Reported EBITDA = gross profit − SG&A − legal expense. FY2025: 43.5 − 20.5 − 1.0 = 22.0."],
  }),
  exhibit({
    id: "qoe",
    title: "Exhibit 3 · Seller's EBITDA bridge (quality of earnings)",
    kind: "qoe",
    date: "2026-02-02",
    source: "Seller's banker; supporting documents in data room folder 4",
    unit: "USD millions, FY2025",
    columns: ["Item", "Amount", "Support offered"],
    rows: [
      row("reported", ["Reported EBITDA", 22.0, "Ties to Exhibit 2"], { status: "reported" }),
      row("legal", ["+ Closed legal matter (one-time)", 1.0, "Settlement agreement dated 14 Oct 2025; release signed; paid in full"], { status: "seller" }),
      row("route", ["+ Anticipated route-density savings", 2.0, "Management estimate; routing software under evaluation; no signed implementation plan"], { status: "management" }),
      row("adjusted", ["Seller-adjusted EBITDA", 25.0, "Basis for the $250 price (10.0x)"], { status: "seller", emphasis: true }),
    ],
  }),
  exhibit({
    id: "customers",
    title: "Exhibit 4 · Customers and contracts",
    kind: "customers",
    date: "2026-01-31",
    source: "Company CRM extract; master service agreements",
    unit: "% of FY2025 revenue",
    intro: "Service agreements renew annually and can be cancelled by the customer with 60 days' notice.",
    columns: ["Customer", "% revenue", "Contract renewal", "Notes"],
    rows: [
      row("c1", ["Crestline Residential LLC", "11.0%", "30 Apr 2026", "Master service agreement"], { status: "reported" }),
      row("c2", ["Crestline Commercial Partners", "8.0%", "30 Apr 2026", "Same MSA as above"], { status: "reported" }),
      row("c3", ["Halvorsen Medical Campus", "6.5%", "30 Sep 2026", "Includes two modernization projects"], { status: "reported" }),
      row("c4", ["Northgate Housing Authority", "5.5%", "31 Dec 2026", "Public bid every 3 years"], { status: "reported" }),
      row("c5", ["Harbor Crest Holdings", "5.0%", "30 Apr 2026", "Acquired by Crestline in 2024"], { status: "reported" }),
      row("rest", ["Remaining 1,140 accounts", "64.0%", "Staggered", "None above 1.5%"], { status: "reported" }),
      row("mix", ["Service contracts as share of revenue", "82%", "", "Repairs and modernization 18%"], { status: "reported" }),
    ],
    footnotes: ["Crestline Residential, Crestline Commercial and Harbor Crest are subsidiaries of Crestline Property Management Group (24.0% combined). The list is sorted by legal entity, not by parent."],
  }),
  exhibit({
    id: "ops",
    title: "Exhibit 5 · Receivables aging and technician staffing",
    kind: "other",
    date: "2026-01-31",
    source: "Company management accounts",
    unit: "USD millions; headcount",
    columns: ["Item", "Value", "Comment"],
    rows: [
      row("ar-cur", ["Receivables: current", 14.1, ""], { status: "reported" }),
      row("ar-31", ["Receivables: 31–60 days", 3.2, ""], { status: "reported" }),
      row("ar-61", ["Receivables: 61–90 days", 1.4, ""], { status: "reported" }),
      row("ar-90", ["Receivables: over 90 days", 0.9, "0.6 owed by Crestline entities"], { status: "reported" }),
      row("techs", ["Field technicians", 212, "18 open requisitions"], { status: "reported" }),
      row("attr", ["Technician attrition (trailing 12 months)", "24%", "Industry ~15%"], { status: "reported" }),
      row("ot", ["Overtime share of technician hours", "11%", "Up from 7% in FY2023"], { status: "reported" }),
      row("capex", ["Annual capex (vans, tools)", 3.0, "Fleet average age 6.1 years"], { status: "management" }),
    ],
  }),
  exhibit({
    id: "terms",
    title: "Exhibit 6 · Indicative term sheet and seller case",
    kind: "terms",
    date: "2026-02-09",
    source: "Sponsor's proposed term sheet; management forecast",
    unit: "USD millions; rates annual",
    columns: ["Term", "Proposed", "Convention"],
    rows: [
      row("t-face", ["Facility", "$100 first-lien term loan", "Face amount"], { status: "contract" }),
      row("t-oid", ["Original issue discount", "2.00%", "Lender funds face × 98%"], { status: "contract" }),
      row("t-cash", ["Cash interest", "SOFR 4.00% + 5.00% (floor 1.00%) = 9.00%", "On opening principal, paid at year-end"], { status: "contract" }),
      row("t-pik", ["PIK interest", "1.00% in addition to cash", "On opening principal; added to principal"], { status: "contract" }),
      row("t-amort", ["Mandatory amortization", "2% of original face per year", "Paid at year-end"], { status: "contract" }),
      row("t-sweep", ["Excess cash sweep", "50%", "Of positive cash after scheduled principal"], { status: "contract" }),
      row("t-cov", ["Financial covenants", "Max gross leverage 5.00x; min cash interest coverage 1.75x", "Pro forma at close and annually before maturity"], { status: "contract" }),
      row("t-mat", ["Maturity", "5 years; balloon at maturity", ""], { status: "contract" }),
      row("s-ebitda", ["Seller case: Year 1 EBITDA", 25, "Grows 6% a year from Year 2"], { status: "seller" }),
      row("s-capex", ["Seller case: capex", 3.0, "Flat"], { status: "seller" }),
      row("s-nwc", ["Seller case: working capital use", 1.5, "Flat"], { status: "seller" }),
      row("s-tax", ["Seller case: cash taxes", 2.5, "Flat"], { status: "seller" }),
    ],
  }),
];

export const SUMMIT_ADJUSTMENTS: Adjustment[] = [
  { id: "legal", label: "Closed legal matter", amount: 1, evidence: "Settlement agreement dated 14 Oct 2025; paid; release signed.", exhibit: "qoe", row: "legal", documented: true },
  { id: "route", label: "Anticipated route-density savings", amount: 2, evidence: "Management estimate; no signed implementation plan.", exhibit: "qoe", row: "route", documented: false },
];

export const SUMMIT_DILIGENCE: DiligenceRequest[] = [
  { id: "route-plan", question: "Send the signed implementation plan and vendor quotes behind the $2M route savings.", category: "financial" },
  { id: "settlement", question: "Send the legal settlement agreement and proof of payment.", category: "legal" },
  { id: "parent-list", question: "Re-cut the customer list by ultimate parent company.", category: "commercial" },
  { id: "renewals", question: "Provide three years of renewals, cancellations and notices received.", category: "commercial" },
  { id: "techs", question: "Explain technician attrition, open roles and wage inflation.", category: "operational" },
  { id: "capex", question: "Split capex between maintenance and growth; when are vans due for replacement?", category: "operational" },
  { id: "revolver", question: "Will the sponsor commit a revolver or equity cure for liquidity shortfalls?", category: "financial" },
  { id: "nwc", question: "Why does working capital use vary? What if large customers pay slower?", category: "financial" },
];
