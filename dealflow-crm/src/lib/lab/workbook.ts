/**
 * Banking-style Excel workbook for a Lab attempt: export the student's model (assumptions by scenario, contract
 * terms, the adjustment bridge and the model's outputs), and read an edited copy back.
 *
 * Reading never evaluates anything in the file: it takes the numbers typed into the shaded input cells (and the
 * bridge decisions), checks them against each input's range and returns a state patch. Outputs are always
 * recomputed by the Lab's own engine.
 */
import ExcelJS from "exceljs";
import { authored, compute, effectiveInputs, runTests, SCENARIO_LABELS } from "./runtime";
import type { AttemptState, InputSpec, Inputs, LabCase, ScenarioId, Unit } from "./types";

export const TEMPLATE_ID = "prospect-lab-model";
export const TEMPLATE_VERSION = 1;
const META = "_meta";
const ASSUMPTIONS = "Assumptions";
const BRIDGE = "Adjustments";

const FONT = "Arial";
const NAVY = "FF1F3864";
const BLUE = "FF0000FF";
const GREEN = "FF008000";
const GREY = "FF7F7F7F";
const INPUT_FILL = "FFFFF2CC";
const RULE = "FFBFBFBF";

const EDITABLE: ScenarioId[] = ["base", "downside", "upside", "custom"];

export function numFmt(u: Unit): string {
  switch (u) {
    case "usd_m":
    case "usd":
      return '#,##0.00_);(#,##0.00);"–"_)';
    case "x":
      return '0.00"x"_);(0.00"x")';
    case "pct":
    case "bps":
    case "cents":
      return "0.00%_);(0.00%)";
    case "years":
    case "months":
      return "0.0_);(0.0)";
    case "count":
    case "shares_m":
    case "mwh_k":
      return '#,##0.00_);(#,##0.00);"–"_)';
    default:
      return "General";
  }
}

export function unitLabel(u: Unit, units: string): string {
  switch (u) {
    case "usd_m":
      return units.includes("$") || units.toLowerCase().includes("usd") ? "$M" : "M";
    case "usd":
      return "$";
    case "x":
      return "x";
    case "pct":
      return "%";
    case "bps":
      return "% (bps)";
    case "cents":
      return "% of claim";
    case "years":
      return "years";
    case "months":
      return "months";
    case "count":
      return "#";
    case "shares_m":
      return "M shares";
    case "mwh_k":
      return "000 MWh";
    default:
      return "";
  }
}

type Ctx = { c: LabCase; state: AttemptState; downsideLocked: boolean; frozen: boolean; attemptId: string; rev: number; mode: string; exportedAt: Date };

const colLetter = (n: number) => {
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

function title(ws: ExcelJS.Worksheet, c: LabCase, sub: string, width: number) {
  ws.getCell("A1").value = c.company;
  ws.getCell("A1").font = { name: FONT, size: 14, bold: true, color: { argb: NAVY } };
  ws.getCell("A2").value = sub;
  ws.getCell("A2").font = { name: FONT, size: 11, bold: true };
  ws.getCell("A3").value = `(${c.units})`;
  ws.getCell("A3").font = { name: FONT, size: 9, italic: true, color: { argb: GREY } };
  const r = ws.getRow(3);
  for (let i = 1; i <= width; i++) r.getCell(i).border = { bottom: { style: "medium", color: { argb: NAVY } } };
}

function headerRow(ws: ExcelJS.Worksheet, row: number, values: string[], alignRightFrom = 2) {
  const r = ws.getRow(row);
  values.forEach((v, i) => {
    const cell = r.getCell(i + 1);
    cell.value = v;
    cell.font = { name: FONT, size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
    cell.alignment = { horizontal: i + 1 >= alignRightFrom ? "right" : "left", vertical: "middle" };
  });
  r.height = 16;
}

function section(ws: ExcelJS.Worksheet, row: number, label: string, width: number) {
  const r = ws.getRow(row);
  r.getCell(1).value = label;
  r.getCell(1).font = { name: FONT, size: 10, bold: true, underline: true };
  for (let i = 1; i <= width; i++) r.getCell(i).border = { bottom: { style: "thin", color: { argb: RULE } } };
}

function baseFont(ws: ExcelJS.Worksheet) {
  ws.eachRow((row) =>
    row.eachCell((cell) => {
      if (!cell.font?.name) cell.font = { ...(cell.font ?? {}), name: FONT, size: 10 };
    }),
  );
}

function inputCell(cell: ExcelJS.Cell, v: number, spec: InputSpec) {
  cell.value = v;
  cell.numFmt = numFmt(spec.unit);
  cell.font = { name: FONT, size: 10, color: { argb: BLUE } };
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INPUT_FILL } };
  cell.border = { top: { style: "hair", color: { argb: RULE } }, bottom: { style: "hair", color: { argb: RULE } }, left: { style: "hair", color: { argb: RULE } }, right: { style: "hair", color: { argb: RULE } } };
  cell.dataValidation = {
    type: "decimal",
    operator: "between",
    allowBlank: false,
    showErrorMessage: true,
    errorTitle: "Out of range",
    error: `${spec.label} must be between ${spec.min} and ${spec.max}.`,
    formulae: [spec.min, spec.max],
  };
}

