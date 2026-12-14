/**
 * Underwriting Lab — Excel workbook round trip. Export every case, read it back untouched (no changes), then edit
 * cells the way a user would and check exactly what syncs. Expected values are set by hand below.
 * Run: npx tsx scripts/test-lab-workbook.ts
 */
import ExcelJS from "exceljs";
import { CASES, getCase } from "../src/lib/lab/cases";
import { defaultState, effectiveInputs } from "../src/lib/lab/runtime";
import { buildWorkbook, parseWorkbook } from "../src/lib/lab/workbook";
import type { AttemptState, LabCase } from "../src/lib/lab/types";

let failed = 0;
let passed = 0;
function ok(label: string, cond: boolean, detail?: unknown) {
  if (cond) passed++;
  else {
    failed++;
    console.error(`FAIL ${label}`, detail ?? "");
  }
}

const ctx = (c: LabCase, state: AttemptState, downsideLocked = false, frozen = false) => ({ c, state, downsideLocked, frozen, attemptId: "att1", rev: 3, mode: "guided", exportedAt: new Date("2026-03-01T12:00:00Z") });
const toAB = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

async function edit(buf: Buffer, fn: (wb: ExcelJS.Workbook) => void) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(toAB(buf));
  fn(wb);
  return Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer);
}

function rowOf(ws: ExcelJS.Worksheet, key: string) {
  let keyCol = 0;
  ws.getRow(5).eachCell((cell, n) => {
    if (cell.value === "key") keyCol = n;
  });
  let row = 0;
  ws.eachRow((r, n) => {
    if (r.getCell(keyCol).value === key) row = n;
  });
  return row;
}

