/**
 * Pure financial primitives for the Underwriting Lab. No framework imports, so tsx tests can load them.
 * Conventions: rates are decimals (0.09 = 9%). Amounts are numbers in the case's stated scale (usually $M).
 * Raw values keep full precision; rounding happens only in display (see format.ts).
 */

export type IrrResult =
  | { ok: true; rate: number; note?: string }
  | { ok: false; reason: "no_positive" | "no_negative" | "no_root" | "multiple_roots" | "nonconvergent"; message: string; roots?: number[] };

const EPS = 1e-12;

/** NPV of equal-period flows (flow t at end of period t, t=0 is today). */
export function npv(rate: number, flows: number[]): number {
  let s = 0;
  for (let t = 0; t < flows.length; t++) s += flows[t] / Math.pow(1 + rate, t);
  return s;
}

function signChanges(flows: number[]): number {
  let n = 0;
  let last = 0;
  for (const f of flows) {
    if (Math.abs(f) < EPS) continue;
    const s = Math.sign(f);
    if (last && s !== last) n++;
    last = s;
  }
  return n;
}

/** Find all sign changes of f on a grid over (-0.99, 10], then bisect each. */
function rootsOf(f: (r: number) => number): number[] {
  const grid: number[] = [];
  for (let r = -0.99; r < 0; r += 0.01) grid.push(r);
  for (let r = 0; r < 1; r += 0.0025) grid.push(r);
  for (let r = 1; r <= 10; r += 0.05) grid.push(r);
  const roots: number[] = [];
  let prevR = grid[0];
  let prevV = f(prevR);
  for (let i = 1; i < grid.length; i++) {
    const r = grid[i];
    const v = f(r);
    if (!Number.isFinite(v) || !Number.isFinite(prevV)) {
      prevR = r;
      prevV = v;
      continue;
    }
    if (Math.abs(v) < 1e-14) roots.push(r);
    else if (prevV * v < 0) {
      let lo = prevR;
      let hi = r;
      let flo = prevV;
      for (let k = 0; k < 200; k++) {
        const m = (lo + hi) / 2;
        const fm = f(m);
        if (flo * fm <= 0) hi = m;
        else {
          lo = m;
          flo = fm;
        }
        if (hi - lo < 1e-14) break;
      }
      roots.push((lo + hi) / 2);
    }
    prevR = r;
    prevV = v;
  }
  return roots.filter((r, i) => i === 0 || Math.abs(r - roots[i - 1]) > 1e-9);
}

function classify(flows: number[], f: (r: number) => number, label: string): IrrResult {
  const hasPos = flows.some((x) => x > EPS);
  const hasNeg = flows.some((x) => x < -EPS);
  if (!hasPos) return { ok: false, reason: "no_positive", message: "Full loss: no positive cash flows, so IRR is undefined." };
  if (!hasNeg) return { ok: false, reason: "no_negative", message: "No investment outflow, so IRR is undefined." };
  const roots = rootsOf(f);
  if (roots.length === 0) return { ok: false, reason: "no_root", message: `No ${label} rate solves NPV = 0 between −99% and 1,000%. Use NPV at the hurdle instead.` };
  if (roots.length > 1)
    return {
      ok: false,
      reason: "multiple_roots",
      roots,
      message: `The cash flows change sign ${signChanges(flows)} times and NPV = 0 at ${roots.length} rates, so a single IRR is ambiguous. Use NPV at the hurdle.`,
    };
  return { ok: true, rate: roots[0] };
}

/** Periodic IRR for equal periods. Returns the per-period rate. */
export function irr(flows: number[]): IrrResult {
  return classify(flows, (r) => npv(r, flows), "periodic");
}

export type DatedFlow = { date: string; amount: number };
const DAY_MS = 86_400_000;

/** Year fraction under ACT/365 from first to second ISO date. */
export function yearFrac(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS / 365;
}

export function xnpv(rate: number, flows: DatedFlow[]): number {
  if (!flows.length) return 0;
  const t0 = flows[0].date;
  return flows.reduce((s, f) => s + f.amount / Math.pow(1 + rate, yearFrac(t0, f.date)), 0);
}

/** Annual IRR on actual dates (ACT/365), with the same no-solution / multi-root detection. */
export function xirr(flows: DatedFlow[]): IrrResult {
  const sorted = [...flows].sort((a, b) => a.date.localeCompare(b.date));
  return classify(sorted.map((f) => f.amount), (r) => xnpv(r, sorted), "annual");
}

/** Converts a periodic rate to an effective annual rate. */
export function annualize(periodicRate: number, periodsPerYear: number): number {
  return Math.pow(1 + periodicRate, periodsPerYear) - 1;
}

/** MOIC = total returned / total contributed (both positive numbers). Null when nothing was contributed. */
export function moic(flows: number[]): number | null {
  const paid = flows.filter((x) => x < 0).reduce((s, x) => s - x, 0);
  const got = flows.filter((x) => x > 0).reduce((s, x) => s + x, 0);
  return paid > EPS ? got / paid : null;
}

/** Strict-priority waterfall: pays each claim in order until value runs out. */
export function priorityWaterfall(value: number, claims: { id: string; label: string; claim: number }[]) {
  let left = Math.max(0, value);
  const rows = claims.map((c) => {
    const paid = Math.min(left, Math.max(0, c.claim));
    left -= paid;
    return { ...c, paid, shortfall: c.claim - paid, recoveryPct: c.claim > EPS ? paid / c.claim : null };
  });
  return { rows, residual: left };
}

/** Losses absorbed bottom-up (equity first). Tranches listed senior → junior. */
export function lossAllocation(loss: number, tranches: { id: string; label: string; size: number }[]) {
  let left = Math.max(0, loss);
  const absorbed: Record<string, number> = {};
  for (let i = tranches.length - 1; i >= 0; i--) {
    const a = Math.min(left, tranches[i].size);
    absorbed[tranches[i].id] = a;
    left -= a;
  }
  return {
    rows: tranches.map((t) => ({ ...t, loss: absorbed[t.id], remaining: t.size - absorbed[t.id] })),
    unabsorbed: left,
  };
}

/** Signed headroom: max − actual for a ceiling, actual − min for a floor. */
export function headroom(actual: number, limit: number, kind: "max" | "min") {
  return kind === "max" ? limit - actual : actual - limit;
}

export function safeDiv(n: number, d: number): number | null {
  return Math.abs(d) < EPS ? null : n / d;
}
