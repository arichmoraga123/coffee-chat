import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCase } from "./cases";
import { KEYS } from "./keys";
import { createAttempt, type AttemptRow } from "./server";
import { canJoin, dealGroupFor, PASS_DECISIONS, roomCode, roomKind, scoreCounterparty, type Offer, type RoomKind, type RoomMode, type RoomRole } from "./rooms";
import type { AttemptGrading, AttemptState, Inputs } from "./types";
import { fmt } from "./format";

const ONLINE_MS = 20_000;

/**
 * An attempt a user may open: their own, or a team room's shared attempt they're a member of.
 * Other students' attempts stay private (duel, syndicate and negotiate rooms only share what roomView exposes).
 */
export async function loadAccessibleAttempt(userId: string, id: string): Promise<AttemptRow | null> {
  const a = (await prisma.labAttempt.findUnique({ where: { id } })) as unknown as AttemptRow | null;
  if (!a) return null;
  if (a.userId === userId) return a;
  const team = await prisma.labRoom.findFirst({ where: { attemptId: id, kind: "team", members: { some: { userId } } }, select: { id: true } });
  return team ? a : null;
}

/** The room an attempt is played in (team attempt or a member's own attempt), for the runner's room bar. */
export async function roomForAttempt(userId: string, attemptId: string) {
  const team = await prisma.labRoom.findFirst({ where: { attemptId, members: { some: { userId } } }, select: { id: true, kind: true, code: true } });
  if (team) return team;
  const m = await prisma.labRoomMember.findFirst({ where: { attemptId, userId }, select: { room: { select: { id: true, kind: true, code: true } } } });
  return m?.room ?? null;
}

async function uniqueCode(): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = roomCode();
    if (!(await prisma.labRoom.findUnique({ where: { code }, select: { id: true } }))) return code;
  }
  throw new Error("Could not allocate a room code");
}

async function memberAttempt(userId: string, caseId: string, mode: RoomMode): Promise<string> {
  const r = await createAttempt(userId, { caseId, mode, fresh: true });
  if ("error" in r) throw new Error(r.error);
  return r.id;
}

export async function createRoom(userId: string, opts: { caseId: string; kind: RoomKind; mode: RoomMode; role?: RoomRole }) {
  const c = getCase(opts.caseId);
  if (!c || !KEYS[c.id]) return { error: "Unknown case", status: 404 as const };
  if (!roomKind(opts.kind)) return { error: "Unknown room type", status: 400 as const };
  if (opts.kind === "syndicate" && !dealGroupFor(c.id)) return { error: "This case has no linked seats.", status: 400 as const };
  const role: RoomRole = opts.kind === "negotiate" ? (opts.role === "counterparty" ? "counterparty" : "seat") : "member";
  const code = await uniqueCode();
  const attemptId = role === "counterparty" ? null : await memberAttempt(userId, c.id, opts.mode);
  const room = await prisma.labRoom.create({
    data: {
      code,
      kind: opts.kind,
      caseId: c.id,
      mode: opts.mode,
      hostId: userId,
      attemptId: opts.kind === "team" ? attemptId : null,
      members: { create: { userId, role, caseId: c.id, attemptId } },
    },
    select: { id: true, code: true },
  });
  await logActivity(room.id, userId, `opened the room${opts.kind === "negotiate" ? ` as ${role === "seat" ? c.seat.label : c.counterparty.name}` : ""}.`);
  return { id: room.id, code: room.code, attemptId };
}

export async function joinRoom(userId: string, opts: { code: string; caseId?: string; role?: RoomRole }) {
  const room = await prisma.labRoom.findUnique({ where: { code: opts.code }, include: { members: true } });
  if (!room || room.status !== "open") return { error: "No open room with that code.", status: 404 as const };
  const existing = room.members.find((m) => m.userId === userId);
  if (existing) return { id: room.id, attemptId: room.kind === "team" ? room.attemptId : existing.attemptId };
  const kind = room.kind as RoomKind;
  let caseId = room.caseId;
  let role: RoomRole = "member";
  if (kind === "syndicate") {
    const group = dealGroupFor(room.caseId)!;
    const taken = new Set(room.members.map((m) => m.caseId));
    caseId = opts.caseId && group.cases.includes(opts.caseId) ? opts.caseId : (group.cases.find((x) => !taken.has(x)) ?? "");
    if (!caseId) return { error: "Every seat in this syndicate is taken.", status: 409 as const };
  }
  if (kind === "negotiate") role = room.members.some((m) => m.role === "seat") ? "counterparty" : "seat";
  const why = canJoin(kind, room.members, { role, caseId });
  if (why) return { error: why, status: 409 as const };
  const attemptId = kind === "team" ? room.attemptId : role === "counterparty" ? null : await memberAttempt(userId, caseId, room.mode as RoomMode);
  await prisma.labRoomMember.create({ data: { roomId: room.id, userId, role, caseId, attemptId: kind === "team" ? null : attemptId } });
  const c = getCase(caseId)!;
  await logActivity(room.id, userId, kind === "syndicate" ? `joined as ${c.seat.label} (${c.title}).` : kind === "negotiate" ? `joined as ${role === "seat" ? c.seat.label : c.counterparty.name}.` : "joined the room.");
  return { id: room.id, attemptId };
}

