/**
 * Trusted attempt logic: grading, hints, diligence, negotiation, the event reveal, committee challenges and the
 * final score. Pure (no database), so it runs on the server route and in tests. The client never sees answer keys.
 */
import { evalFormula } from "./formula";
import { fmt } from "./format";
import { compute, effectiveInputs, metricValue, runTests } from "./runtime";
import type {
  AttemptGrading,
  AttemptScore,
  AttemptState,
  CaseEvent,
  CaseKey,
  Challenge,
  ChallengeContext,
  CheckResult,
  Checkpoint,
  Dimension,
  GradeCode,
  Inputs,
  LabCase,
  Mode,
  NumericKey,
} from "./types";
import { DIMENSIONS } from "./types";
import { scoreFlags } from "./cip";
import { CIP_KEYS, cipDoc } from "./keys/cip";

export type Answer = { value?: number; formula?: string; choice?: string[]; evidence?: string[]; rubric?: number[]; text?: string };

export type Action =
  | { type: "check"; checkpointId: string; answer: Answer }
  | { type: "hint"; checkpointId: string }
  | { type: "reveal"; checkpointId: string }
  | { type: "diligence"; requestId: string }
  | { type: "negotiate"; terms: Inputs }
  | { type: "freeze"; terms: Inputs; decision: string }
  | { type: "committee" }
  | { type: "challenge"; challengeId: string; value?: number; text?: string; selfMet?: boolean }
  | { type: "submit" };

export type Ctx = { c: LabCase; key: CaseKey; state: AttemptState; grading: AttemptGrading; mode: Mode; now: string };

export type ActionResult = { ok: true; grading: AttemptGrading; state?: Partial<AttemptState>; response: Record<string, unknown> } | { ok: false; error: string; status: number };

export function emptyGrading(): AttemptGrading {
  return { checks: {}, hints: {}, diligence: [], negotiation: [] };
}

const within = (v: number, target: number, tol: { abs?: number; rel?: number }) => {
  const abs = tol.abs ?? 0;
  const rel = (tol.rel ?? 0) * Math.abs(target);
  return Math.abs(v - target) <= Math.max(abs, rel, 1e-9);
};

/** Classify a numeric answer: correct, rounding, sign, unit (×100 / ÷100), a known mistake, or wrong. */
export function gradeNumeric(k: NumericKey | { answer: number; tolerance: { abs?: number; rel?: number }; mistakes?: NumericKey["mistakes"] }, v: number): { code: GradeCode; fraction: number; message: string } {
  if (within(v, k.answer, k.tolerance)) return { code: "correct", fraction: 1, message: "Correct." };
  for (const m of k.mistakes ?? []) if (within(v, m.value, k.tolerance)) return { code: m.code, fraction: m.code === "rounding" ? 0.75 : 0, message: m.message };
  const loose = { abs: (k.tolerance.abs ?? 0) * 10, rel: Math.max((k.tolerance.rel ?? 0) * 5, 0.005) };
  if (within(v, k.answer, loose)) return { code: "rounding", fraction: 0.75, message: "Close — a rounding or precision difference. Carry full precision through the calculation." };
  if (k.answer !== 0 && within(-v, k.answer, k.tolerance)) return { code: "sign", fraction: 0.25, message: "Right size, wrong sign." };
  if (k.answer !== 0 && (within(v / 100, k.answer, k.tolerance) || within(v * 100, k.answer, k.tolerance))) return { code: "unit", fraction: 0.25, message: "A unit error: check percent versus decimal (9% = 0.09)." };
  if (k.answer !== 0 && (within(v / 1000, k.answer, k.tolerance) || within(v * 1000, k.answer, k.tolerance))) return { code: "unit", fraction: 0.25, message: "A scale error: amounts are in millions." };
  return { code: "wrong", fraction: 0, message: "Not right yet. Check which line items belong in the formula." };
}

function triesFactor(tries: number) {
  return tries <= 1 ? 1 : tries === 2 ? 0.75 : 0.5;
}

