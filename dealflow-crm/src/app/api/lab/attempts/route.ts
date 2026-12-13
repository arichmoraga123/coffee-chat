import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserIdFromSession } from "@/lib/auth";
import { createAttempt, labAccess } from "@/lib/lab/server";

const Body = z.object({
  caseId: z.string().min(1).max(80),
  mode: z.enum(["guided", "independent", "interview", "sandbox"]),
  timeLimitMin: z.number().int().min(10).max(45).nullable().optional(),
  fromAttemptId: z.string().max(64).optional(),
  clone: z.boolean().optional(),
  fresh: z.boolean().optional(),
});

/** Start (or resume) an attempt. Re-posting the same start returns the existing active attempt. */
export async function POST(req: Request) {
  const userId = await getUserIdFromSession();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await labAccess(userId))) return NextResponse.json({ error: "Not available" }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const r = await createAttempt(userId, parsed.data);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json(r);
}
