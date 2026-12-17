import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { DEMO_AI_MESSAGE, DEMO_BLOCKED_MESSAGE, DEMO_ROLE, demoDecision } from "@/lib/demo";

/**
 * Demo sandbox fence. Only demo accounts are affected: everyone else passes straight through.
 * Routes still check their own auth; this only narrows what a demo account can reach.
 */
export async function proxy(req: NextRequest) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET });
  if (token?.role !== DEMO_ROLE) return NextResponse.next();

  const d = demoDecision(req.nextUrl.pathname, req.method);
  if (d.ok) return NextResponse.next();
  if (d.kind === "page") {
    const url = new URL("/demo/locked", req.url);
    if (d.feature) url.searchParams.set("f", d.feature);
    return NextResponse.redirect(url);
  }
  return NextResponse.json({ error: d.kind === "ai" ? DEMO_AI_MESSAGE : DEMO_BLOCKED_MESSAGE, demo: true }, { status: 403 });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2?)$).*)"],
};
