import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { getCase } from "@/lib/lab/cases";
import { KEYS } from "@/lib/lab/keys";
import { debrief } from "@/lib/lab/attempt-logic";
import { labAccess, publicAttempt, unlockedFor } from "@/lib/lab/server";
import { loadAccessibleAttempt, roomForAttempt } from "@/lib/lab/rooms-server";
import type { AttemptScore } from "@/lib/lab/types";
import { LabRunner } from "@/components/lab/runner/runner";

export const dynamic = "force-dynamic";
export const metadata = { title: "Underwriting Lab" };

export default async function LabAttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId();
  if (!(await labAccess(userId))) notFound();
  const a = await loadAccessibleAttempt(userId, (await params).id);
  if (!a) notFound();
  const c = getCase(a.caseId);
  const key = c ? KEYS[c.id] : undefined;
  if (!c || !key) notFound();
  const submitted = a.status === "submitted";
  const linked = c.linkedCaseId ? getCase(c.linkedCaseId) : null;
  const room = await roomForAttempt(userId, a.id);
  return (
    <LabRunner
      c={c}
      attempt={publicAttempt(a)}
      unlocked={unlockedFor(c, a)}
      initialDebrief={submitted ? debrief(c, key, a.state, a.grading) : null}
      initialScore={submitted ? ((a.score as AttemptScore | null) ?? null) : null}
      linkedTitle={linked ? linked.seat.label : null}
      room={room}
    />
  );
}