function checkpoint(c: LabCase, id: string): Checkpoint | undefined {
  return c.checkpoints.find((x) => x.id === id);
}

/** Students see worked math after an attempt in guided mode, after a correct answer or reveal in independent mode, never before the debrief in interview mode. */
function showWorked(mode: Mode, correct: boolean, revealed: boolean) {
  if (mode === "interview") return false;
  if (mode === "guided" || mode === "sandbox" || mode === "drill") return true;
  return correct || revealed;
}

export function scenarioResults(c: LabCase, state: AttemptState, grading: AttemptGrading) {
  const s = grading.frozen ? { ...state, terms: grading.frozen.terms, overrides: { ...state.overrides, ...grading.frozen.inputs } } : state;
  const event = state.event ?? null;
  const baseInputs = effectiveInputs(c, s, "base");
  const base = compute(c, baseInputs);
  const stress = event ? compute(c, effectiveInputs(c, s, "event", event)) : null;
  return { base, stress, baseInputs, terms: s.terms };
}

function challengeContext(c: LabCase, state: AttemptState, grading: AttemptGrading): ChallengeContext {
  const r = scenarioResults(c, state, grading);
  return {
    decision: grading.frozen?.decision ?? state.decision ?? "",
    terms: r.terms,
    inputs: r.baseInputs,
    base: r.base,
    stress: r.stress,
    adjustments: state.adjustments,
    diligence: grading.diligence,
    memo: state.memo,
    walkAway: state.walkAway ?? "",
    metric: (id, which = "base") => metricValue(which === "stress" && r.stress ? r.stress : r.base, id),
  };
}