export async function logActivity(roomId: string, userId: string, text: string, data?: unknown) {
  await prisma.labRoomMessage.create({ data: { roomId, userId, kind: "activity", text: text.slice(0, 500), data: data === undefined ? undefined : (data as Prisma.InputJsonValue) } });
}

export async function postChat(userId: string, roomId: string, text: string) {
  const m = await prisma.labRoomMember.findUnique({ where: { roomId_userId: { roomId, userId } }, select: { id: true } });
  if (!m) return { error: "Not a member", status: 404 as const };
  const t = text.trim().slice(0, 1000);
  if (!t) return { error: "Empty message", status: 400 as const };
  await prisma.labRoomMessage.create({ data: { roomId, userId, kind: "chat", text: t } });
  return { ok: true };
}

/** What a member's attempt row exposes to the room board. */
type AttemptLite = { id: string; userId: string; caseId: string; status: string; rev: number; state: AttemptState; grading: AttemptGrading; totalScore: number | null; updatedAt: Date };

export async function roomView(userId: string, roomId: string, after?: string) {
  const room = await prisma.labRoom.findUnique({ where: { id: roomId }, include: { members: { include: { user: { select: { id: true, name: true } } }, orderBy: { joinedAt: "asc" } } } });
  if (!room) return null;
  const me = room.members.find((m) => m.userId === userId);
  if (!me) return null;
  await prisma.labRoomMember.update({ where: { id: me.id }, data: { lastSeenAt: new Date() } });
  const kind = room.kind as RoomKind;
  const ids = [...new Set([room.attemptId, ...room.members.map((m) => m.attemptId)].filter(Boolean) as string[])];
  const attempts = (await prisma.labAttempt.findMany({ where: { id: { in: ids } }, select: { id: true, userId: true, caseId: true, status: true, rev: true, state: true, grading: true, totalScore: true, updatedAt: true } })) as unknown as AttemptLite[];
  const byId = new Map(attempts.map((a) => [a.id, a]));
  const mine = me.attemptId ? byId.get(me.attemptId) : room.attemptId ? byId.get(room.attemptId) : undefined;
  const iFroze = Boolean(mine?.grading.frozen);
  const iSubmitted = mine?.status === "submitted";
  const now = Date.now();

  const members = room.members.map((m) => {
    const a = kind === "team" ? (room.attemptId ? byId.get(room.attemptId) : undefined) : m.attemptId ? byId.get(m.attemptId) : undefined;
    const c = getCase(m.caseId)!;
    const self = m.userId === userId;
    // Duels hide terms until you've frozen your own, and scores until you've submitted, so nobody can copy.
    const showTerms = kind !== "duel" || self || iFroze || iSubmitted;
    const showScore = kind !== "duel" || self || iSubmitted;
    const frozen = a?.grading.frozen;
    return {
      userId: m.userId,
      name: m.user.name,
      self,
      role: m.role,
      caseId: m.caseId,
      caseTitle: c.title,
      seatLabel: m.role === "counterparty" ? c.counterparty.name : c.seat.label,
      online: now - m.lastSeenAt.getTime() < ONLINE_MS,
      attemptId: self || kind === "team" ? (a?.id ?? null) : null,
      stage: a?.state.stage ?? null,
      status: a?.status ?? null,
      frozen: frozen && showTerms ? { terms: pickTerms(c.id, frozen.terms), text: termsText(c.id, pickTerms(c.id, frozen.terms)), decision: frozen.decision, decisionLabel: c.seat.actions.find((x) => x.id === frozen.decision)?.label ?? frozen.decision } : frozen ? { hidden: true as const } : null,
      score: a?.status === "submitted" && showScore ? a.totalScore : null,
    };
  });

  const msgs = await prisma.labRoomMessage.findMany({
    where: { roomId, ...(after ? { createdAt: { gt: new Date(after) } } : {}) },
    orderBy: { createdAt: "asc" },
    take: after ? 200 : 300,
    include: { user: { select: { name: true } } },
  });
  const messages = msgs.map((m) => ({ id: m.id, userId: m.userId, name: m.user.name, kind: m.kind, text: m.text, data: m.data, at: m.createdAt.toISOString() }));

  let negotiation: null | {
    offers: { at: string; terms: Inputs; text: string; outcome: string; message: string; counter?: Inputs; counterText: string | null; limit?: { outcome: string; why: string } }[];
    pending: boolean;
    counterpartyScore: ReturnType<typeof scoreCounterparty>;
  } = null;
  if (kind === "negotiate") {
    const seat = room.members.find((m) => m.role === "seat");
    const sa = seat?.attemptId ? byId.get(seat.attemptId) : undefined;
    const c = getCase(room.caseId)!;
    const key = KEYS[c.id];
    const isCp = me.role === "counterparty";
    const offers = (sa?.grading.negotiation ?? []).map((n) => ({
      at: n.at,
      terms: pickTerms(c.id, n.terms),
      text: termsText(c.id, pickTerms(c.id, n.terms)),
      outcome: n.outcome,
      message: n.message,
      counter: n.counter,
      counterText: n.counter ? termsText(c.id, pickTerms(c.id, n.counter)) : null,
      // Only the counterparty sees how an offer measures against their own private limits.
      limit: isCp ? (({ outcome, why }) => ({ outcome, why }))(key.negotiate(n.terms, [], c.scenarios.base)) : undefined,
    }));
    const frozen = sa?.grading.frozen ? { terms: sa.grading.frozen.terms, decision: sa.grading.frozen.decision } : null;
    negotiation = {
      offers,
      pending: offers.some((o) => o.outcome === "pending"),
      counterpartyScore: isCp || sa?.status === "submitted" ? scoreCounterparty(c, key, (sa?.grading.negotiation ?? []).map((n) => ({ terms: n.terms, at: n.at })) as Offer[], frozen) : null,
    };
  }

  return {
    room: { id: room.id, code: room.code, kind, caseId: room.caseId, mode: room.mode, hostId: room.hostId, status: room.status, attemptId: room.attemptId, createdAt: room.createdAt.toISOString() },
    me: { userId, role: me.role, caseId: me.caseId, attemptId: kind === "team" ? room.attemptId : me.attemptId },
    teamRev: kind === "team" && room.attemptId ? (byId.get(room.attemptId)?.rev ?? null) : null,
    members,
    messages,
    negotiation,
    group: kind === "syndicate" ? dealGroupFor(room.caseId) : null,
    serverTime: new Date().toISOString(),
  };
}

