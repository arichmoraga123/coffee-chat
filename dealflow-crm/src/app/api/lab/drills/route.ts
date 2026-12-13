import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { getUserIdFromSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { makeDrill } from "@/lib/lab/drills";
import { gradeNumeric } from "@/lib/lab/attempt-logic";
import { labAccess } from "@/lib/lab/server";
import { CALC_VERSION } from "@/lib/lab/types";

const Body = z.object({ concept: z.string().max(40), seed: z.number().int().min(0).max(2_147_483_647), value: z.number().finite(), assisted: z.boolean().default(false) });

/** Grades a drill on the server (regenerating it from the seed) and records it for skill progress. */
export async function POST(req: Request) {
  const userId = await getUserIdFromSession();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await labAccess(userId))) return NextResponse.json({ error: "Not available" }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid drill" }, { status: 400 });
  const d = makeDrill(parsed.data.concept, parsed.data.seed);
  if (!d) return NextResponse.json({ error: "Unknown concept" }, { status: 404 });
  const r = gradeNumeric({ answer: d.answer, tolerance: d.tolerance }, parsed.data.value);
  const correct = r.code === "correct";
  await prisma.labAttempt.create({
    data: {
      userId,
      caseId: `drill:${d.concept}`,
      caseVersion: 1,
      calcVersion: CALC_VERSION,
      mode: "drill",
      status: "submitted",
      seed: parsed.data.seed,
      state: { concept: d.concept } as Prisma.InputJsonValue,
      grading: { checks: { drill: { checkpointId: "drill", tries: 1, correct, code: r.code, fraction: r.fraction, feedback: r.message, answer: { value: parsed.data.value }, hintLevel: parsed.data.assisted ? 3 : 0, revealed: false, at: new Date().toISOString() } }, hints: {}, diligence: [], negotiation: [] } as Prisma.InputJsonValue,
      totalScore: correct ? 100 : 0,
      submittedAt: new Date(),
    },
  });
  return NextResponse.json({ correct, code: r.code, feedback: r.message, answer: d.answer, worked: d.worked, explanation: d.explanation });
}