function linkCell(cell: ExcelJS.Cell, formula: string, result: number, unit: Unit, color = GREEN, shaded = true) {
  cell.value = { formula, result };
  cell.numFmt = numFmt(unit);
  cell.font = { name: FONT, size: 10, color: { argb: color } };
  if (shaded) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INPUT_FILL } };
}

function refCell(cell: ExcelJS.Cell, v: number | null, unit: Unit) {
  cell.value = v;
  cell.numFmt = numFmt(unit);
  cell.font = { name: FONT, size: 10, italic: true, color: { argb: GREY } };
}

function outCell(cell: ExcelJS.Cell, v: number | string | null, unit: Unit, bold = false) {
  cell.value = typeof v === "number" && !Number.isFinite(v) ? null : v;
  if (typeof v === "number") cell.numFmt = numFmt(unit);
  cell.font = { name: FONT, size: 10, bold };
  cell.alignment = { horizontal: typeof v === "string" ? "left" : "right" };
}

export async function buildWorkbook(x: Ctx): Promise<Buffer> {
  const { c, state } = x;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Prospect";
  wb.created = x.exportedAt;
  wb.calcProperties.fullCalcOnLoad = true;

  const scenarios: ScenarioId[] = EDITABLE.filter((s) => !(s === "downside" && x.downsideLocked));
  const results = Object.fromEntries([...scenarios, "seller" as ScenarioId].map((s) => {
    const inputs = effectiveInputs(c, state, s);
    return [s, { inputs, result: compute(c, inputs) }];
  })) as Record<ScenarioId, { inputs: Inputs; result: ReturnType<typeof compute> }>;

  // ── Cover ──
  const cover = wb.addWorksheet("Cover", { views: [{ showGridLines: false }] });
  cover.columns = [{ width: 4 }, { width: 28 }, { width: 70 }];
  cover.getCell("B2").value = c.company;
  cover.getCell("B2").font = { name: FONT, size: 18, bold: true, color: { argb: NAVY } };
  cover.getCell("B3").value = `${c.seat.label} model`;
  cover.getCell("B3").font = { name: FONT, size: 12, bold: true };
  const info: [string, string][] = [
    ["Industry", c.industry],
    ["Information as of", c.asOf],
    ["Units", c.units],
    ["Your seat", c.seat.role],
    ["Decision", c.seat.decision],
    ["Exported", x.exportedAt.toISOString().slice(0, 16).replace("T", " ") + " UTC"],
  ];
  info.forEach(([k, v], i) => {
    const r = 5 + i;
    cover.getCell(`B${r}`).value = k;
    cover.getCell(`B${r}`).font = { name: FONT, size: 10, bold: true };
    cover.getCell(`C${r}`).value = v;
    cover.getCell(`C${r}`).font = { name: FONT, size: 10 };
    cover.getCell(`C${r}`).alignment = { wrapText: true, vertical: "top" };
  });
  let r0 = 5 + info.length + 1;
  cover.getCell(`B${r0}`).value = "Formatting";
  cover.getCell(`B${r0}`).font = { name: FONT, size: 10, bold: true, underline: true };
  const legend: [string, Partial<ExcelJS.Font>, boolean][] = [
    ["Hard-coded input", { color: { argb: BLUE } }, true],
    ["Link to another sheet", { color: { argb: GREEN } }, true],
    ["Calculation / output", { color: { argb: "FF000000" } }, false],
    ["Reference only (not editable)", { color: { argb: GREY }, italic: true }, false],
  ];
  legend.forEach(([label, font, fill], i) => {
    const cell = cover.getCell(`B${r0 + 1 + i}`);
    cell.value = 1.0;
    cell.numFmt = "0.00";
    cell.font = { name: FONT, size: 10, ...font };
    if (fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INPUT_FILL } };
    cell.alignment = { horizontal: "right" };
    cover.getCell(`C${r0 + 1 + i}`).value = label;
    cover.getCell(`C${r0 + 1 + i}`).font = { name: FONT, size: 10 };
  });
  r0 += legend.length + 2;
  cover.getCell(`B${r0}`).value = "Notes";
  cover.getCell(`B${r0}`).font = { name: FONT, size: 10, bold: true, underline: true };
  const notes = [
    "Edit the shaded cells on Assumptions" + (c.adjustments?.length ? " and Adjustments" : "") + ". Keep sheet names, row order and the hidden key column intact.",
    "Output sheets show the model as of the export. Upload this file back to Prospect to recalculate and sync your assumptions.",
    "Contract terms apply to every scenario." + (x.frozen ? " Terms are frozen for this attempt; changes to them are ignored on upload." : ""),
  ];
  if (x.downsideLocked) notes.push("The Downside case is not yet available. It unlocks in Prospect after the downside checkpoint.");
  notes.forEach((n, i) => {
    const cell = cover.getCell(`C${r0 + 1 + i}`);
    cell.value = n;
    cell.font = { name: FONT, size: 10 };
    cell.alignment = { wrapText: true, vertical: "top" };
  });

  cover.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 1 };

  // Sheet order: Cover, Assumptions, Adjustments, Summary, then the cases. The bridge is filled first so
  // Assumptions can link to its total.
  const ws = wb.addWorksheet(ASSUMPTIONS, { views: [{ showGridLines: false, state: "frozen", ySplit: 5, xSplit: 1 }] });
  let bridgeTotal: string | null = null;
  if (c.adjustments?.length && c.adjustmentBase) {
    const ws = wb.addWorksheet(BRIDGE, { views: [{ showGridLines: false, state: "frozen", ySplit: 5 }] });
    ws.columns = [{ width: 44 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 50 }, { width: 6, hidden: true }];
    title(ws, c, `${c.adjustmentBase.label} bridge`, 5);
    headerRow(ws, 5, ["Line item", "Amount", "Decision", "Included", "Rationale / evidence", "key"]);
    ws.getCell("E5").alignment = { horizontal: "left" };
    let r = 6;
    ws.getCell(`A${r}`).value = `Reported ${c.adjustmentBase.label}`;
    ws.getCell(`B${r}`).value = c.adjustmentBase.reported;
    ws.getCell(`B${r}`).numFmt = numFmt("usd_m");
    ws.getCell(`B${r}`).font = { name: FONT, size: 10, color: { argb: BLUE } };
    ws.getCell(`D${r}`).value = { formula: `B${r}`, result: c.adjustmentBase.reported };
    ws.getCell(`D${r}`).numFmt = numFmt("usd_m");
    const first = r + 1;
    for (const a of c.adjustments) {
      r++;
      const d = state.adjustments[a.id] ?? "accept";
      ws.getCell(`A${r}`).value = `  ${a.label}`;
      ws.getCell(`B${r}`).value = a.amount;
      ws.getCell(`B${r}`).numFmt = numFmt("usd_m");
      ws.getCell(`B${r}`).font = { name: FONT, size: 10, color: { argb: BLUE } };
      const dc = ws.getCell(`C${r}`);
      dc.value = d === "accept" ? "Accept" : "Challenge";
      dc.font = { name: FONT, size: 10, color: { argb: BLUE } };
      dc.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INPUT_FILL } };
      dc.alignment = { horizontal: "center" };
      dc.dataValidation = { type: "list", allowBlank: false, formulae: ['"Accept,Challenge"'], showErrorMessage: true, errorTitle: "Accept or Challenge", error: "Choose Accept or Challenge." };
      ws.getCell(`D${r}`).value = { formula: `IF(C${r}="Accept",B${r},0)`, result: d === "accept" ? a.amount : 0 };
      ws.getCell(`D${r}`).numFmt = numFmt("usd_m");
      const nc = ws.getCell(`E${r}`);
      nc.value = state.adjustmentNotes[a.id] ?? a.evidence ?? "";
      nc.font = { name: FONT, size: 10, color: { argb: BLUE } };
      nc.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INPUT_FILL } };
      nc.alignment = { wrapText: true, vertical: "top" };
      ws.getCell(`F${r}`).value = `adj:${a.id}`;
    }
    r++;
    const total = c.adjustmentBase.reported + c.adjustments.reduce((s, a) => s + ((state.adjustments[a.id] ?? "accept") === "accept" ? a.amount : 0), 0);
    ws.getCell(`A${r}`).value = `Adjusted ${c.adjustmentBase.label}`;
    ws.getCell(`A${r}`).font = { name: FONT, size: 10, bold: true };
    ws.getCell(`D${r}`).value = { formula: `D${first - 1}+SUM(D${first}:D${r - 1})`, result: total };
    ws.getCell(`D${r}`).numFmt = numFmt("usd_m");
    ws.getCell(`D${r}`).font = { name: FONT, size: 10, bold: true };
    ws.getCell(`D${r}`).border = { top: { style: "thin" }, bottom: { style: "double" } };
    bridgeTotal = `'${BRIDGE}'!$D$${r}`;
    baseFont(ws);
    ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  }

  // ── Assumptions ──
  const scenCols: Partial<Record<ScenarioId, number>> = {};
  const head = ["Assumption", "Unit"];
  scenarios.forEach((s) => {
    scenCols[s] = head.length + 1;
    head.push(SCENARIO_LABELS[s]);
  });
  const sellerCol = head.length + 1;
  head.push("Seller case");
  const notesCol = head.length + 1;
  head.push("Notes");
  const keyCol = head.length + 1;
  head.push("key");
  ws.columns = head.map((h, i) => (i === 0 ? { width: 42 } : h === "Notes" ? { width: 60 } : h === "key" ? { width: 6, hidden: true } : h === "Unit" ? { width: 11 } : { width: 14 }));
  title(ws, c, "Assumptions", notesCol);
  headerRow(ws, 5, head);
  ws.getRow(5).getCell(notesCol).alignment = { horizontal: "left" };
  let row = 6;
  const terms = c.inputs.filter((i) => i.kind === "term" || i.kind === "deal");
  const ops = c.inputs.filter((i) => i.kind === "operating");
  const units = c.units;
  const writeRow = (spec: InputSpec, isTerm: boolean) => {
    const r = ws.getRow(row);
    r.getCell(1).value = spec.period ? `${spec.label} (${spec.period})` : spec.label;
    r.getCell(2).value = unitLabel(spec.unit, units);
    r.getCell(2).font = { name: FONT, size: 9, color: { argb: GREY } };
    r.getCell(2).alignment = { horizontal: "right" };
    const baseCol = scenCols.base!;
    for (const s of scenarios) {
      const cell = r.getCell(scenCols[s]!);
      const v = results[s].inputs[spec.key];
      if (typeof v !== "number") continue;
      if (isTerm) {
        // Terms are shared: entered once (Base), linked across.
        if (s === "base") inputCell(cell, v, spec);
        else linkCell(cell, `$${colLetter(baseCol)}${row}`, v, spec.unit, "FF000000", false);
        continue;
      }
      const own = state.overrides[s]?.[spec.key];
      const linkedCustom = s === "custom" && state.customLinked && typeof own !== "number";
      const bridgeLinked = bridgeTotal && spec.key === c.adjustmentBase?.input && typeof own !== "number" && !(s === "custom" && state.customLinked) && authoredOwn(c, s, spec.key) === undefined;
      if (linkedCustom) linkCell(cell, `$${colLetter(baseCol)}${row}`, v, spec.unit, "FF000000");
      else if (bridgeLinked) linkCell(cell, bridgeTotal!, v, spec.unit);
      else inputCell(cell, v, spec);
    }
    refCell(r.getCell(sellerCol), typeof results.seller.inputs[spec.key] === "number" ? results.seller.inputs[spec.key] : null, spec.unit);
    r.getCell(notesCol).value = spec.help ?? "";
    r.getCell(notesCol).font = { name: FONT, size: 9, color: { argb: GREY } };
    r.getCell(keyCol).value = `${isTerm ? "t" : "o"}:${spec.key}`;
    row++;
  };
  if (terms.length) {
    section(ws, row++, "Transaction and contract terms (apply to all scenarios)", notesCol);
    terms.forEach((t) => writeRow(t, true));
    row++;
  }
  if (ops.length) {
    section(ws, row++, "Operating assumptions", notesCol);
    ops.forEach((t) => writeRow(t, false));
  }
  row++;
  const flag = ws.getCell(`A${row}`);
  flag.value = "Custom case linked to Base";
  flag.font = { name: FONT, size: 10 };
  const fc = ws.getRow(row).getCell(scenCols.custom ?? scenCols.base!);
  fc.value = state.customLinked ? "Yes" : "No";
  fc.font = { name: FONT, size: 10, color: { argb: BLUE } };
  fc.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INPUT_FILL } };
  fc.alignment = { horizontal: "right" };
  fc.dataValidation = { type: "list", allowBlank: false, formulae: ['"Yes,No"'] };
  ws.getRow(row).getCell(keyCol).value = "s:customLinked";
  ws.getRow(row).getCell(notesCol).value = "Yes: Custom cells that still link to Base follow Base. Type over a Custom cell to set your own value.";
  ws.getRow(row).getCell(notesCol).font = { name: FONT, size: 9, color: { argb: GREY } };
  baseFont(ws);
  ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  // ── Summary ──
  const sum = wb.addWorksheet("Summary", { views: [{ showGridLines: false, state: "frozen", ySplit: 5 }] });
  const sHead = ["Metric", "Timing", ...scenarios.map((s) => SCENARIO_LABELS[s]), "Seller case"];
  sum.columns = sHead.map((_, i) => ({ width: i === 0 ? 40 : i === 1 ? 16 : 13 }));
  title(sum, c, "Summary of outputs", sHead.length);
  headerRow(sum, 5, sHead, 3);
  let sr = 6;
  const all = [...scenarios, "seller" as ScenarioId];
  for (const m of results.base.result.metrics) {
    if (m.unit === "text") continue;
    sum.getCell(`A${sr}`).value = m.label;
    sum.getCell(`B${sr}`).value = m.timing;
    sum.getCell(`B${sr}`).font = { name: FONT, size: 9, color: { argb: GREY } };
    all.forEach((s, i) => {
      const mm = results[s].result.metrics.find((x) => x.id === m.id);
      const cell = sum.getRow(sr).getCell(3 + i);
      if (s === "seller") refCell(cell, mm?.value ?? null, m.unit);
      else outCell(cell, mm?.value ?? null, m.unit);
    });
    sr++;
  }
  if (c.tests.length) {
    sr++;
    section(sum, sr++, "Mandate tests", sHead.length);
    for (const t of c.tests) {
      sum.getCell(`A${sr}`).value = t.label;
      sum.getCell(`B${sr}`).value = `${t.op === "<=" ? "≤" : "≥"} ${fmtLimit(t.limit, results.base.result.metrics.find((m) => m.id === t.metric)?.unit ?? "x")}`;
      sum.getCell(`B${sr}`).font = { name: FONT, size: 9, color: { argb: GREY } };
      all.forEach((s, i) => {
        const res = runTests(c, results[s].result, [t.id])[0];
        const cell = sum.getRow(sr).getCell(3 + i);
        cell.value = res.pass === null ? "n/a" : res.pass ? "Pass" : "Fail";
        cell.alignment = { horizontal: "right" };
        cell.font = { name: FONT, size: 10, bold: res.pass === false, color: { argb: s === "seller" ? GREY : res.pass === false ? "FFC00000" : "FF000000" } };
      });
      sr++;
    }
  }
  sr++;
  sum.getCell(`A${sr}`).value = "Outputs calculated from the assumptions at export. Upload the file to Prospect to recalculate.";
  sum.getCell(`A${sr}`).font = { name: FONT, size: 9, italic: true, color: { argb: GREY } };
  baseFont(sum);
  sum.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  // ── One output sheet per scenario ──
  for (const s of all) {
    const { result } = results[s];
    const name = s === "seller" ? "Seller Case" : `${SCENARIO_LABELS[s]} Case`;
    const sh = wb.addWorksheet(name, { views: [{ showGridLines: false, state: "frozen", ySplit: 5, xSplit: 1 }] });
    const periods = result.schedule.periods;
    sh.columns = [{ width: 40 }, ...periods.map(() => ({ width: 12 }))];
    title(sh, c, s === "seller" ? "Seller case (as presented)" : `${SCENARIO_LABELS[s]} case`, Math.max(2, periods.length + 1));
    headerRow(sh, 5, ["", ...periods]);
    let r = 6;
    for (const sr2 of result.schedule.rows) {
      const cell = sh.getCell(`A${r}`);
      cell.value = `${"  ".repeat(sr2.indent ?? 0)}${sr2.label}`;
      cell.font = { name: FONT, size: 10, bold: Boolean(sr2.emphasis) };
      sr2.values.forEach((v, i) => {
        const oc = sh.getRow(r).getCell(i + 2);
        outCell(oc, v, sr2.unit, Boolean(sr2.emphasis));
        if (sr2.emphasis) oc.border = { top: { style: "thin" } };
      });
      r++;
    }
    for (const t of result.tables ?? []) {
      r++;
      section(sh, r++, t.title, Math.max(2, t.columns.length));
      headerRow(sh, r++, t.columns);
      for (const tr of t.rows) {
        tr.forEach((v, i) => outCell(sh.getRow(r).getCell(i + 1), v, t.units?.[i] ?? "usd_m"));
        r++;
      }
    }
    r++;
    sh.getCell(`A${r}`).value = s === "seller" ? "Seller's numbers as presented, for reference." : "Calculated from the assumptions at export. Upload the file to Prospect to recalculate.";
    sh.getCell(`A${r}`).font = { name: FONT, size: 9, italic: true, color: { argb: GREY } };
    baseFont(sh);
    sh.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  }

  // ── Template metadata ──
  const meta = wb.addWorksheet(META, { state: "veryHidden" });
  const rows: [string, string | number][] = [
    ["template", TEMPLATE_ID],
    ["version", TEMPLATE_VERSION],
    ["caseId", c.id],
    ["attemptId", x.attemptId],
    ["rev", x.rev],
    ["exportedAt", x.exportedAt.toISOString()],
    ...scenarios.map((s) => [`col:${s}`, scenCols[s]!] as [string, number]),
  ];
  rows.forEach(([k, v], i) => {
    meta.getCell(`A${i + 1}`).value = k;
    meta.getCell(`B${i + 1}`).value = v;
  });

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf as ArrayBuffer);
}