export function applyAction(ctx: Ctx, action: Action): ActionResult {
  const { c, key, mode, now } = ctx;
  const g: AttemptGrading = structuredClone(ctx.grading);
  switch (action.type) {
    case "hint": {
      const cpk = key.checkpoints[action.checkpointId];
      if (!cpk) return { ok: false, error: "Unknown checkpoint", status: 404 };
      if (mode === "interview") return { ok: false, error: "Hints are off in interview mode.", status: 400 };
      const level = Math.min(3, (g.hints[action.checkpointId] ?? 0) + 1);
      g.hints[action.checkpointId] = level;
      return { ok: true, grading: g, response: { level, hints: cpk.hints.slice(0, level) } };
    }
    case "reveal": {
      const cpk = key.checkpoints[action.checkpointId];
      if (!cpk) return { ok: false, error: "Unknown checkpoint", status: 404 };
      if (mode === "interview") return { ok: false, error: "Solutions are hidden until the debrief in interview mode.", status: 400 };
      const prev = g.checks[action.checkpointId];
      g.checks[action.checkpointId] = { checkpointId: action.checkpointId, tries: prev?.tries ?? 0, correct: prev?.correct ?? false, code: prev?.code ?? "wrong", fraction: prev?.correct ? prev.fraction : 0, feedback: prev?.feedback ?? "Solution revealed.", answer: prev?.answer ?? null, hintLevel: g.hints[action.checkpointId] ?? 0, revealed: true, at: now };
      return { ok: true, grading: g, response: { worked: cpk.worked, drill: key.drills[action.checkpointId] ?? null } };
    }
    case "check": {
      const cp = checkpoint(c, action.checkpointId);
      const cpk = key.checkpoints[action.checkpointId];
      if (!cp || !cpk) return { ok: false, error: "Unknown checkpoint", status: 404 };
      if (cp.kind === "terms") return { ok: false, error: "Terms are graded when you freeze and submit.", status: 400 };
      const prev = g.checks[action.checkpointId];
      if (prev?.correct && cp.kind !== "text") return { ok: true, grading: g, response: { result: prev, worked: showWorked(mode, true, prev.revealed) ? cpk.worked : null } };
      const tries = (prev?.tries ?? 0) + 1;
      const hintLevel = g.hints[action.checkpointId] ?? 0;
      let code: GradeCode = "wrong";
      let fraction = 0;
      let feedback = "";
      let answer: unknown = null;
      if (cpk.kind === "numeric" || cpk.kind === "prediction") {
        let v = action.answer.value;
        if (action.answer.formula) {
          const vars = Object.fromEntries((cp.vars ?? []).map((x) => [x.id, x.value]));
          const r = evalFormula(action.answer.formula, vars);
          if (!r.ok) return { ok: false, error: r.error, status: 400 };
          v = r.value;
        }
        if (typeof v !== "number" || !Number.isFinite(v)) return { ok: false, error: "Enter a number", status: 400 };
        answer = { value: v, formula: action.answer.formula ?? null };
        if (cpk.kind === "prediction") {
          const err = Math.abs(v - cpk.answer);
          const tol = Math.max(cpk.tolerance.abs ?? 0, (cpk.tolerance.rel ?? 0) * Math.abs(cpk.answer));
          code = err <= tol ? "correct" : "wrong";
          fraction = err <= tol ? 1 : err <= tol * 3 ? 0.6 : 0.3;
          feedback = err <= tol ? "Good prediction." : `Your prediction was ${fmt(v, cp.unit ?? "x")}; the model says ${fmt(cpk.answer, cp.unit ?? "x")}. Predictions earn partial credit for committing before you look.`;
          // A prediction is a one-shot commitment.
          g.checks[action.checkpointId] = { checkpointId: action.checkpointId, tries: 1, correct: true, code, fraction, feedback, answer, hintLevel, revealed: false, at: now };
          return { ok: true, grading: g, response: { result: g.checks[action.checkpointId], worked: mode === "interview" ? null : cpk.worked } };
        }
        const r = gradeNumeric(cpk, v);
        code = r.code;
        fraction = r.fraction;
        feedback = r.message;
      } else if (cpk.kind === "choice") {
        const picked = [...new Set(action.answer.choice ?? [])];
        if (!picked.length) return { ok: false, error: "Pick an option", status: 400 };
        answer = { choice: picked };
        const ok = cp.multi ? picked.length === cpk.correct.length && picked.every((p) => cpk.correct.includes(p)) : cpk.correct.includes(picked[0]);
        code = ok ? "correct" : "wrong";
        fraction = ok ? 1 : 0;
        feedback = ok ? "Correct." : picked.map((p) => cpk.feedback[p]).filter(Boolean).join(" ") || "Not quite.";
      } else if (cpk.kind === "evidence") {
        const picked = [...new Set(action.answer.evidence ?? [])];
        if (!picked.length) return { ok: false, error: "Pin at least one row", status: 400 };
        answer = { evidence: picked };
        const acceptedAll = new Set([...(cpk.accepted ?? cpk.required), ...(cpk.alternatives ?? []).flat()]);
        const extra = picked.filter((p) => !acceptedAll.has(p)).length;
        // Grade against whichever complete evidence set the student came closest to.
        const sets = [cpk.required, ...(cpk.alternatives ?? [])];
        const best = sets.map((set) => ({ set, hit: set.filter((r) => picked.includes(r)).length })).sort((a, b) => b.hit / b.set.length - a.hit / a.set.length)[0];
        const complete = best.hit === best.set.length;
        fraction = Math.max(0, best.hit / best.set.length - 0.15 * extra);
        code = complete && extra === 0 ? "correct" : "wrong";
        feedback = code === "correct" ? "Right evidence." : complete ? "You found the key evidence, plus rows that don't support the point." : `${best.hit} of ${best.set.length} key rows found.`;
      } else if (cpk.kind === "text") {
        const text = (action.answer.text ?? "").trim();
        if (text.length < 20) return { ok: false, error: "Write at least a sentence or two.", status: 400 };
        const rubric = cp.rubric ?? [];
        const met = [...new Set(action.answer.rubric ?? [])].filter((x) => x >= 0 && x < rubric.length);
        answer = { text: text.slice(0, 4000), rubric: met };
        fraction = rubric.length ? met.length / rubric.length : 1;
        code = "correct";
        feedback = "Saved. This part is self-assessed against the rubric.";
        g.checks[action.checkpointId] = { checkpointId: action.checkpointId, tries, correct: true, code, fraction, feedback, answer, hintLevel, revealed: false, at: now };
        return { ok: true, grading: g, response: { result: g.checks[action.checkpointId], worked: mode === "interview" ? null : cpk.kind === "text" ? cpk.sample : null } };
      }
      const correct = code === "correct";
      if (fraction > 0) fraction *= triesFactor(tries);
      if (hintLevel >= 3) fraction = Math.min(fraction, 0.5);
      if (prev?.revealed) fraction = 0;
      const result: CheckResult = { checkpointId: action.checkpointId, tries, correct, code, fraction, feedback, answer, hintLevel, revealed: prev?.revealed ?? false, at: now };
      // Keep the best attempt (never lower an earlier partial score).
      g.checks[action.checkpointId] = prev && prev.fraction > fraction && !correct ? { ...prev, tries, at: now, feedback } : result;
      return { ok: true, grading: g, response: { result: g.checks[action.checkpointId], code, feedback, worked: showWorked(mode, correct, result.revealed) ? cpk.worked : null, drill: correct ? null : key.drills[action.checkpointId] ?? null } };
    }
    case "diligence": {
      const resp = key.diligence[action.requestId];
      if (!resp) return { ok: false, error: "Unknown request", status: 404 };
      if (!g.diligence.includes(action.requestId)) {
        if (mode === "interview" && g.diligence.length >= 3) return { ok: false, error: "Interview mode: you've used your three management questions.", status: 400 };
        g.diligence.push(action.requestId);
      }
      return { ok: true, grading: g, response: { response: { ...resp, doc: cipDoc(c.id, action.requestId) }, remaining: mode === "interview" ? 3 - g.diligence.length : null } };
    }
    case "negotiate": {
      if (g.frozen) return { ok: false, error: "Terms are frozen.", status: 400 };
      if (g.negotiation.length >= 8) return { ok: false, error: "The counterparty has stopped negotiating. Freeze your terms.", status: 400 };
      const r = key.negotiate(action.terms, g.negotiation.map((x) => ({ terms: x.terms, outcome: x.outcome })), c.scenarios.base);
      g.negotiation.push({ at: now, terms: action.terms, outcome: r.outcome, message: r.message, counter: r.counter, why: r.why });
      return { ok: true, grading: g, response: { outcome: r.outcome, message: r.message, counter: r.counter ?? null } };
    }
    case "freeze": {
      if (g.frozen) return { ok: true, grading: g, response: { event: ctx.state.event ?? key.event } };
      if (!c.seat.actions.some((a) => a.id === action.decision)) return { ok: false, error: "Choose a decision", status: 400 };
      const inputs = { base: ctx.state.overrides.base ?? {} };
      g.frozen = { at: now, terms: action.terms, decision: action.decision, inputs };
      g.eventRevealed = now;
      const event: CaseEvent = key.event;
      return { ok: true, grading: g, state: { event, decision: action.decision, terms: action.terms }, response: { event } };
    }
    case "committee": {
      if (!g.frozen) return { ok: false, error: "Freeze your terms first.", status: 400 };
      if (g.challenges?.length) return { ok: true, grading: g, response: { challenges: g.challenges } };
      const cc = challengeContext(c, ctx.state, g);
      const fired: Challenge[] = [];
      for (const rule of key.challenges) {
        if (fired.length >= 3) break;
        try {
          if (rule.when(cc)) fired.push(rule.build(cc));
        } catch {
          /* a rule that can't evaluate simply doesn't fire */
        }
      }
      for (const fb of key.fallbackChallenges) if (fired.length < 2 && !fired.some((f) => f.id === fb.id)) fired.push(fb);
      g.challenges = fired;
      g.challengeResults = {};
      return { ok: true, grading: g, response: { challenges: fired } };
    }
    case "challenge": {
      const ch = g.challenges?.find((x) => x.id === action.challengeId);
      if (!ch) return { ok: false, error: "Unknown challenge", status: 404 };
      g.challengeResults = g.challengeResults ?? {};
      if (ch.answer) {
        if (typeof action.value !== "number" || !Number.isFinite(action.value)) return { ok: false, error: "Enter a number", status: 400 };
        const r = gradeNumeric({ answer: ch.answer.value, tolerance: ch.answer.tolerance }, action.value);
        g.challengeResults[ch.id] = { correct: r.code === "correct", feedback: r.code === "correct" ? "That reconciles." : `${r.message} ${ch.followUp ?? ""}`.trim() };
      } else {
        if ((action.text ?? "").trim().length < 10) return { ok: false, error: "Answer in a sentence or two.", status: 400 };
        g.challengeResults[ch.id] = { correct: action.selfMet ? true : null, feedback: "Self-assessed against the guide." };
      }
      return { ok: true, grading: g, response: { result: g.challengeResults[ch.id], guide: mode === "interview" ? null : ch.guide } };
    }
    case "submit":
      return { ok: true, grading: g, response: {} };
  }
}

