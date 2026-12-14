import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { getUserIdFromSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCase } from "@/lib/lab/cases";
import { KEYS } from "@/lib/lab/keys";
import { applyAction, debrief, score, type Action } from "@/lib/lab/attempt-logic";
import { labAccess, publicAttempt, sanitizeGrading } from "@/lib/lab/server";
import { creditTeam, humanCounterpartyRoom, loadAccessibleAttempt, logActivity, roomForAttempt } from "@/lib/lab/rooms-server";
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
    const a = await loadAccessibleAttempt(userId, id);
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
    if (action.type === "negotiate") {
      // A classmate playing the counterparty answers instead of the scripted negotiator.
      const human = await humanCounterpartyRoom(a.id);
      if (human) {
        if (a.grading.frozen) return NextResponse.json({ error: "Terms are frozen." }, { status: 400 });
        const g = structuredClone(a.grading);
        if (g.negotiation.at(-1)?.outcome === "pending") return NextResponse.json({ error: "Your last offer is still waiting for a reply." }, { status: 409 });
        if (g.negotiation.length >= 8) return NextResponse.json({ error: "The counterparty has stopped negotiating. Freeze your terms." }, { status: 400 });
        g.negotiation.push({ at: new Date().toISOString(), terms: action.terms, outcome: "pending", message: `Sent to ${c.counterparty.name}. Waiting for a reply.`, why: "" });
        const upd = await prisma.labAttempt.updateMany({ where: { id, rev: a.rev }, data: { grading: g as unknown as Prisma.InputJsonValue, rev: { increment: 1 } } });
        if (!upd.count) continue;
        await prisma.labRoomMessage.create({ data: { roomId: human.roomId, userId, kind: "offer", text: "sent an offer.", data: { terms: action.terms } as unknown as Prisma.InputJsonValue } });
        return NextResponse.json({ outcome: "pending", message: g.negotiation.at(-1)!.message, counter: null, rev: a.rev + 1, grading: sanitizeGrading(g, false), state: null });
      }
    }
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
    const upd = await prisma.labAttempt.updateMany({ where: { id, rev: a.rev }, data });
    if (!upd.count) continue; // a concurrent write landed first: reload and re-apply
    await afterAction(userId, a.id, c.title, action, r.response).catch(() => undefined);
    return NextResponse.json({ ...r.response, ...extra, rev: a.rev + 1, grading: sanitizeGrading(r.grading, action.type === "submit"), state: r.state ?? null });
  }
  return NextResponse.json({ error: "Busy — please retry." }, { status: 409 });
}

const LOGGED: Partial<Record<Action["type"], (a: Action, res: Record<string, unknown>) => string>> = {
  check: (a, res) => `answered a checkpoint (${a.type === "check" ? a.checkpointId : ""}): ${res.code === "correct" ? "correct" : "not yet"}.`,
  diligence: () => "asked management a question.",
  negotiate: () => "sent terms to the counterparty.",
  freeze: () => "froze the terms. The event is out.",
  submit: () => "submitted.",
};

/** Room side effects: an activity line for teammates, and team credit on submit. */
async function afterAction(userId: string, attemptId: string, _title: string, action: Action, res: Record<string, unknown>) {
  const room = await roomForAttempt(userId, attemptId);
  if (!room) return;
  const line = LOGGED[action.type]?.(action, res ?? {});
  if (line && (room.kind === "team" || action.type === "freeze" || action.type === "submit")) await logActivity(room.id, userId, line);
  if (action.type === "submit" && room.kind === "team") await creditTeam(attemptId);
}
