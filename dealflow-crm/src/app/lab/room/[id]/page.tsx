import { notFound, redirect } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCase } from "@/lib/lab/cases";
import { labAccess } from "@/lib/lab/server";
import { RoomClient } from "@/components/lab/room/room-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Deal room" };

export default async function LabRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId();
  if (!(await labAccess(userId))) notFound();
  const room = await prisma.labRoom.findUnique({ where: { id: (await params).id }, select: { id: true, code: true, caseId: true, members: { select: { userId: true } } } });
  if (!room) notFound();
  if (!room.members.some((m) => m.userId === userId)) redirect(`/lab/join/${room.code}`);
  const c = getCase(room.caseId);
  if (!c) notFound();
  const termSpecs = c.counterparty.terms.map((k) => c.inputs.find((i) => i.key === k)).filter((x): x is NonNullable<typeof x> => Boolean(x));
  return (
    <RoomClient
      roomId={room.id}
      info={{
        id: c.id,
        title: c.title,
        company: c.company,
        proposal: c.proposal,
        seatLabel: c.seat.label,
        counterparty: c.counterparty,
        termSpecs,
        proposed: Object.fromEntries(termSpecs.map((s) => [s.key, c.scenarios.base[s.key]])),
      }}
    />
  );
}
