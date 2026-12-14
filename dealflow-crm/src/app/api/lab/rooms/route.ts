import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserIdFromSession } from "@/lib/auth";
import { labAccess } from "@/lib/lab/server";
import { createRoom } from "@/lib/lab/rooms-server";

const Body = z.object({
  caseId: z.string().min(1).max(80),
  kind: z.enum(["team", "duel", "syndicate", "negotiate"]),
  mode: z.enum(["guided", "independent"]),
  role: z.enum(["seat", "counterparty"]).optional(),
});

/** Open a deal room for a case. The creator joins immediately (with their own or the team's attempt). */
export async function POST(req: Request) {
  const userId = await getUserIdFromSession();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await labAccess(userId))) return NextResponse.json({ error: "Not available" }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const r = await createRoom(userId, parsed.data);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json(r);
}
