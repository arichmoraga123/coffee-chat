/**
 * Two-to-five-minute drills generated from a missed concept, with fresh but internally consistent numbers.
 * Seeded so a drill can be replayed exactly. The answer is computed here from the generated inputs with a direct
 * formula (independent of the case engines).
 */
import type { Unit } from "./types";

export type Drill = {
  concept: string;
  title: string;
  prompt: string;
  givens: { label: string; value: number; unit: Unit }[];
  answer: number;
  unit: Unit;
  tolerance: { abs?: number; rel?: number };
  explanation: string;
  worked: string;
};

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r: () => number, lo: number, hi: number, step: number) => lo + Math.round((r() * (hi - lo)) / step) * step;
const f2 = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: 4 });

type Gen = (r: () => number) => Omit<Drill, "concept">;

const GENS: Record<string, { title: string; skill: string; gen: Gen }> = {
  fcf: {
    title: "Free cash flow before principal",
    skill: "Free cash flow",
    gen: (r) => {
      const e = pick(r, 12, 40, 0.5), face = pick(r, 40, 160, 5), rate = pick(r, 0.07, 0.11, 0.0025), pik = pick(r, 0, 0.02, 0.005), cx = pick(r, 1, 5, 0.5), wc = pick(r, 0, 3, 0.5), tx = pick(r, 0.5, 4, 0.5);
      const ans = e - rate * face - cx - wc - tx;
      return { title: "Free cash flow before principal", prompt: "What is free cash flow before principal?", givens: [{ label: "EBITDA", value: e, unit: "usd_m" }, { label: "Face debt", value: face, unit: "usd_m" }, { label: "Cash interest rate", value: rate, unit: "pct" }, { label: "PIK rate", value: pik, unit: "pct" }, { label: "Capex", value: cx, unit: "usd_m" }, { label: "Working capital use", value: wc, unit: "usd_m" }, { label: "Cash taxes", value: tx, unit: "usd_m" }], answer: ans, unit: "usd_m", tolerance: { abs: 0.01 }, explanation: "PIK is non-cash, so it is not subtracted.", worked: `${f2(e)} − ${f2(rate * face)} − ${f2(cx)} − ${f2(wc)} − ${f2(tx)} = ${f2(ans)}` };
    },
  },
  sweep: {
    title: "Cash sweep",
    skill: "Lender cash flows",
    gen: (r) => {
      const fcf = pick(r, 4, 20, 0.5), am = pick(r, 1, 3, 0.5), s = pick(r, 0.25, 0.75, 0.25);
      const ans = Math.max(0, s * (fcf - am));
      return { title: "Cash sweep", prompt: "How much does the sweep prepay this year?", givens: [{ label: "FCF before principal", value: fcf, unit: "usd_m" }, { label: "Scheduled amortization", value: am, unit: "usd_m" }, { label: "Sweep %", value: s, unit: "pct" }], answer: ans, unit: "usd_m", tolerance: { abs: 0.01 }, explanation: "The sweep applies only to positive cash after scheduled principal.", worked: `${f2(s * 100)}% × (${f2(fcf)} − ${f2(am)}) = ${f2(ans)}` };
    },
  },
  multiple: {
    title: "Effective purchase multiple",
    skill: "Valuation multiples",
    gen: (r) => {
      const ev = pick(r, 100, 600, 10), rep = pick(r, 10, 50, 1), doc = pick(r, 0.5, 3, 0.5), und = pick(r, 0.5, 4, 0.5);
      const ans = ev / (rep + doc);
      return { title: "Effective purchase multiple", prompt: `The seller quotes ${f2(ev / (rep + doc + und))}x on adjusted EBITDA. What multiple are you paying on documented EBITDA?`, givens: [{ label: "Enterprise value", value: ev, unit: "usd_m" }, { label: "Reported EBITDA", value: rep, unit: "usd_m" }, { label: "Documented add-back", value: doc, unit: "usd_m" }, { label: "Undocumented add-back", value: und, unit: "usd_m" }], answer: ans, unit: "x", tolerance: { abs: 0.01 }, explanation: "Only documented add-backs belong in the denominator.", worked: `${f2(ev)} ÷ (${f2(rep)} + ${f2(doc)}) = ${f2(ans)}x` };
    },
  },
  leverage: {
    title: "Leverage and cushion",
    skill: "Leverage and coverage",
    gen: (r) => {
      const face = pick(r, 40, 200, 5), e = pick(r, 10, 40, 0.5);
      const ans = face / e;
      return { title: "Leverage", prompt: "What is gross leverage?", givens: [{ label: "Face debt", value: face, unit: "usd_m" }, { label: "EBITDA", value: e, unit: "usd_m" }], answer: ans, unit: "x", tolerance: { abs: 0.005 }, explanation: "Covenants test the face claim, not funded proceeds.", worked: `${f2(face)} ÷ ${f2(e)} = ${f2(ans)}x` };
    },
  },
  maxdebt: {
    title: "Maximum debt",
    skill: "Debt capacity",
    gen: (r) => {
      const e = pick(r, 10, 40, 0.5), L = pick(r, 4, 6, 0.25), C = pick(r, 1.5, 2.5, 0.25), rate = pick(r, 0.07, 0.11, 0.005), am = pick(r, 0.01, 0.05, 0.01), pre = e * pick(r, 0.4, 0.7, 0.05);
      const ans = Math.min(L * e, e / (C * rate), pre / (rate + am));
      return { title: "Maximum debt", prompt: "What is the maximum debt before any buffer (leverage, coverage and cash break-even)?", givens: [{ label: "EBITDA", value: e, unit: "usd_m" }, { label: "Max leverage", value: L, unit: "x" }, { label: "Min coverage", value: C, unit: "x" }, { label: "Cash rate", value: rate, unit: "pct" }, { label: "Amortization %", value: am, unit: "pct" }, { label: "Pre-debt cash flow", value: pre, unit: "usd_m" }], answer: ans, unit: "usd_m", tolerance: { rel: 0.002 }, explanation: "The tightest of three ceilings binds.", worked: `min(${f2(L * e)}, ${f2(e / (C * rate))}, ${f2(pre / (rate + am))}) = ${f2(ans)}` };
    },
  },
  pik: {
    title: "PIK accrual",
    skill: "PIK mechanics",
    gen: (r) => {
      const p = pick(r, 50, 150, 5), k = pick(r, 0.01, 0.04, 0.005), am = pick(r, 0, 3, 0.5);
      const ans = p + k * p - am;
      return { title: "PIK accrual", prompt: "What is closing principal (no sweep)?", givens: [{ label: "Opening principal", value: p, unit: "usd_m" }, { label: "PIK rate", value: k, unit: "pct" }, { label: "Scheduled amortization", value: am, unit: "usd_m" }], answer: ans, unit: "usd_m", tolerance: { abs: 0.01 }, explanation: "PIK accrues on opening principal and is added to principal.", worked: `${f2(p)} + ${f2(k * p)} − ${f2(am)} = ${f2(ans)}` };
    },
  },
  adjustments: {
    title: "Normalized EBITDA",
    skill: "EBITDA quality",
    gen: (r) => {
      const rep = pick(r, 10, 60, 0.5), doc = pick(r, 0.5, 3, 0.5), und = pick(r, 0.5, 4, 0.5);
      return { title: "Normalized EBITDA", prompt: "Reported EBITDA plus a documented one-time cost and an undocumented 'run-rate' saving. What EBITDA do you underwrite?", givens: [{ label: "Reported EBITDA", value: rep, unit: "usd_m" }, { label: "Documented one-time cost", value: doc, unit: "usd_m" }, { label: "Run-rate savings (no plan)", value: und, unit: "usd_m" }], answer: rep + doc, unit: "usd_m", tolerance: { abs: 0.01 }, explanation: "Add back what is historical, one-time and evidenced.", worked: `${f2(rep)} + ${f2(doc)} = ${f2(rep + doc)}` };
    },
  },
  sources_uses: {
    title: "Sources and uses",
    skill: "Sources and uses",
    gen: (r) => {
      const ev = pick(r, 100, 500, 5), fees = pick(r, 2, 10, 0.5), face = pick(r, 40, 250, 5), oid = pick(r, 0, 0.03, 0.005);
      const ans = ev + fees - face * (1 - oid);
      return { title: "Sponsor equity", prompt: "How much equity does the sponsor write?", givens: [{ label: "Price", value: ev, unit: "usd_m" }, { label: "Fees", value: fees, unit: "usd_m" }, { label: "Face debt", value: face, unit: "usd_m" }, { label: "OID", value: oid, unit: "pct" }], answer: ans, unit: "usd_m", tolerance: { abs: 0.01 }, explanation: "Debt funds face × (1 − OID); equity fills the rest of uses.", worked: `${f2(ev)} + ${f2(fees)} − ${f2(face * (1 - oid))} = ${f2(ans)}` };
    },
  },
  irr: {
    title: "IRR from a multiple",
    skill: "Return math",
    gen: (r) => {
      const m = pick(r, 1.3, 3.5, 0.1), n = pick(r, 3, 7, 1);
      const ans = Math.pow(m, 1 / n) - 1;
      return { title: "IRR from a multiple", prompt: "One outflow, one inflow. What is the annual IRR?", givens: [{ label: "MOIC", value: m, unit: "x" }, { label: "Years", value: n, unit: "years" }], answer: ans, unit: "pct", tolerance: { abs: 0.0005 }, explanation: "IRR = MOIC^(1/years) − 1 when there are no interim flows.", worked: `${f2(m)}^(1/${n}) − 1 = ${f2(ans * 100)}%` };
    },
  },
  discount_nav: {
    title: "Discount to adjusted NAV",
    skill: "Secondary pricing",
    gen: (r) => {
      const nav = pick(r, 50, 200, 5), p = pick(r, 0.6, 0.95, 0.01), calls = pick(r, 0, 10, 1), dists = pick(r, 0, 15, 1);
      const adj = nav + calls - dists, price = p * nav + calls - dists;
      return { title: "Discount to adjusted NAV", prompt: "Price is quoted on reference NAV with dollar-for-dollar adjustments. What is the discount to adjusted NAV?", givens: [{ label: "Reference NAV", value: nav, unit: "usd_m" }, { label: "Price (% of reference)", value: p, unit: "pct" }, { label: "Calls since reference (paid by seller)", value: calls, unit: "usd_m" }, { label: "Distributions since (received by seller)", value: dists, unit: "usd_m" }], answer: 1 - price / adj, unit: "pct", tolerance: { abs: 0.0005 }, explanation: "Adjust both NAV and price for post-reference flows.", worked: `1 − ${f2(price)} ÷ ${f2(adj)} = ${f2((1 - price / adj) * 100)}%` };
    },
  },
  retention: {
    title: "Net revenue retention",
    skill: "SaaS metrics",
    gen: (r) => {
      const o = pick(r, 5, 50, 0.5), ch = o * pick(r, 0.03, 0.15, 0.01), co = o * pick(r, 0, 0.08, 0.01), ex = o * pick(r, 0.05, 0.3, 0.01), nw = pick(r, 1, 10, 0.5);
      const ans = (o - ch - co + ex) / o;
      return { title: "Net revenue retention", prompt: "What is net revenue retention?", givens: [{ label: "Opening ARR", value: o, unit: "usd_m" }, { label: "Churn", value: ch, unit: "usd_m" }, { label: "Contraction", value: co, unit: "usd_m" }, { label: "Expansion", value: ex, unit: "usd_m" }, { label: "New logos", value: nw, unit: "usd_m" }], answer: ans, unit: "pct", tolerance: { abs: 0.0005 }, explanation: "New logos are excluded from retention.", worked: `(${f2(o)} − ${f2(ch)} − ${f2(co)} + ${f2(ex)}) ÷ ${f2(o)} = ${f2(ans * 100)}%` };
    },
  },
  dscr: {
    title: "Debt service coverage",
    skill: "Real estate debt",
    gen: (r) => {
      const noi = pick(r, 0.5, 5, 0.05), ds = noi / pick(r, 1.0, 1.8, 0.05);
      return { title: "DSCR", prompt: "What is debt service coverage?", givens: [{ label: "NOI", value: noi, unit: "usd_m" }, { label: "Annual debt service", value: ds, unit: "usd_m" }], answer: noi / ds, unit: "x", tolerance: { abs: 0.005 }, explanation: "NOI ÷ total debt service (interest + principal).", worked: `${f2(noi)} ÷ ${f2(ds)} = ${f2(noi / ds)}x` };
    },
  },
  loan_sizing: {
    title: "Loan sizing",
    skill: "Real estate credit",
    gen: (r) => {
      const v = pick(r, 10, 80, 1), noi = v * pick(r, 0.05, 0.08, 0.0025), ltv = pick(r, 0.55, 0.7, 0.05), dy = pick(r, 0.08, 0.11, 0.005), dscr = pick(r, 1.2, 1.5, 0.05), rate = pick(r, 0.06, 0.09, 0.0025);
      const ans = Math.min(ltv * v, noi / dy, noi / (dscr * rate));
      return { title: "Loan sizing", prompt: "Interest-only loan. What is the maximum loan?", givens: [{ label: "Value", value: v, unit: "usd_m" }, { label: "NOI", value: noi, unit: "usd_m" }, { label: "Max LTV", value: ltv, unit: "pct" }, { label: "Min debt yield", value: dy, unit: "pct" }, { label: "Min DSCR", value: dscr, unit: "x" }, { label: "Interest rate", value: rate, unit: "pct" }], answer: ans, unit: "usd_m", tolerance: { rel: 0.002 }, explanation: "Size to the tightest constraint.", worked: `min(${f2(ltv * v)}, ${f2(noi / dy)}, ${f2(noi / (dscr * rate))}) = ${f2(ans)}` };
    },
  },
  cap_rate: {
    title: "Exit value from forward NOI",
    skill: "Real estate valuation",
    gen: (r) => {
      const noi = pick(r, 0.5, 6, 0.05), cap = pick(r, 0.045, 0.08, 0.0025), sc = pick(r, 0.01, 0.03, 0.005), debt = noi / cap * pick(r, 0.3, 0.6, 0.05);
      const ans = (noi / cap) * (1 - sc) - debt;
      return { title: "Net equity at sale", prompt: "What net equity does the sale produce?", givens: [{ label: "Next-year NOI", value: noi, unit: "usd_m" }, { label: "Exit cap", value: cap, unit: "pct" }, { label: "Selling costs", value: sc, unit: "pct" }, { label: "Loan balance", value: debt, unit: "usd_m" }], answer: ans, unit: "usd_m", tolerance: { rel: 0.002 }, explanation: "Value = forward NOI ÷ cap; deduct costs and debt once.", worked: `${f2(noi)} ÷ ${f2(cap)} × (1 − ${f2(sc)}) − ${f2(debt)} = ${f2(ans)}` };
    },
  },
  borrowing_base: {
    title: "Borrowing base",
    skill: "Asset-based lending",
    gen: (r) => {
      const ar = pick(r, 10, 60, 1), ia = pick(r, 0.75, 0.9, 0.05), inv = pick(r, 5, 30, 1), iv = pick(r, 0.4, 0.6, 0.05), res = pick(r, 0, 4, 0.5);
      const ans = ia * ar + iv * inv - res;
      return { title: "Borrowing base", prompt: "What is the net borrowing base?", givens: [{ label: "Eligible receivables", value: ar, unit: "usd_m" }, { label: "AR advance rate", value: ia, unit: "pct" }, { label: "Eligible inventory", value: inv, unit: "usd_m" }, { label: "Inventory advance rate", value: iv, unit: "pct" }, { label: "Reserves", value: res, unit: "usd_m" }], answer: ans, unit: "usd_m", tolerance: { abs: 0.01 }, explanation: "Advance against eligible collateral, then subtract reserves.", worked: `${f2(ia)} × ${f2(ar)} + ${f2(iv)} × ${f2(inv)} − ${f2(res)} = ${f2(ans)}` };
    },
  },
  waterfall: {
    title: "Recovery per dollar of claim",
    skill: "Priority waterfalls",
    gen: (r) => {
      const v = pick(r, 50, 200, 5), a = pick(r, 30, 100, 5), b = pick(r, 20, 100, 5);
      const second = Math.max(0, Math.min(b, v - a));
      return { title: "Second-lien recovery", prompt: "Strict priority. What does the second lien recover per dollar of claim?", givens: [{ label: "Distributable value", value: v, unit: "usd_m" }, { label: "First lien claim", value: a, unit: "usd_m" }, { label: "Second lien claim", value: b, unit: "usd_m" }], answer: second / b, unit: "cents", tolerance: { abs: 0.0005 }, explanation: "Senior claims are paid in full before juniors receive anything.", worked: `min(${f2(b)}, ${f2(v)} − ${f2(a)}) ÷ ${f2(b)} = ${f2((second / b) * 100)}¢` };
    },
  },
  ownership: {
    title: "Dilution",
    skill: "Cap tables",
    gen: (r) => {
      const inv = pick(r, 1, 10, 0.5), pre = pick(r, 4, 40, 1), next = pick(r, 0.1, 0.3, 0.05);
      const own = inv / (pre + inv), ans = own * (1 - next);
      return { title: "Ownership after the next round", prompt: "What do you own after the next round (no pro rata)?", givens: [{ label: "Investment", value: inv, unit: "usd_m" }, { label: "Pre-money", value: pre, unit: "usd_m" }, { label: "Next round sells (% of post)", value: next, unit: "pct" }], answer: ans, unit: "pct", tolerance: { abs: 0.0005 }, explanation: "Ownership = investment ÷ post-money, then scaled by (1 − new %).", worked: `${f2(inv)} ÷ ${f2(pre + inv)} × (1 − ${f2(next)}) = ${f2(ans * 100)}%` };
    },
  },
  merger_arb: {
    title: "Implied close probability",
    skill: "Merger arbitrage",
    gen: (r) => {
      const deal = pick(r, 20, 120, 1), brk = deal * pick(r, 0.55, 0.85, 0.05), cur = brk + (deal - brk) * pick(r, 0.5, 0.95, 0.05);
      const ans = (cur - brk) / (deal - brk);
      return { title: "Implied close probability", prompt: "What close probability is the market pricing (ignore carry)?", givens: [{ label: "Deal price", value: deal, unit: "usd" }, { label: "Break price", value: brk, unit: "usd" }, { label: "Current price", value: cur, unit: "usd" }], answer: ans, unit: "pct", tolerance: { abs: 0.0005 }, explanation: "(Current − break) ÷ (deal − break).", worked: `(${f2(cur)} − ${f2(brk)}) ÷ (${f2(deal)} − ${f2(brk)}) = ${f2(ans * 100)}%` };
    },
  },
  tvpi: {
    title: "Fund multiples",
    skill: "Fund metrics",
    gen: (r) => {
      const c = pick(r, 20, 100, 1), d = c * pick(r, 0.1, 1.2, 0.05), n = c * pick(r, 0.2, 1.2, 0.05);
      return { title: "TVPI", prompt: "What is TVPI?", givens: [{ label: "Contributions", value: c, unit: "usd_m" }, { label: "Distributions", value: d, unit: "usd_m" }, { label: "NAV", value: n, unit: "usd_m" }], answer: (d + n) / c, unit: "x", tolerance: { abs: 0.005 }, explanation: "TVPI = DPI + RVPI.", worked: `(${f2(d)} + ${f2(n)}) ÷ ${f2(c)} = ${f2((d + n) / c)}x` };
    },
  },
  runway: {
    title: "Runway",
    skill: "Liquidity",
    gen: (r) => {
      const cash = pick(r, 3, 30, 0.5), burn = pick(r, 0.2, 2, 0.05), min = pick(r, 0, 2, 0.5);
      const ans = Math.floor((cash - min) / burn);
      return { title: "Months before a minimum-cash breach", prompt: "Flat burn. In how many full months can the company operate before cash would fall below the minimum?", givens: [{ label: "Cash", value: cash, unit: "usd_m" }, { label: "Monthly burn", value: burn, unit: "usd_m" }, { label: "Minimum cash", value: min, unit: "usd_m" }], answer: ans, unit: "months", tolerance: { abs: 0.01 }, explanation: "Months of cover above the covenant floor, rounded down.", worked: `floor((${f2(cash)} − ${f2(min)}) ÷ ${f2(burn)}) = ${ans}` };
    },
  },
  sculpt: {
    title: "Sculpted debt service",
    skill: "Project finance",
    gen: (r) => {
      const cf = pick(r, 5, 40, 0.5), d = pick(r, 1.2, 1.6, 0.05), i = cf * pick(r, 0.1, 0.3, 0.05);
      const ans = cf / d - i;
      return { title: "Sculpted principal", prompt: "What principal can be repaid this year?", givens: [{ label: "CFADS", value: cf, unit: "usd_m" }, { label: "Target DSCR", value: d, unit: "x" }, { label: "Interest", value: i, unit: "usd_m" }], answer: ans, unit: "usd_m", tolerance: { abs: 0.01 }, explanation: "Debt service = CFADS ÷ DSCR; principal = service − interest.", worked: `${f2(cf)} ÷ ${f2(d)} − ${f2(i)} = ${f2(ans)}` };
    },
  },
  tranche_loss: {
    title: "Tranche losses",
    skill: "Structured credit",
    gen: (r) => {
      const e = pick(r, 5, 15, 1), m = pick(r, 10, 25, 1), loss = pick(r, 5, 35, 1);
      const ans = Math.max(0, Math.min(m, loss - e));
      return { title: "Mezzanine loss", prompt: "Losses are absorbed bottom-up. How much does the mezzanine lose?", givens: [{ label: "Equity tranche", value: e, unit: "usd_m" }, { label: "Mezzanine tranche", value: m, unit: "usd_m" }, { label: "Net collateral losses", value: loss, unit: "usd_m" }], answer: ans, unit: "usd_m", tolerance: { abs: 0.01 }, explanation: "Equity absorbs first; mezzanine takes the rest up to its size.", worked: `min(${f2(m)}, max(0, ${f2(loss)} − ${f2(e)})) = ${f2(ans)}` };
    },
  },
};

export const DRILL_CONCEPTS = Object.entries(GENS).map(([id, g]) => ({ id, title: g.title, skill: g.skill }));

export function makeDrill(concept: string, seed: number): Drill | null {
  const g = GENS[concept];
  if (!g) return null;
  return { concept, ...g.gen(rng(seed)) };
}
