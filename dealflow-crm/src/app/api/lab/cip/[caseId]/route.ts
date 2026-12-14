import { NextResponse } from "next/server";
import { getUserIdFromSession } from "@/lib/auth";
import { labAccess } from "@/lib/lab/server";
import { readCip } from "@/lib/lab/cip-files";

/** The seller deck's page layout (titles and pressable elements). Answer data is never in it. */
export async function GET(_req: Request, { params }: { params: Promise<{ caseId: string }> }) {
  const userId = await getUserIdFromSession();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await labAccess(userId))) return NextResponse.json({ error: "Not available" }, { status: 404 });
  const buf = await readCip((await params).caseId, "json");
  if (!buf) return NextResponse.json({ error: "No deck for this case" }, { status: 404 });
  return new NextResponse(new Uint8Array(buf), { headers: { "content-type": "application/json", "cache-control": "private, max-age=3600" } });
}
