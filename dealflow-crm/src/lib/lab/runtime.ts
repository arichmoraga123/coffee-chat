/**
 * Scenario resolution, mandate tests, sensitivities, reverse solver and "What changed?" bridges.
 * Pure and shared by the client workspace, the server grader and the tests, so every surface reads the
 * same versioned result.
 */
import { ENGINES } from "./engines";
import type { AttemptState, EngineResult, Inputs, LabCase, MandateTest, Metric, ScenarioId, Snapshot } from "./types";

export function engineFor(c: LabCase) {
  const e = ENGINES[c.engine];
  if (!e) throw new Error(`Unknown engine ${c.engine}`);
  return e;
}

export function compute(c: LabCase, inputs: Inputs): EngineResult {
  return engineFor(c).compute(inputs, c.data);
}

/** Normalized base input from accepted adjustments (e.g. EBITDA after the student's bridge decisions). */
export function adjustedValue(c: LabCase, adjustments: Record<string, "accept" | "challenge">): number | null {
  if (!c.adjustmentBase || !c.adjustments) return null;
  return c.adjustmentBase.reported + c.adjustments.reduce((s, a) => s + ((adjustments[a.id] ?? "accept") === "accept" ? a.amount : 0), 0);
}

export const SCENARIO_LABELS: Record<ScenarioId, string> = {
  base: "Base",
  downside: "Downside",
  upside: "Upside",
  custom: "Custom",
  event: "After event",
  seller: "Seller case",
};

export type EventLike = { changes: Partial<Inputs> } | null | undefined;

/** Authored inputs for a scenario before the student's overrides. */
export function authored(c: LabCase, id: ScenarioId, adjustments: Record<string, "accept" | "challenge"> = {}, event?: EventLike): Inputs {
  const base = { ...c.scenarios.base };
  const adj = adjustedValue(c, adjustments);
  if (adj !== null && c.adjustmentBase) base[c.adjustmentBase.input] = adj;
  if (id === "base" || id === "custom") return base;
  if (id === "seller") return { ...base, ...clean(c.scenarios.seller) };
  if (id === "downside") return { ...base, ...clean(c.scenarios.downside) };
  if (id === "upside") return { ...base, ...clean(c.scenarios.upside) };
  if (id === "event") return { ...base, ...clean(event?.changes) };
  return base;
}

function clean(p?: Partial<Inputs>): Inputs {
  const o: Inputs = {};
  if (p) for (const [k, v] of Object.entries(p)) if (typeof v === "number") o[k] = v;
  return o;
}

export function termKeys(c: LabCase) {
  return new Set(c.inputs.filter((i) => i.kind === "term" || i.kind === "deal").map((i) => i.key));
}

/**
 * Effective inputs: authored scenario → student operating overrides → contractual terms (shared across
 * scenarios so a signed term stays fixed unless an explicit restructuring changes it).
 * The seller case keeps the seller's own terms and numbers.
 */
export function effectiveInputs(c: LabCase, s: Pick<AttemptState, "overrides" | "terms" | "adjustments" | "customLinked">, id: ScenarioId, event?: EventLike): Inputs {
  const a = authored(c, id, s.adjustments, event);
  if (id === "seller") return a;
  const own = s.overrides[id] ?? {};
  const linked = id === "custom" && s.customLinked ? s.overrides.base ?? {} : {};
  const eventBase = id === "event" ? s.overrides.base ?? {} : {};
  // Event changes win over the student's base overrides only for the keys the event changes.
  const merged = { ...a, ...eventBase, ...(id === "event" ? clean(event?.changes) : {}), ...linked, ...own };
  const tk = termKeys(c);
  for (const [k, v] of Object.entries(s.terms ?? {})) if (tk.has(k) && typeof v === "number") merged[k] = v;
  return merged;
}

export function findMetric(r: EngineResult, id: string): Metric | undefined {
  return r.metrics.find((m) => m.id === id);
}
export function metricValue(r: EngineResult, id: string): number | null {
  return findMetric(r, id)?.value ?? null;
}

export type TestResult = MandateTest & { actual: number | null; pass: boolean | null; cushion: number | null };

/** Mandate tests with signed headroom (max − actual for a ceiling, actual − min for a floor). */
export function runTests(c: LabCase, r: EngineResult, only?: string[]): TestResult[] {
  return c.tests
    .filter((t) => !only || only.includes(t.id))
    .map((t) => {
      const actual = metricValue(r, t.metric);
      if (actual === null) return { ...t, actual, pass: false, cushion: null };
      const cushion = t.op === "<=" ? t.limit - actual : actual - t.limit;
      return { ...t, actual, pass: cushion >= -1e-9, cushion };
    });
}

export function passesAll(c: LabCase, r: EngineResult, only?: string[]) {
  return runTests(c, r, only).every((t) => t.pass);
}

export type Grid = { xs: number[]; ys: number[]; cells: { value: number | null; pass: boolean }[][] };

export function sensitivity(c: LabCase, inputs: Inputs, xKey: string, xs: number[], yKey: string, ys: number[], metricId: string): Grid {
  return {
    xs,
    ys,
    cells: ys.map((y) =>
      xs.map((x) => {
        const r = compute(c, { ...inputs, [xKey]: x, [yKey]: y });
        return { value: metricValue(r, metricId), pass: passesAll(c, r) };
      }),
    ),
  };
}

export type SolveResult =
  | { status: "solved"; value: number; failing: number | null; binding: string | null; feasible: [number, number]; result: EngineResult }
  | { status: "infeasible"; message: string }
  | { status: "unbounded"; value: number; message: string; feasible: [number, number] }
  | { status: "nonmonotonic"; value: number; intervals: [number, number][]; message: string; failing: number | null; binding: string | null };