export type RoomView = NonNullable<Awaited<ReturnType<typeof roomView>>>;

/** "Senior leverage 4.50x · Spread 6.00%" for a case's negotiated terms. */
export function termsText(caseId: string, terms: Inputs): string {
  const c = getCase(caseId);
  if (!c) return "";
  return Object.entries(terms)
    .map(([k, v]) => {
      const sp = c.inputs.find((i) => i.key === k);
      return sp ? `${sp.label} ${fmt(v, sp.unit)}` : null;
    })
    .filter(Boolean)
    .join(" · ");
}

function pickTerms(caseId: string, terms: Inputs): Inputs {
  const c = getCase(caseId);
  if (!c) return {};
  return Object.fromEntries(Object.entries(terms).filter(([k]) => c.counterparty.terms.includes(k)));
}

/** If this attempt is the seat in a negotiation room with a human counterparty, returns that room. */
export async function humanCounterpartyRoom(attemptId: string) {
  const seat = await prisma.labRoomMember.findFirst({ where: { attemptId, role: "seat", room: { kind: "negotiate", status: "open" } }, select: { roomId: true, userId: true } });
  if (!seat) return null;
  const cp = await prisma.labRoomMember.findFirst({ where: { roomId: seat.roomId, role: "counterparty" }, select: { userId: true } });
  return cp ? { roomId: seat.roomId, counterpartyId: cp.userId } : null;
}

/**
 * The human counterparty answers the seat's pending offer. Writes into the seat's attempt (negotiation is graded
 * there) with optimistic concurrency, and logs the reply in the room.
 */