async function main() {
  // 1. Every case: untouched export reads back with no changes and no warnings.
  for (const c of CASES) {
    const st = defaultState(c);
    const buf = await buildWorkbook(ctx(c, st));
    const r = await parseWorkbook(c, st, toAB(buf), { downsideLocked: false, frozen: false });
    ok(`${c.id}: parses`, r.ok, r);
    if (r.ok) {
      ok(`${c.id}: untouched = no changes`, r.changes.length === 0, r.changes);
      ok(`${c.id}: untouched = no warnings`, r.warnings.length === 0, r.warnings);
      for (const s of ["base", "downside", "upside", "custom"] as const) ok(`${c.id}: ${s} identical`, JSON.stringify(effectiveInputs(c, { ...st, ...r.patch }, s)) === JSON.stringify(effectiveInputs(c, st, s)));
    }
  }

  // 2. Summit lender edits. Columns: C Base, D Downside, E Upside, F Custom (from the template).
  const c = getCase("summit-lender")!;
  const st = defaultState(c);
  const op = c.inputs.find((i) => i.kind === "operating" && i.key !== c.adjustmentBase?.input)!;
  const term = c.inputs.find((i) => i.kind === "term")!;
  const adj = c.adjustments![0];
  const baseOp = effectiveInputs(c, st, "base")[op.key];
  const newBase = Math.min(op.max, baseOp + op.step);
  const newTerm = term.min;
  const buf = await buildWorkbook(ctx(c, st));
  const edited = await edit(buf, (wb) => {
    const ws = wb.getWorksheet("Assumptions")!;
    ws.getRow(rowOf(ws, `o:${op.key}`)).getCell(3).value = newBase; // Base operating input
    ws.getRow(rowOf(ws, `o:${op.key}`)).getCell(5).value = "abc"; // Upside: text → warning, ignored
    ws.getRow(rowOf(ws, `t:${term.key}`)).getCell(3).value = newTerm; // a term
    const b = wb.getWorksheet("Adjustments")!;
    b.getRow(rowOf(b, `adj:${adj.id}`)).getCell(3).value = "Challenge";
    b.getRow(rowOf(b, `adj:${adj.id}`)).getCell(5).value = "No signed plan";
  });
  let r = await parseWorkbook(c, st, toAB(edited), { downsideLocked: false, frozen: false });
  ok("edit parses", r.ok, r);
  if (r.ok) {
    ok("base override set", r.patch.overrides.base?.[op.key] === newBase, r.patch.overrides.base);
    // Custom is linked (formula = Base), so it follows the new Base with no custom override.
    ok("custom follows base", effectiveInputs(c, { ...st, ...r.patch }, "custom")[op.key] === newBase && !r.patch.overrides.custom?.[op.key]);
    ok("term set", r.patch.terms[term.key] === newTerm, r.patch.terms);
    ok("adjustment challenged", r.patch.adjustments[adj.id] === "challenge");
    ok("adjustment note", r.patch.adjustmentNotes[adj.id] === "No signed plan");
    ok("text cell warned", r.warnings.some((w) => w.includes("isn't a number")), r.warnings);
    ok("changes listed", r.changes.some((x) => x.startsWith(`Base · ${op.label}`)) && r.changes.some((x) => x.startsWith(`Adjustment · ${adj.label}`)), r.changes);
  }

  // 3. Out of range is rejected; frozen terms are ignored.
  const bad = await edit(buf, (wb) => {
    const ws = wb.getWorksheet("Assumptions")!;
    ws.getRow(rowOf(ws, `o:${op.key}`)).getCell(3).value = op.max + 1000;
    ws.getRow(rowOf(ws, `t:${term.key}`)).getCell(3).value = newTerm;
  });
  r = await parseWorkbook(c, st, toAB(bad), { downsideLocked: false, frozen: true });
  ok("out of range ignored", r.ok && r.patch.overrides.base?.[op.key] === undefined && r.warnings.some((w) => w.includes("outside")), r);
  ok("frozen term kept", r.ok && r.patch.terms[term.key] === st.terms[term.key] && r.warnings.some((w) => w.includes("frozen")), r.ok && r.warnings);

  // 4. Unlinking Custom: type a value and set the flag to No.
  const cust = await edit(buf, (wb) => {
    const ws = wb.getWorksheet("Assumptions")!;
    ws.getRow(rowOf(ws, `o:${op.key}`)).getCell(6).value = newBase;
    ws.getRow(rowOf(ws, "s:customLinked")).getCell(6).value = "No";
  });
  r = await parseWorkbook(c, st, toAB(cust), { downsideLocked: false, frozen: false });
  ok("custom unlinked with its own value", r.ok && r.patch.customLinked === false && r.patch.overrides.custom?.[op.key] === newBase, r.ok && r.patch);

  // 5. Downside locked: no Downside column exported, and no downside values read.
  const locked = await buildWorkbook(ctx(c, st, true));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(toAB(locked));
  const heads: string[] = [];
  wb.getWorksheet("Assumptions")!.getRow(5).eachCell((cell) => heads.push(String(cell.value)));
  ok("downside column hidden when locked", !heads.includes("Downside") && !wb.getWorksheet("Downside Case"), heads);

  // 6. Wrong case and foreign files are rejected.
  const other = getCase("patchbay-seed") ?? CASES.find((x) => x.id !== c.id)!;
  const wrong = await parseWorkbook(other, defaultState(other), toAB(buf), { downsideLocked: false, frozen: false });
  ok("wrong case rejected", !wrong.ok);
  const plain = new ExcelJS.Workbook();
  plain.addWorksheet("Sheet1").getCell("A1").value = 1;
  const pb = Buffer.from((await plain.xlsx.writeBuffer()) as ArrayBuffer);
  ok("foreign workbook rejected", !(await parseWorkbook(c, st, toAB(pb), { downsideLocked: false, frozen: false })).ok);
  ok("garbage rejected", !(await parseWorkbook(c, st, new TextEncoder().encode("not a zip").buffer as ArrayBuffer, { downsideLocked: false, frozen: false })).ok);

  console.log(`workbook: ${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}
main();