/**
 * Highest (or lowest) value of one input that still passes the selected tests, all else fixed.
 * Scans the range first to detect infeasible, unbounded and non-monotonic shapes, then bisects the edge.
 */
export function solve(c: LabCase, inputs: Inputs, key: string, direction: "max" | "min", range: [number, number], tests?: string[]): SolveResult {
  const [lo, hi] = range;
  const N = 120;
  const pts = Array.from({ length: N + 1 }, (_, k) => lo + ((hi - lo) * k) / N);
  const ok = (v: number) => passesAll(c, compute(c, { ...inputs, [key]: v }), tests);
  const flags = pts.map(ok);
  if (!flags.some(Boolean)) return { status: "infeasible", message: `No value between ${lo} and ${hi} passes every test.` };
  const intervals: [number, number][] = [];
  let start: number | null = null;
  flags.forEach((f, k) => {
    if (f && start === null) start = pts[k];
    if (!f && start !== null) {
      intervals.push([start, pts[k - 1]]);
      start = null;
    }
  });
  if (start !== null) intervals.push([start, pts[N]]);
  const edgeIdx = direction === "max" ? flags.lastIndexOf(true) : flags.indexOf(true);
  const atBound = direction === "max" ? edgeIdx === N : edgeIdx === 0;
  if (atBound && intervals.length === 1) {
    const v = direction === "max" ? hi : lo;
    return { status: "unbounded", value: v, feasible: intervals[0], message: `Every value up to the search limit (${v}) passes. The tests do not bind in this range.` };
  }
  // Bisect between the last passing and the first failing grid point.
  let pass = pts[edgeIdx];
  let fail = direction === "max" ? pts[edgeIdx + 1] : pts[edgeIdx - 1];
  for (let k = 0; k < 60; k++) {
    const m = (pass + fail) / 2;
    if (ok(m)) pass = m;
    else fail = m;
  }
  const failRes = compute(c, { ...inputs, [key]: fail });
  const binding = runTests(c, failRes, tests).find((t) => !t.pass)?.label ?? null;
  const step = Math.abs(hi - lo) / N;
  const adjacent = direction === "max" ? pass + step : pass - step;
  if (intervals.length > 1)
    return {
      status: "nonmonotonic",
      value: pass,
      intervals,
      failing: adjacent,
      binding,
      message: `The tests pass on ${intervals.length} separate ranges, so there is no single cut-off. The ${direction === "max" ? "highest" : "lowest"} passing value is shown.`,
    };
  return { status: "solved", value: pass, failing: adjacent, binding, feasible: intervals[0], result: compute(c, { ...inputs, [key]: pass }) };
}

export type BridgeStep = { key: string; label: string; from: number; to: number; delta: number | null; isolated: number | null };

/**
 * Sequential bridge from snapshot A to snapshot B for one metric. Steps apply changed inputs in the panel
 * order (contract terms first, then operating assumptions). Contributions reconcile to the total by
 * construction; the interaction effect is total minus the sum of one-at-a-time effects.
 */
export function bridge(c: LabCase, a: Inputs, b: Inputs, metricId: string) {
  const order = [...c.inputs.filter((i) => i.kind !== "operating"), ...c.inputs.filter((i) => i.kind === "operating")];
  const changed = order.filter((i) => Math.abs((a[i.key] ?? 0) - (b[i.key] ?? 0)) > 1e-12);
  const start = metricValue(compute(c, a), metricId);
  const end = metricValue(compute(c, b), metricId);
  let cur = { ...a };
  let prev = start;
  const steps: BridgeStep[] = [];
  for (const i of changed) {
    cur = { ...cur, [i.key]: b[i.key] };
    const v = metricValue(compute(c, cur), metricId);
    const iso = metricValue(compute(c, { ...a, [i.key]: b[i.key] }), metricId);
    steps.push({
      key: i.key,
      label: i.label,
      from: a[i.key] ?? 0,
      to: b[i.key] ?? 0,
      delta: v !== null && prev !== null ? v - prev : null,
      isolated: iso !== null && start !== null ? iso - start : null,
    });
    prev = v;
  }
  const total = start !== null && end !== null ? end - start : null;
  const isoSum = steps.every((s) => s.isolated !== null) ? steps.reduce((s, x) => s + (x.isolated ?? 0), 0) : null;
  const interaction = total !== null && isoSum !== null ? total - isoSum : null;
  const reconciles = total !== null && steps.every((s) => s.delta !== null) ? Math.abs(steps.reduce((s, x) => s + (x.delta ?? 0), 0) - total) < 1e-9 : false;
  return { start, end, total, steps, interaction, reconciles };
}

export function snapshotInputs(c: LabCase, snap: Snapshot, scenario: ScenarioId = "base"): Inputs {
  return { ...(snap.inputs[scenario] ?? snap.inputs.base ?? c.scenarios.base), ...snap.terms };
}

export function defaultState(c: LabCase): AttemptState {
  const terms: Inputs = {};
  for (const i of c.inputs) if (i.kind === "term" || i.kind === "deal") terms[i.key] = c.scenarios.base[i.key];
  return {
    stage: "brief",
    adjustments: {},
    adjustmentNotes: {},
    concerns: [],
    pins: [],
    overrides: {},
    customLinked: true,
    terms,
    activeScenario: "base",
    compare: ["base", "downside"],
    selectedPeriod: 0,
    snapshots: [],
    memo: { action: "", amount: "", thesis: "", evidence: [], downside: "", mitigation: "", walkAway: "", changeMind: "" },
    challengeAnswers: {},
    notes: "",
  };
}