export async function replyToOffer(userId: string, roomId: string, reply: { outcome: "accept" | "counter" | "reject"; message: string; counter?: Inputs }) {
  const room = await prisma.labRoom.findUnique({ where: { id: roomId }, include: { members: true } });
  if (!room || room.kind !== "negotiate") return { error: "Not a negotiation room", status: 404 as const };
  if (!room.members.some((m) => m.userId === userId && m.role === "counterparty")) return { error: "Only the counterparty can reply.", status: 403 as const };
  const seat = room.members.find((m) => m.role === "seat");
  if (!seat?.attemptId) return { error: "No one has the seat yet.", status: 409 as const };
  const c = getCase(room.caseId)!;
  for (let i = 0; i < 3; i++) {
    const a = (await prisma.labAttempt.findUnique({ where: { id: seat.attemptId } })) as unknown as AttemptRow | null;
    if (!a) return { error: "Seat attempt missing", status: 404 as const };
    if (a.grading.frozen) return { error: "Terms are already frozen.", status: 409 as const };
    const g = structuredClone(a.grading);
    const last = g.negotiation[g.negotiation.length - 1];
    if (!last || last.outcome !== "pending") return { error: "There's no offer waiting for a reply.", status: 409 as const };
    const allowed = new Set(c.counterparty.terms);
    const counter = reply.outcome === "counter" && reply.counter ? { ...last.terms, ...Object.fromEntries(Object.entries(reply.counter).filter(([k, v]) => allowed.has(k) && Number.isFinite(v))) } : undefined;
    if (reply.outcome === "counter" && !counter) return { error: "A counter needs terms.", status: 400 as const };
    const message = reply.message.trim().slice(0, 600) || (reply.outcome === "accept" ? "Agreed." : reply.outcome === "reject" ? "No." : "Here's what we can do.");
    g.negotiation[g.negotiation.length - 1] = { ...last, outcome: reply.outcome, message, counter, why: `Reply from ${c.counterparty.name} (a classmate).` };
    const upd = await prisma.labAttempt.updateMany({ where: { id: a.id, rev: a.rev }, data: { grading: g as unknown as Prisma.InputJsonValue, rev: { increment: 1 } } });
    if (!upd.count) continue;
    await prisma.labRoomMessage.create({ data: { roomId, userId, kind: "reply", text: message, data: { outcome: reply.outcome, counter: counter ?? null } as Prisma.InputJsonValue } });
    return { ok: true };
  }
  return { error: "Busy — please retry.", status: 409 as const };
}

/**
 * Team credit: when the shared attempt is submitted, each other member gets their own submitted copy, so their
 * library scores and skill progress include the team's work.
 */
export async function creditTeam(attemptId: string) {
  const room = await prisma.labRoom.findFirst({ where: { attemptId, kind: "team" }, include: { members: true } });
  if (!room) return;
  const a = await prisma.labAttempt.findUnique({ where: { id: attemptId } });
  if (!a || a.status !== "submitted") return;
  for (const m of room.members) {
    if (m.userId === a.userId) continue;
    const has = await prisma.labAttempt.findFirst({ where: { userId: m.userId, parentId: attemptId }, select: { id: true } });
    if (has) continue;
    const copy = await prisma.labAttempt.create({
      data: {
        userId: m.userId,
        caseId: a.caseId,
        caseVersion: a.caseVersion,
        calcVersion: a.calcVersion,
        mode: a.mode,
        status: "submitted",
        seed: a.seed,
        rev: a.rev,
        state: a.state as Prisma.InputJsonValue,
        grading: a.grading as Prisma.InputJsonValue,
        score: (a.score ?? undefined) as Prisma.InputJsonValue | undefined,
        totalScore: a.totalScore,
        parentId: attemptId,
        startedAt: a.startedAt,
        submittedAt: a.submittedAt,
      },
      select: { id: true },
    });
    await prisma.labRoomMember.update({ where: { id: m.id }, data: { attemptId: copy.id } });
  }
}

/** Rooms the user belongs to, newest first, for the library. */
export async function myRooms(userId: string) {
  const ms = await prisma.labRoomMember.findMany({ where: { userId, room: { status: "open" } }, orderBy: { joinedAt: "desc" }, take: 8, include: { room: { include: { members: { select: { userId: true } } } } } });
  return ms.map((m) => ({ id: m.room.id, code: m.room.code, kind: m.room.kind as RoomKind, caseTitle: getCase(m.caseId)?.title ?? m.caseId, seat: m.role === "counterparty" ? (getCase(m.caseId)?.counterparty.name ?? "") : (getCase(m.caseId)?.seat.label ?? ""), members: m.room.members.length }));
}

export { PASS_DECISIONS };