/** Final score: per-dimension earned/possible, scaled to the 15/25/20/20/15/5 rubric. Self-assessed points are labeled. */
export function score(c: LabCase, key: CaseKey, state: AttemptState, grading: AttemptGrading): AttemptScore {
  const items: AttemptScore["items"] = [];
  const add = (id: string, label: string, dimension: Dimension, earned: number, possible: number, note: string, selfAssessed = false) => items.push({ id, label, dimension, earned: Math.max(0, Math.min(possible, earned)), possible, note, selfAssessed });
  const r = scenarioResults(c, state, grading);
  for (const cp of c.checkpoints) {
    const k = key.checkpoints[cp.id];
    const chk = grading.checks[cp.id];
    if (cp.kind === "terms") {
      if (!grading.frozen) add(cp.id, cp.prompt, cp.dimension, 0, cp.points, "Terms were never frozen.");
      else {
        const gr = k.kind === "terms" ? k.grade({ terms: r.terms, decision: grading.frozen.decision, base: r.base, stress: r.stress, inputs: r.baseInputs }) : { fraction: 0, feedback: "" };
        add(cp.id, cp.prompt, cp.dimension, gr.fraction * cp.points, cp.points, gr.feedback);
      }
      continue;
    }
    add(cp.id, cp.prompt, cp.dimension, (chk?.fraction ?? 0) * cp.points, cp.points, chk ? chk.feedback : "Not answered.", cp.kind === "text");
  }
  // Diligence: bridge decisions and asking the questions that matter.
  for (const a of c.adjustments ?? []) {
    const decision = state.adjustments[a.id] ?? "accept";
    const right = (decision === "accept") === a.documented;
    add(`adj-${a.id}`, `Bridge: ${a.label}`, "diligence", right ? 2 : 0, 2, right ? "Consistent with the evidence." : a.documented ? "Documented but challenged." : "Accepted without documentation.");
  }
  const asked = key.topDiligence.filter((d) => grading.diligence.includes(d)).length;
  add("dil-top", "Asked the questions that change the decision", "diligence", Math.min(3, asked * 1.5), 3, `${asked} of ${key.topDiligence.length} high-value requests.`);
  const sourced = state.concerns.filter((x) => x.source && x.mitigant).length;
  add("concerns", "Logged risks with a source and mitigant", "risk", Math.min(3, sourced * 1.5), 3, `${sourced} sourced concern(s).`);
  // Decision and defense: structured memo + challenges.
  const memo = state.memo;
  const fields = [memo.action, memo.amount, memo.thesis, memo.downside, memo.mitigation, memo.walkAway, memo.changeMind].filter((x) => (x ?? "").trim().length >= 3).length;
  add("memo", "Memo complete (action, size, thesis, downside, mitigant, walk-away, change-of-mind)", "decision", (fields / 7) * 3, 3, `${fields} of 7 fields.`);
  const ev = memo.evidence.filter((e) => /^[a-z0-9-]+:[a-z0-9-]+$/i.test(e)).length;
  add("memo-evidence", "Two pieces of cited evidence", "decision", Math.min(2, ev), 2, `${ev} exhibit row(s) cited.`);
  for (const ch of grading.challenges ?? []) {
    const res = grading.challengeResults?.[ch.id];
    if (ch.answer) add(`ch-${ch.id}`, `Challenge: ${ch.prompt}`, "decision", res?.correct ? 3 : 0, 3, res?.feedback ?? "Not answered.");
    else add(`ch-${ch.id}`, `Challenge: ${ch.prompt}`, "decision", res ? (res.correct ? 3 : 1.5) : 0, 3, res ? "Self-assessed." : "Not answered.", true);
  }
  // Adaptation: kept the original decision and stated a revision with a reason.
  const revised = (state.revisedDecision ?? "").length > 0 && (state.revisedReason ?? "").trim().length >= 10;
  add("revision", "Revised decision recorded with a reason", "adaptation", revised ? 2 : 0, 2, revised ? "Original and revision preserved side by side." : "No revision recorded.");

  const dims = DIMENSIONS.map((d) => {
    const its = items.filter((x) => x.dimension === d.id);
    const earned = its.reduce((s, x) => s + x.earned, 0);
    const possible = its.reduce((s, x) => s + x.possible, 0);
    const self = its.filter((x) => x.selfAssessed).reduce((s, x) => s + x.earned, 0);
    const points = possible > 0 ? (earned / possible) * d.weight : 0;
    return { dimension: d.id, label: d.label, earned, possible, weight: d.weight, points, selfAssessed: possible > 0 ? (self / possible) * d.weight : 0 };
  });
  const total = dims.reduce((s, d) => s + d.points, 0);
  return {
    total: Math.round(total * 10) / 10,
    outOf: 100,
    dimensions: dims,
    selfAssessedPoints: Math.round(dims.reduce((s, d) => s + d.selfAssessed, 0) * 10) / 10,
    assisted: Object.values(grading.hints).some((h) => h > 0) || Object.values(grading.checks).some((x) => x.revealed),
    items,
  };
}

