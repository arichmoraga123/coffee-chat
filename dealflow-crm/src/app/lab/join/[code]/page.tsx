import { notFound, redirect } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCase } from "@/lib/lab/cases";
import { labAccess } from "@/lib/lab/server";
import { dealGroupFor, normalizeCode, roomKind } from "@/lib/lab/rooms";
import { JoinPanel } from "@/components/lab/room/join-panel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Join a deal room" };

export default async function LabJoinPage({ params }: { params: Promise<{ code: string }> }) {
  const userId = await requireUserId();
  if (!(await labAccess(userId))) notFound();
  const code = normalizeCode((await params).code);
  const room = await prisma.labRoom.findUnique({ where: { code }, include: { host: { select: { name: true } }, members: { select: { userId: true, role: true, caseId: true } } } });
  if (room?.members.some((m) => m.userId === userId)) redirect(`/lab/room/${room.id}`);
  const c = room ? getCase(room.caseId) : null;
  const k = room ? roomKind(room.kind) : null;
  if (!room || room.status !== "open" || !c || !k) return <JoinPanel code={code} room={null} />;
  const group = room.kind === "syndicate" ? dealGroupFor(room.caseId) : null;
  const taken = new Set(room.members.map((m) => m.caseId));
  const seats = group
    ? group.cases.map((id) => {
        const x = getCase(id)!;
        return { caseId: id, label: x.seat.label, title: x.title, taken: taken.has(id) };
      })
    : [];
  const youWillBe = room.kind === "negotiate" ? (room.members.some((m) => m.role === "seat") ? `${c.counterparty.name} (the counterparty)` : c.seat.label) : room.kind === "syndicate" ? null : c.seat.label;
  return (
    <JoinPanel
      code={code}
      room={{ kind: room.kind, kindLabel: k.label, blurb: k.blurb, caseTitle: c.title, host: room.host.name, members: room.members.length, max: k.max, seats, youWillBe }}
    />
  );
}
