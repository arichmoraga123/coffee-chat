/**
 * Validates every playable Underwriting Lab case against the authoring contract (see docs/underwriting-lab.md).
 * Run: npx tsx scripts/validate-lab-cases.ts
 */
import { CASES } from "../src/lib/lab/cases";
import { KEYS } from "../src/lib/lab/keys";
import { authored, compute, findMetric, runTests } from "../src/lib/lab/runtime";
import { ENGINES } from "../src/lib/lab/engines";
import type { CheckpointCategory } from "../src/lib/lab/types";

let errors = 0;
let checkedFixtures = 0;
const err = (c: string, m: string) => {
  errors++;
  console.error(`✗ ${c}: ${m}`);
};

const ids = new Set<string>();
for (const c of CASES) {
  if (ids.has(c.id)) err(c.id, "duplicate id");
  ids.add(c.id);
  const k = KEYS[c.id];
  if (!k) {
    err(c.id, "no answer key");
    continue;
  }
  if (!ENGINES[c.engine]) err(c.id, `unknown engine ${c.engine}`);
  if (c.exhibits.length < 3 || c.exhibits.length > 6) err(c.id, `needs 3–6 exhibits (has ${c.exhibits.length})`);
  const rowIds = new Set(c.exhibits.flatMap((e) => [...e.rows.map((r) => `${e.id}:${r.id}`), ...(e.footnotes ?? []).map((_, i) => `${e.id}:fn${i}`)]));
  for (const e of c.exhibits) {
    if (!e.date || !e.source || !e.unit) err(c.id, `exhibit ${e.id} needs date, source and unit`);
    for (const r of e.rows) if (r.cells.length !== e.columns.length) err(c.id, `exhibit ${e.id} row ${r.id} has ${r.cells.length} cells for ${e.columns.length} columns`);
  }
  if (c.diligence.length < 6) err(c.id, "needs ≥ 6 diligence requests");
  for (const d of c.diligence) if (!k.diligence[d.id]) err(c.id, `diligence ${d.id} has no authored response`);
  const kinds = new Set(Object.values(k.diligence).map((d) => d.kind));
  for (const kind of ["data", "risk", "unavailable"]) if (!kinds.has(kind as "data")) err(c.id, `diligence responses need at least one '${kind}'`);
  const cats = new Set(c.checkpoints.map((x) => x.category));
  for (const cat of ["read", "calculate", "forecast", "risk", "terms", "defend"] as CheckpointCategory[]) if (!cats.has(cat)) err(c.id, `missing checkpoint category ${cat}`);
  const ckinds = new Set(c.checkpoints.map((x) => x.kind));
  if (!ckinds.has("numeric")) err(c.id, "needs a numeric/formula checkpoint");
  if (!ckinds.has("evidence")) err(c.id, "needs an evidence-selection checkpoint");
  if (!ckinds.has("terms")) err(c.id, "needs an interactive structuring checkpoint");
  if (!ckinds.has("text")) err(c.id, "needs an open-ended defense");
  if (!ckinds.has("prediction")) err(c.id, "needs a prediction before the downside");
  for (const cp of c.checkpoints) {
    const ck = k.checkpoints[cp.id];
    if (!ck) {
      err(c.id, `checkpoint ${cp.id} has no key`);
      continue;
    }
    if (ck.kind !== cp.kind) err(c.id, `checkpoint ${cp.id} kind ${cp.kind} vs key ${ck.kind}`);
    if (!ck.hints || ck.hints.length !== 3 || ck.hints.some((h) => h.trim().length < 5)) err(c.id, `checkpoint ${cp.id} needs three hints`);
    if (ck.kind === "evidence") for (const r of [...ck.required, ...(ck.alternatives ?? []).flat()]) if (!rowIds.has(r)) err(c.id, `checkpoint ${cp.id} evidence ${r} is not an exhibit row`);
    if (ck.kind === "choice") for (const id of ck.correct) if (!cp.options?.some((o) => o.id === id)) err(c.id, `checkpoint ${cp.id} correct option ${id} missing`);
    if ((cp.kind === "numeric" || cp.kind === "prediction") && !cp.unit) err(c.id, `checkpoint ${cp.id} needs a unit`);
    if (cp.kind === "text" && !(cp.rubric?.length ?? 0)) err(c.id, `checkpoint ${cp.id} needs a rubric`);
  }
  const keys = new Set(c.inputs.map((i) => i.key));
  for (const i of c.inputs) {
    if (typeof c.scenarios.base[i.key] !== "number") err(c.id, `base scenario missing ${i.key}`);
    if (i.source && !rowIds.has(`${i.source.exhibit}:${i.source.row}`)) err(c.id, `input ${i.key} source ${i.source.exhibit}:${i.source.row} not found`);
  }
  for (const s of ["downside", "upside"] as const) for (const kk of Object.keys(c.scenarios[s])) if (!keys.has(kk)) err(c.id, `${s} sets unknown input ${kk}`);
  for (const kk of Object.keys(k.event.changes)) if (!keys.has(kk)) err(c.id, `event changes unknown input ${kk}`);
  if (k.event.paths.length < 2) err(c.id, "event needs two response paths");
  if (k.interview.length < 5) err(c.id, "needs ≥ 5 interview questions");
  if (k.fallbackChallenges.length < 2) err(c.id, "needs ≥ 2 fallback challenges");
  if (c.personas.length < 3) err(c.id, "needs ≥ 3 personas");
  if (!sensibleKey(c.sensitivity.x.key, keys) || !sensibleKey(c.sensitivity.y.key, keys)) err(c.id, "sensitivity axes must be inputs");
  for (const s of c.solvers) if (!keys.has(s.input)) err(c.id, `solver ${s.id} input ${s.input} unknown`);
  // Engine runs on every authored scenario and the event, with the headline metrics present.
  for (const sid of ["base", "downside", "upside", "event"] as const) {
    try {
      const r = compute(c, authored(c, sid, {}, k.event));
      for (const h of c.headline) if (!findMetric(r, h)) err(c.id, `headline metric ${h} missing (${sid})`);
      for (const t of c.tests) if (!findMetric(r, t.metric)) err(c.id, `test metric ${t.metric} missing`);
      for (const m of r.metrics) if (m.value !== null && !Number.isFinite(m.value)) err(c.id, `metric ${m.id} not finite in ${sid}`);
      for (const x of r.reconciliations) if (!x.ok) err(c.id, `${sid}: reconciliation failed — ${x.label}: ${x.detail}`);
      if (sid === "base") void runTests(c, r);
    } catch (e) {
      err(c.id, `engine failed on ${sid}: ${(e as Error).message}`);
    }
  }
  if (k.fixtures.length < 3) err(c.id, "needs ≥ 3 independently checked fixtures");
  for (const f of k.fixtures) {
    if (!f.check) continue;
    const r = compute(c, { ...authored(c, f.check.scenario, {}, k.event), ...(f.check.set ?? {}) });
    const v = findMetric(r, f.check.metric)?.value ?? null;
    const tol = f.check.tol ?? (f.unit === "pct" ? 0.0001 : 0.005);
    if (v === null || Math.abs(v - f.value) > tol) err(c.id, `fixture "${f.label}": engine ${v} vs independent ${f.value}`);
    else checkedFixtures++;
  }
}
function sensibleKey(key: string, keys: Set<string>) {
  return keys.has(key);
}

const strategies = new Set(CASES.map((c) => c.strategy));
console.log(`Lab catalog: ${CASES.length} playable cases across ${strategies.size} strategies. ${checkedFixtures} independent fixtures reproduced by the engines.`);
if (errors) {
  console.error(`${errors} problem(s).`);
  process.exit(1);
}
console.log("All cases valid.");
