import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCase } from "./cases";
import { KEYS } from "./keys";
import { cipDoc } from "./keys/cip";
import { defaultState } from "./runtime";
import { emptyGrading } from "./attempt-logic";
import type { AttemptGrading, AttemptState, LabCase, Mode } from "./types";
import { CALC_VERSION } from "./types";
import { DEMO_LAB_CASES, DEMO_ROLE } from "@/lib/demo";

/**
 * Feature flag. The Lab is visible to everyone only when LAB_ENABLED=1 (or "true"); otherwise only admins see it,
 * so it can ship dark and be previewed privately.
 */
export async function labAccess(userId: string): Promise<boolean> {
  const flag = (process.env.LAB_ENABLED ?? "").toLowerCase();
  if (flag === "1" || flag === "true") return true;
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  return u?.role === "ADMIN" || u?.role === DEMO_ROLE;
}

/** Demo accounts only get the sample cases. */
async function demoBlocksCase(userId: string, caseId: string): Promise<boolean> {
  if (DEMO_LAB_CASES.has(caseId)) return false;
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  return u?.role === DEMO_ROLE;
}

export type AttemptRow = {
  id: string;
  userId: string;
  caseId: string;
  caseVersion: number;
  calcVersion: number;
  mode: string;
  status: string;
  seed: number;
  timeLimitSec: number | null;
  deadlineAt: Date | null;
  rev: number;
  state: AttemptState;
  grading: AttemptGrading;
  score: unknown;
  totalScore: number | null;
  parentId: string | null;
  startedAt: Date;
  submittedAt: Date | null;
  updatedAt: Date;
};

/** Loads an attempt only if it belongs to the user (no cross-student access). */
export async function loadOwnAttempt(userId: string, id: string): Promise<AttemptRow | null> {
  const a = await prisma.labAttempt.findFirst({ where: { id, userId } });
  return a as unknown as AttemptRow | null;
}

const json = (v: unknown) => v as Prisma.InputJsonValue;

export async function createAttempt(userId: string, opts: { caseId: string; mode: Mode; timeLimitMin?: number | null; fromAttemptId?: string; clone?: boolean; fresh?: boolean }) {
  const c = getCase(opts.caseId);
  if (!c || !KEYS[c.id]) return { error: "Unknown case", status: 404 as const };
  if (await demoBlocksCase(userId, c.id)) return { error: "This case is in the full version.", status: 403 as const };
  // Idempotent start: reuse the active graded attempt for this case and mode unless a fresh one is requested.
  if (!opts.fresh && !opts.fromAttemptId && opts.mode !== "sandbox") {
    const existing = await prisma.labAttempt.findFirst({ where: { userId, caseId: c.id, status: "active", mode: opts.mode }, orderBy: { updatedAt: "desc" }, select: { id: true } });
    if (existing) return { id: existing.id, reused: true };
  }
  let state = defaultState(c);
  let parentId: string | null = null;
  if (opts.fromAttemptId) {
    const src = await loadOwnAttempt(userId, opts.fromAttemptId);
    if (!src) return { error: "Source attempt not found", status: 404 as const };
    parentId = src.id;
    if (opts.clone && src.caseId === c.id) {
      // Sandbox clone: same work, ungraded, original untouched.
      state = { ...structuredClone(src.state), stage: "model" };
    } else {
      state = linkState(c, src);
    }
  }
  const timeLimitSec = opts.mode === "interview" && opts.timeLimitMin ? Math.round(opts.timeLimitMin * 60) : null;
  const row = await prisma.labAttempt.create({
    data: {
      userId,
      caseId: c.id,
      caseVersion: c.version,
      calcVersion: CALC_VERSION,
      mode: opts.mode,
      seed: Math.floor(Math.random() * 1_000_000),
      timeLimitSec,
      deadlineAt: timeLimitSec ? new Date(Date.now() + timeLimitSec * 1000) : null,
      state: json(state),
      grading: json(emptyGrading()),
      parentId,
    },
    select: { id: true },
  });
  return { id: row.id, reused: false };
}