function fmtLimit(v: number, u: Unit) {
  if (u === "pct" || u === "bps" || u === "cents") return `${(v * 100).toFixed(1)}%`;
  if (u === "x") return `${v.toFixed(2)}x`;
  return String(v);
}

/** The value a scenario authors for a key on its own (not inherited from Base), if any. */
function authoredOwn(c: LabCase, s: ScenarioId, key: string): number | undefined {
  const p = s === "downside" ? c.scenarios.downside : s === "upside" ? c.scenarios.upside : undefined;
  const v = p?.[key];
  return typeof v === "number" ? v : undefined;
}

/* ─────────────────────────── Reading an edited copy ─────────────────────────── */

export type WorkbookPatch = Pick<AttemptState, "terms" | "overrides" | "customLinked" | "adjustments" | "adjustmentNotes">;
export type ParseResult = { ok: true; patch: WorkbookPatch; changes: string[]; warnings: string[]; sourceAttempt: string | null } | { ok: false; error: string };

type CellRead = { kind: "number"; v: number } | { kind: "formula" } | { kind: "text"; v: string } | { kind: "empty" };

function readCell(cell: ExcelJS.Cell): CellRead {
  const v = cell.value as unknown;
  if (v === null || v === undefined || v === "") return { kind: "empty" };
  if (typeof v === "number") return Number.isFinite(v) ? { kind: "number", v } : { kind: "empty" };
  if (typeof v === "string") {
    const t = v.trim();
    const pct = t.endsWith("%");
    const n = Number(t.replace(/[,$x%\s]/g, ""));
    if (t && Number.isFinite(n)) return { kind: "number", v: pct ? n / 100 : n };
    return { kind: "text", v: t };
  }
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    // Formula cells: never evaluated. A formula means "linked", not a typed value.
    if ("formula" in o || "sharedFormula" in o) return { kind: "formula" };
    if ("richText" in o && Array.isArray(o.richText)) return readCell({ value: (o.richText as { text: string }[]).map((x) => x.text).join("") } as ExcelJS.Cell);
  }
  return { kind: "empty" };
}

