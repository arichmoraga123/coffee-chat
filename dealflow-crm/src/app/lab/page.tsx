import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CASES } from "@/lib/lab/cases";
import { labAccess } from "@/lib/lab/server";
import { skillProgress } from "@/lib/lab/progress";
import type { AttemptGrading } from "@/lib/lab/types";
import { myRooms } from "@/lib/lab/rooms-server";
import { LabLibrary, type CaseCard } from "@/components/lab/lab-library";

export const dynamic = "force-dynamic";
export const metadata = { title: "Underwriting Lab" };

export default async function LabPage() {
  const userId = await requireUserId();
  if (!(await labAccess(userId))) notFound();
  const attempts = await prisma.labAttempt.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 400,
    select: { id: true, caseId: true, mode: true, status: true, totalScore: true, updatedAt: true, grading: true },
  });
  const cards: CaseCard[] = CASES.map((c) => {
    const mine = attempts.filter((a) => a.caseId === c.id);
    const active = mine.find((a) => a.status === "active" && a.mode !== "sandbox");
    const scores = mine.filter((a) => a.status === "submitted" && a.totalScore !== null).map((a) => a.totalScore as number);
    return {
      id: c.id,
      title: c.title,
      company: c.company,
      seat: c.seat.label,
      strategy: c.strategy,
      specialty: c.specialty ?? null,
      track: c.track,
      industry: c.industry,
      difficulty: c.difficulty,
      minutes: c.minutes,
      skills: c.skills,
      tagline: c.tagline,
      linkedCaseId: c.linkedCaseId ?? null,
      activeAttemptId: active?.id ?? null,
      best: scores.length ? Math.max(...scores) : null,
      attempts: mine.filter((a) => a.mode !== "sandbox").length,
    };
  });
  const progress = skillProgress(
    CASES,
    attempts.filter((a) => a.mode !== "sandbox").map((a) => ({ caseId: a.caseId, grading: a.grading as unknown as AttemptGrading, updatedAt: a.updatedAt })),
  );
  const recent = attempts
    .filter((a) => !a.caseId.startsWith("drill:"))
    .slice(0, 6)
    .map((a) => ({ id: a.id, caseId: a.caseId, title: CASES.find((c) => c.id === a.caseId)?.company ?? a.caseId, seat: CASES.find((c) => c.id === a.caseId)?.seat.label ?? "", mode: a.mode, status: a.status, score: a.totalScore, updatedAt: a.updatedAt.toISOString() }));
  const rooms = await myRooms(userId);
  return <LabLibrary cards={cards} progress={progress} recent={recent} rooms={rooms} />;
}