/** Seat switch: carry the company facts the student established (bridge decisions, terms, operating view). */
function linkState(target: LabCase, src: AttemptRow): AttemptState {
  const s = defaultState(target);
  const keys = new Set(target.inputs.map((i) => i.key));
  const terms = { ...s.terms };
  const srcTerms = src.grading.frozen?.terms ?? src.state.terms ?? {};
  for (const [k, v] of Object.entries(srcTerms)) if (keys.has(k) && k in terms) terms[k] = v;
  const base: Record<string, number> = {};
  for (const [k, v] of Object.entries(src.state.overrides?.base ?? {})) if (keys.has(k)) base[k] = v;
  return { ...s, adjustments: { ...src.state.adjustments }, adjustmentNotes: { ...src.state.adjustmentNotes }, terms, overrides: { base }, pins: [...(src.state.pins ?? [])], linkedFrom: { attemptId: src.id, caseId: src.caseId, terms: srcTerms } };
}

export function publicAttempt(a: AttemptRow) {
  // Grading is the student's own record; answer keys are never included. Unrevealed events live only in the key.
  return {
    id: a.id,
    caseId: a.caseId,
    caseVersion: a.caseVersion,
    calcVersion: a.calcVersion,
    mode: a.mode as Mode,
    status: a.status,
    rev: a.rev,
    timeLimitSec: a.timeLimitSec,
    deadlineAt: a.deadlineAt?.toISOString() ?? null,
    state: a.state,
    grading: sanitizeGrading(a.grading, a.status === "submitted"),
    score: a.score,
    totalScore: a.totalScore,
    parentId: a.parentId,
    startedAt: a.startedAt.toISOString(),
    submittedAt: a.submittedAt?.toISOString() ?? null,
    updatedAt: a.updatedAt.toISOString(),
  };
}
/** Challenge answers and guides stay hidden until the attempt is submitted. */
export function sanitizeGrading(g: AttemptGrading, submitted: boolean): AttemptGrading {
  if (submitted || !g.challenges) return g;
  return { ...g, challenges: g.challenges.map((c) => ({ id: c.id, persona: c.persona, prompt: c.prompt, guide: "", answer: c.answer ? { value: NaN, unit: c.answer.unit, tolerance: {} } : undefined })) };
}

export type PublicAttempt = ReturnType<typeof publicAttempt>;

/** Server-released content the student already unlocked, so a reload shows the same hints, answers and replies. */
export function unlockedFor(c: LabCase, a: AttemptRow) {
  const key = KEYS[c.id];
  const mode = a.mode as Mode;
  const out: { hints: Record<string, string[]>; worked: Record<string, string>; diligence: Record<string, import("./types").DiligenceResponse>; drills: Record<string, string> } = { hints: {}, worked: {}, diligence: {}, drills: {} };
  if (!key) return out;
  const submitted = a.status === "submitted";
  for (const [id, level] of Object.entries(a.grading.hints ?? {})) {
    const k = key.checkpoints[id];
    if (k && level > 0) out.hints[id] = k.hints.slice(0, level);
  }
  for (const [id, chk] of Object.entries(a.grading.checks ?? {})) {
    const k = key.checkpoints[id];
    if (!k) continue;
    const show = submitted || (mode === "interview" ? false : mode === "independent" ? chk.correct || chk.revealed || k.kind === "prediction" || k.kind === "text" : true);
    if (show) out.worked[id] = k.kind === "text" ? k.sample : k.worked;
    if (!chk.correct && key.drills[id]) out.drills[id] = key.drills[id];
  }
  for (const id of a.grading.diligence ?? []) if (key.diligence[id]) out.diligence[id] = { ...key.diligence[id], doc: cipDoc(c.id, id) };
  return out;
}
