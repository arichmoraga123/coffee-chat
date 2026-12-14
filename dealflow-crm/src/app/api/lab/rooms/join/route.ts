import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserIdFromSession } from "@/lib/auth";
import { labAccess } from "@/lib/lab/server";
import { joinRoom } from "@/lib/lab/rooms-server";
import { normalizeCode } from "@/lib/lab/rooms";

const Body = z.object({ code: z.string().min(4).max(12), caseId: z.string().max(80).optional() });

/** Join a room by its code. Joining twice is harmless and returns the same membership. */
export async function POST(req: Request) {
  const userId = await getUserIdFromSession();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await labAccess(userId))) return NextResponse.json({ error: "Not available" }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a room code." }, { status: 400 });
  const r = await joinRoom(userId, { code: normalizeCode(parsed.data.code), caseId: parsed.data.caseId });
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json(r);
}