/** Debrief content shown after submission (answer keys are released here). */
export function debrief(c: LabCase, key: CaseKey, state: AttemptState, grading: AttemptGrading) {
  const r = scenarioResults(c, state, grading);
  const tests = r.stress ? runTests(c, r.stress) : [];
  const missed = c.checkpoints.filter((cp) => (grading.checks[cp.id]?.fraction ?? 0) < 0.75 && cp.kind !== "terms" && cp.kind !== "text");
  return {
    checkpoints: c.checkpoints.map((cp) => ({ id: cp.id, prompt: cp.prompt, kind: cp.kind, result: grading.checks[cp.id] ?? null, worked: key.checkpoints[cp.id]?.worked ?? "", sample: key.checkpoints[cp.id]?.kind === "text" ? (key.checkpoints[cp.id] as { sample: string }).sample : null, hints: grading.hints[cp.id] ?? 0 })),
    discrepancy: key.discrepancy,
    missedDiligence: key.topDiligence.filter((d) => !grading.diligence.includes(d)).map((d) => ({ id: d, question: c.diligence.find((x) => x.id === d)?.question ?? d, why: key.diligence[d]?.why ?? "" })),
    stressTests: tests,
    negotiation: grading.negotiation,
    interview: key.interview,
    defensible: key.defensible,
    drills: [...new Set(missed.map((m) => key.drills[m.id]).filter(Boolean))],
    challenges: (grading.challenges ?? []).map((ch) => ({ ...ch, result: grading.challengeResults?.[ch.id] ?? null })),
    event: key.event,
    deck: CIP_KEYS[c.id] ? scoreFlags(CIP_KEYS[c.id], state.deckFlags ?? []) : null,
  };
}
