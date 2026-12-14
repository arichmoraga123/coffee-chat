import { NextResponse } from "next/server";
import { getUserIdFromSession } from "@/lib/auth";
import { labAccess } from "@/lib/lab/server";
import { roomView } from "@/lib/lab/rooms-server";

/** Room state for polling: members, presence, progress, messages after `after`, and negotiation offers. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await getUserIdFromSession();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await labAccess(userId))) return NextResponse.json({ error: "Not available" }, { status: 404 });
  const after = new URL(req.url).searchParams.get("after") ?? undefined;
  const v = await roomView(userId, (await params).id, after && !Number.isNaN(Date.parse(after)) ? after : undefined);
  if (!v) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(v);
}
