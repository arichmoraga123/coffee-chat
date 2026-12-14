import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { getUserIdFromSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCase } from "@/lib/lab/cases";
import { labAccess, publicAttempt, unlockedFor } from "@/lib/lab/server";
import { loadAccessibleAttempt } from "@/lib/lab/rooms-server";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await getUserIdFromSession();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const a = await loadAccessibleAttempt(userId, (await params).id);
  if (!a) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const c = getCase(a.caseId);
  // Teammates sync from here, so include what the team has unlocked (hints, worked answers, diligence replies).
  return NextResponse.json({ attempt: publicAttempt(a), unlocked: c ? unlockedFor(c, a) : null });
}

const Body = z.object({ rev: z.number().int().min(0), state: z.record(z.string(), z.unknown()), writer: z.string().max(40), force: z.boolean().optional() });

/**
 * Autosave. Optimistic concurrency on `rev`: a save from a stale tab gets 409 with the newer state, so work is
 * never silently overwritten. Submitted attempts are immutable; saves after the timer expires are refused.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await getUserIdFromSession();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await labAccess(userId))) return NextResponse.json({ error: "Not available" }, { status: 404 });
  const id = (await params).id;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid save" }, { status: 400 });
  if (JSON.stringify(parsed.data.state).length > 400_000) return NextResponse.json({ error: "Save too large" }, { status: 413 });
  const a = await loadAccessibleAttempt(userId, id);
  if (!a) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (a.status === "submitted") return NextResponse.json({ error: "Submitted attempts can't be edited. Clone it into the sandbox to keep exploring." }, { status: 409 });
  if (a.deadlineAt && a.deadlineAt.getTime() + 15_000 < Date.now()) return NextResponse.json({ error: "Time is up", expired: true }, { status: 410 });
  const lastWriter = (a.state as unknown as { _writer?: string })._writer;
  if (a.rev !== parsed.data.rev && !(parsed.data.force && lastWriter === parsed.data.writer)) {
    return NextResponse.json({ error: "conflict", attempt: publicAttempt(a), sameTab: lastWriter === parsed.data.writer }, { status: 409 });
  }
  // The server owns the revealed event; a client save can't inject or remove it.
  const state = { ...parsed.data.state, event: a.state.event, linkedFrom: a.state.linkedFrom, _writer: parsed.data.writer };
  const res = await prisma.labAttempt.updateMany({ where: { id, rev: a.rev }, data: { state: state as Prisma.InputJsonValue, rev: { increment: 1 } } });
  if (!res.count) return NextResponse.json({ error: "conflict", attempt: publicAttempt((await loadAccessibleAttempt(userId, id))!) }, { status: 409 });
  return NextResponse.json({ rev: a.rev + 1 });
}