function textOf(cell: ExcelJS.Cell): string {
  const r = readCell(cell);
  return r.kind === "text" ? r.v : r.kind === "number" ? String(r.v) : "";
}

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

export async function parseWorkbook(c: LabCase, state: AttemptState, data: ArrayBuffer, opts: { downsideLocked: boolean; frozen: boolean }): Promise<ParseResult> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(data);
  } catch {
    return { ok: false, error: "That file isn't a readable .xlsx workbook." };
  }
  const meta = wb.getWorksheet(META);
  if (!meta) return { ok: false, error: "This workbook wasn't exported from this Lab case. Export a fresh copy and edit that." };
  const m = new Map<string, string>();
  meta.eachRow((r) => m.set(textOf(r.getCell(1)), textOf(r.getCell(2))));
  if (m.get("template") !== TEMPLATE_ID) return { ok: false, error: "This workbook wasn't exported from the Lab." };
  if (Number(m.get("version")) !== TEMPLATE_VERSION) return { ok: false, error: "This workbook uses an older template. Export a fresh copy." };
  if (m.get("caseId") !== c.id) return { ok: false, error: "This workbook is for a different case." };
  const ws = wb.getWorksheet(ASSUMPTIONS);
  if (!ws) return { ok: false, error: `The ${ASSUMPTIONS} sheet is missing.` };

  const cols: Partial<Record<ScenarioId, number>> = {};
  for (const s of EDITABLE) {
    const n = Number(m.get(`col:${s}`));
    if (Number.isInteger(n) && n > 0) cols[s] = n;
  }
  if (!cols.base) return { ok: false, error: "The template's column map is missing. Export a fresh copy." };
  // The hidden key column: the first column whose header reads "key".
  let keyCol = 0;
  ws.getRow(5).eachCell((cell, n) => {
    if (textOf(cell) === "key") keyCol = n;
  });
  if (!keyCol) return { ok: false, error: "The hidden key column on Assumptions was removed. Export a fresh copy." };

  const specs = new Map(c.inputs.map((i) => [i.key, i]));
  const warnings: string[] = [];
  const terms: Inputs = { ...state.terms };
  const typed: Partial<Record<ScenarioId, Inputs>> = {};
  const linked: Partial<Record<ScenarioId, Set<string>>> = {};
  let customLinked = state.customLinked;

  const inRange = (spec: InputSpec, v: number, where: string) => {
    if (v < spec.min - 1e-9 || v > spec.max + 1e-9) {
      warnings.push(`${where}: ${spec.label} is outside ${spec.min}–${spec.max}; kept the previous value.`);
      return false;
    }
    return true;
  };

  ws.eachRow((r) => {
    const key = textOf(r.getCell(keyCol));
    if (key === "s:customLinked") {
      const v = textOf(r.getCell(cols.custom ?? cols.base!)).toLowerCase();
      if (v === "yes" || v === "no") customLinked = v === "yes";
      return;
    }
    const [kind, k] = [key.slice(0, 2), key.slice(2)];
    const spec = specs.get(k);
    if (!spec || (kind !== "t:" && kind !== "o:")) return;
    if (kind === "t:") {
      const cr = readCell(r.getCell(cols.base!));
      if (cr.kind !== "number") {
        if (cr.kind === "text") warnings.push(`${spec.label}: "${cr.v}" isn't a number; kept the previous value.`);
        return;
      }
      if (!inRange(spec, cr.v, "Terms")) return;
      terms[k] = cr.v;
      return;
    }
    for (const s of EDITABLE) {
      const col = cols[s];
      if (!col || (s === "downside" && opts.downsideLocked)) continue;
      const cr = readCell(r.getCell(col));
      if (cr.kind === "formula" || cr.kind === "empty") {
        (linked[s] ??= new Set()).add(k);
        continue;
      }
      if (cr.kind === "text") {
        warnings.push(`${SCENARIO_LABELS[s]}: ${spec.label} "${cr.v}" isn't a number; kept the previous value.`);
        const prev = state.overrides[s]?.[k];
        if (typeof prev === "number") (typed[s] ??= {})[k] = prev;
        continue;
      }
      if (!inRange(spec, cr.v, SCENARIO_LABELS[s])) {
        const prev = state.overrides[s]?.[k];
        if (typeof prev === "number") (typed[s] ??= {})[k] = prev;
        continue;
      }
      (typed[s] ??= {})[k] = cr.v;
    }
  });

  // Adjustments.
  const adjustments = { ...state.adjustments };
  const adjustmentNotes = { ...state.adjustmentNotes };
  const bridge = wb.getWorksheet(BRIDGE);
  if (bridge && c.adjustments?.length) {
    let bKey = 0;
    bridge.getRow(5).eachCell((cell, n) => {
      if (textOf(cell) === "key") bKey = n;
    });
    if (bKey)
      bridge.eachRow((r) => {
        const key = textOf(r.getCell(bKey));
        if (!key.startsWith("adj:")) return;
        const id = key.slice(4);
        const a = c.adjustments!.find((x) => x.id === id);
        if (!a) return;
        const d = textOf(r.getCell(3)).toLowerCase();
        if (d === "accept" || d === "challenge") adjustments[id] = d;
        else if (d) warnings.push(`Adjustments: "${a.label}" decision must be Accept or Challenge.`);
        const note = textOf(r.getCell(5)).slice(0, 300);
        if (note && note !== a.evidence) adjustmentNotes[id] = note;
        else delete adjustmentNotes[id];
      });
  }

  // Overrides: a typed value that differs from what the scenario would show without it.
  const draft = { ...state, terms, adjustments, customLinked, overrides: {} as AttemptState["overrides"] };
  const overrides: AttemptState["overrides"] = { ...state.overrides };
  const order: ScenarioId[] = ["base", "downside", "upside", "custom"];
  for (const s of order) {
    if (!cols[s] || (s === "downside" && opts.downsideLocked)) continue;
    const own: Inputs = {};
    for (const [k, v] of Object.entries(typed[s] ?? {})) {
      const without = s === "custom" && customLinked ? { ...authored(c, "custom", adjustments), ...(overrides.base ?? {}) }[k] : authored(c, s, adjustments)[k];
      if (typeof without !== "number" || !close(v, without)) own[k] = v;
    }
    overrides[s] = own;
    draft.overrides = overrides;
  }
  // Frozen terms can't change.
  if (opts.frozen) {
    const changed = Object.keys(terms).filter((k) => typeof state.terms[k] === "number" && !close(terms[k], state.terms[k]));
    if (changed.length) warnings.push("Terms are frozen for this attempt, so term changes in the file were ignored.");
    for (const k of changed) terms[k] = state.terms[k];
  }

  const patch: WorkbookPatch = { terms, overrides, customLinked, adjustments, adjustmentNotes };
  return { ok: true, patch, changes: describeChanges(c, state, patch, opts.downsideLocked), warnings, sourceAttempt: m.get("attemptId") || null };
}

