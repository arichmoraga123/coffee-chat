import { NextResponse } from "next/server";
import { getUserIdFromSession } from "@/lib/auth";
import { getCase } from "@/lib/lab/cases";
import { labAccess, type AttemptRow } from "@/lib/lab/server";
import { loadAccessibleAttempt } from "@/lib/lab/rooms-server";
import { defaultState } from "@/lib/lab/runtime";
import { buildWorkbook, parseWorkbook } from "@/lib/lab/workbook";
import type { LabCase } from "@/lib/lab/types";

export const runtime = "nodejs";

const MAX_BYTES = 5 * 1024 * 1024;

function downsideLocked(c: LabCase, a: AttemptRow) {
  const p = c.checkpoints.find((x) => x.unlocks === "downside");
  return Boolean(p) && !a.grading.checks?.[p!.id] && a.mode !== "sandbox" && a.status !== "submitted";
}

async function load(id: string) {
  const userId = await getUserIdFromSession();
  if (!userId) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (!(await labAccess(userId))) return { error: NextResponse.json({ error: "Not available" }, { status: 404 }) };
  const a = await loadAccessibleAttempt(userId, id);
  const c = a ? getCase(a.caseId) : null;
  if (!a || !c) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  return { a, c, state: { ...defaultState(c), ...a.state } };
}

/** Download the attempt as a banking-style Excel model (the last saved state). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = await load((await params).id);
  if ("error" in r) return r.error;
  const { a, c, state } = r;
  const buf = await buildWorkbook({ c, state, downsideLocked: downsideLocked(c, a), frozen: Boolean(a.grading.frozen), attemptId: a.id, rev: a.rev, mode: a.mode, exportedAt: new Date() });
  const name = `${c.company} - ${c.seat.label} Model.xlsx`.replace(/[^A-Za-z0-9 .,&()-]/g, "");
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
    },
  });
}

/**
 * Read an edited copy. Returns the assumptions it holds as a state patch plus a list of changes; nothing is saved
 * here. The client applies the patch through its normal save (so team rooms merge it like any other edit).
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = await load((await params).id);
  if ("error" in r) return r.error;
  const { a, c, state } = r;
  if (a.status === "submitted") return NextResponse.json({ error: "This attempt is submitted. Start a replay or a sandbox to use the workbook." }, { status: 400 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose an .xlsx file." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "That file is larger than 5 MB." }, { status: 413 });
  if (!/\.xlsx$/i.test(file.name)) return NextResponse.json({ error: "Upload the .xlsx workbook you exported." }, { status: 400 });
  const res = await parseWorkbook(c, state, await file.arrayBuffer(), { downsideLocked: downsideLocked(c, a), frozen: Boolean(a.grading.frozen) });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 422 });
  return NextResponse.json({ ...res, rev: a.rev });
}
