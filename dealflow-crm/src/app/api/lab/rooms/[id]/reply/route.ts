import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserIdFromSession } from "@/lib/auth";
import { labAccess } from "@/lib/lab/server";
import { replyToOffer } from "@/lib/lab/rooms-server";

const Body = z.object({
  outcome: z.enum(["accept", "counter", "reject"]),
  message: z.string().max(600),
  counter: z.record(z.string().max(40), z.number().finite()).optional(),
});

/** The human counterparty accepts, counters or rejects the seat's pending offer. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await getUserIdFromSession();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await labAccess(userId))) return NextResponse.json({ error: "Not available" }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid reply" }, { status: 400 });
  const r = await replyToOffer(userId, (await params).id, parsed.data);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json(r);
}
