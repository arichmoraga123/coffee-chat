import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { getUserIdFromSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCase } from "@/lib/lab/cases";
import { KEYS } from "@/lib/lab/keys";
import { applyAction, debrief, score, type Action } from "@/lib/lab/attempt-logic";
import { labAccess, loadOwnAttempt, publicAttempt, sanitizeGrading } from "@/lib/lab/server";
import type { Mode } from "@/lib/lab/types";

const num = z.number().finite();
const Inputs = z.record(z.string().max(40), num);
const ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("check"), checkpointId: z.string().max(40), answer: z.object({ value: num.optional(), formula: z.string().max(400).optional(), choice: z.array(z.string().max(40)).max(10).optional(), evidence: z.array(z.string().max(80)).max(20).optional(), rubric: z.array(z.number().int()).max(20).optional(), text: z.string().max(4000).optional() }) }),
  z.object({ type: z.literal("hint"), checkpointId: z.string().max(40) }),
  z.object({ type: z.literal("reveal"), checkpointId: z.string().max(40) }),
  z.object({ type: z.literal("diligence"), requestId: z.string().max(40) }),
  z.object({ type: z.literal("negotiate"), terms: Inputs }),
  z.object({ type: z.literal("freeze"), terms: Inputs, decision: z.string().max(20) }),
  z.object({ type: z.literal("committee") }),
  z.object({ type: z.literal("challenge"), challengeId: z.string().max(40), value: num.optional(), text: z.string().max(2000).optional(), selfMet: z.boolean().optional() }),
  z.object({ type: z.literal("submit") }),
]);

/** Every graded interaction goes through here so answer keys and scoring stay on the server. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await getUserIdFromSession();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await labAccess(userId))) return NextResponse.json({ error: "Not available" }, { status: 404 });
  const id = (await params).id;
  const parsed = ActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  const action = parsed.data as Action;
  for (let attempt = 0; attempt < 3; attempt++) {
    const a = await loadOwnAttempt(userId, id);
    if (!a) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const c = getCase(a.caseId);
    const key = c ? KEYS[c.id] : undefined;
    if (!c || !key) return NextResponse.json({ error: "Case unavailable" }, { status: 404 });
    if (a.status === "submitted") {
      if (action.type === "submit") return NextResponse.json({ attempt: publicAttempt(a), debrief: debrief(c, key, a.state, a.grading) });
      return NextResponse.json({ error: "This attempt is submitted." }, { status: 409 });
    }
    const expired = a.deadlineAt ? a.deadlineAt.getTime() + 15_000 < Date.now() : false;
    if (expired && action.type !== "submit" && action.type !== "committee" && action.type !== "challenge") return NextResponse.json({ error: "Time is up. Submit your defense to see the debrief.", expired: true }, { status: 410 });
    const r = applyAction({ c, key, state: a.state, grading: a.grading, mode: a.mode as Mode, now: new Date().toISOString() }, action);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    const state = r.state ? { ...a.state, ...r.state } : a.state;
    const data: Prisma.LabAttemptUpdateManyMutationInput = { grading: r.grading as unknown as Prisma.InputJsonValue, state: state as unknown as Prisma.InputJsonValue, rev: { increment: 1 } };
    let extra: Record<string, unknown> = {};
    if (action.type === "submit") {
      if (!r.grading.frozen && !expired) return NextResponse.json({ error: "Freeze your terms and decision before submitting." }, { status: 400 });
      const s = a.mode === "sandbox" ? null : score(c, key, state, r.grading);
      data.status = "submitted";
      data.submittedAt = new Date();
      data.score = (s ?? undefined) as unknown as Prisma.InputJsonValue;
      data.totalScore = s?.total ?? null;
      extra = { score: s, debrief: debrief(c, key, state, r.grading) };
    }
    const upd = await prisma.labAttempt.updateMany({ where: { id, userId, rev: a.rev }, data });
    if (!upd.count) continue; // a concurrent write landed first: reload and re-apply
    return NextResponse.json({ ...r.response, ...extra, rev: a.rev + 1, grading: sanitizeGrading(r.grading, action.type === "submit"), state: r.state ?? null });
  }
  return NextResponse.json({ error: "Busy — please retry." }, { status: 409 });
}