/** Human-readable list of effective-value changes the patch would make. */
export function describeChanges(c: LabCase, state: AttemptState, patch: WorkbookPatch, downsideLocked: boolean): string[] {
  const out: string[] = [];
  const next = { ...state, ...patch };
  const scen = EDITABLE.filter((s) => !(s === "downside" && downsideLocked));
  const fmtV = (v: number, u: Unit) => (u === "pct" || u === "bps" || u === "cents" ? `${(v * 100).toFixed(2)}%` : u === "x" ? `${v.toFixed(2)}x` : `${Math.round(v * 100) / 100}`);
  for (const a of c.adjustments ?? []) {
    const was = state.adjustments[a.id] ?? "accept";
    const now = next.adjustments[a.id] ?? "accept";
    if (was !== now) out.push(`Adjustment · ${a.label}: ${was} → ${now}`);
  }
  if (state.customLinked !== next.customLinked) out.push(`Custom case ${next.customLinked ? "linked to" : "unlinked from"} Base`);
  for (const spec of c.inputs) {
    const isTerm = spec.kind !== "operating";
    for (const s of isTerm ? (["base"] as ScenarioId[]) : scen) {
      const a = effectiveInputs(c, state, s)[spec.key];
      const b = effectiveInputs(c, next, s)[spec.key];
      if (typeof a === "number" && typeof b === "number" && !close(a, b)) out.push(`${isTerm ? "Terms" : SCENARIO_LABELS[s]} · ${spec.label}: ${fmtV(a, spec.unit)} → ${fmtV(b, spec.unit)}`);
    }
  }
  return out;
}
