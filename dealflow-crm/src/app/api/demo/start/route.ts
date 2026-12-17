import { NextResponse } from "next/server";
import { demoEnabled } from "@/lib/demo";
import { startDemo } from "@/lib/demo-server";

export const dynamic = "force-dynamic";

/** Whether the demo is switched on (DEMO_ENABLED). */
export async function GET() {
  return NextResponse.json({ enabled: demoEnabled() });
}

/** Creates a throwaway demo account and returns one-time credentials for the client to sign in with. */
export async function POST(req: Request) {
  if (!demoEnabled()) return NextResponse.json({ error: "The demo isn't available right now." }, { status: 404 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
  const r = await startDemo(ip);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ email: r.email, password: r.password }, { headers: { "cache-control": "no-store" } });
}
