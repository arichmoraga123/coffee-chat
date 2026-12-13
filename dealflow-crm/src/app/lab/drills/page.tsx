import { randomInt } from "crypto";
import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { labAccess } from "@/lib/lab/server";
import { DRILL_CONCEPTS, makeDrill } from "@/lib/lab/drills";
import { LabDrills } from "@/components/lab/lab-drills";

export const dynamic = "force-dynamic";
export const metadata = { title: "Lab drills" };

export default async function LabDrillsPage({ searchParams }: { searchParams: Promise<{ concept?: string; seed?: string }> }) {
  const userId = await requireUserId();
  if (!(await labAccess(userId))) notFound();
  const sp = await searchParams;
  const concept = DRILL_CONCEPTS.some((d) => d.id === sp.concept) ? sp.concept! : DRILL_CONCEPTS[0].id;
  const seed = sp.seed && /^\d{1,9}$/.test(sp.seed) ? Number(sp.seed) : randomInt(1_000_000_000);
  const d = makeDrill(concept, seed)!;
  const history = await prisma.labAttempt.findMany({ where: { userId, mode: "drill" }, select: { caseId: true, totalScore: true }, take: 500, orderBy: { updatedAt: "desc" } });
  const stats: Record<string, { done: number; right: number }> = {};
  for (const h of history) {
    const k = h.caseId.slice(6);
    stats[k] = stats[k] ?? { done: 0, right: 0 };
    stats[k].done++;
    if ((h.totalScore ?? 0) >= 100) stats[k].right++;
  }
  // The answer stays on the server; the client gets the prompt and givens only.
  return <LabDrills key={`${concept}-${seed}`} concepts={DRILL_CONCEPTS} concept={concept} seed={seed} drill={{ title: d.title, prompt: d.prompt, givens: d.givens, unit: d.unit }} stats={stats} />;
}
