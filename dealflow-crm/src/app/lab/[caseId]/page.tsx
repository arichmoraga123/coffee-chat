import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCase } from "@/lib/lab/cases";
import { KEYS } from "@/lib/lab/keys";
import { labAccess } from "@/lib/lab/server";
import { CaseStart } from "@/components/lab/case-start";
import { dealGroupFor } from "@/lib/lab/rooms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Underwriting Lab" };

export default async function LabCasePage({ params }: { params: Promise<{ caseId: string }> }) {
  const userId = await requireUserId();
  if (!(await labAccess(userId))) notFound();
  const c = getCase((await params).caseId);
  if (!c || !KEYS[c.id]) notFound();
  const linked = c.linkedCaseId ? getCase(c.linkedCaseId) : null;
  const attempts = await prisma.labAttempt.findMany({
    where: { userId, caseId: { in: [c.id, ...(linked ? [linked.id] : [])] } },
    orderBy: { updatedAt: "desc" },
    take: 30,
    select: { id: true, caseId: true, mode: true, status: true, totalScore: true, updatedAt: true },
  });
  return (
    <CaseStart
      c={{ id: c.id, company: c.company, title: c.title, strategy: c.strategy, seat: c.seat, industry: c.industry, difficulty: c.difficulty, minutes: c.minutes, skills: c.skills, tagline: c.tagline, proposal: c.proposal, asOf: c.asOf, units: c.units, exhibits: c.exhibits.length, checkpoints: c.checkpoints.length }}
      linked={linked ? { id: linked.id, seat: linked.seat.label } : null}
      rooms={{ counterpartyName: c.counterparty.name, groupLabel: dealGroupFor(c.id)?.label ?? null }}
      attempts={attempts.map((a) => ({ id: a.id, caseId: a.caseId, mode: a.mode, status: a.status, score: a.totalScore, updatedAt: a.updatedAt.toISOString() }))}
    />
  );
}
