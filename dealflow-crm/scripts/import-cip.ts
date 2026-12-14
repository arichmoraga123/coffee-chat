/**
 * Imports the seller decks (CIM/CIP) for the Underwriting Lab.
 *
 *   npx tsx scripts/import-cip.ts <deck dir with manifest.json and <case id>.pdf> <evidence-bbox.json>
 *
 * Writes content/cip/<id>.pdf and content/cip/<id>.json (the page layout students see) and
 * src/lib/lab/keys/cip.json (server-only: flaw evidence boxes, red herrings, data-room document contents).
 * evidence-bbox.json maps case id -> [{ anchor, page, bbox }] measured from the PDFs (pdfplumber page.search).
 */
import fs from "fs";
import path from "path";
import { CASES } from "../src/lib/lab/cases";

const [dir, evPath] = process.argv.slice(2);
if (!dir || !evPath) throw new Error("usage: import-cip.ts <deck dir> <evidence-bbox.json>");
const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
const ev = JSON.parse(fs.readFileSync(evPath, "utf8"));
const outDir = path.join(__dirname, "..", "content", "cip");
fs.mkdirSync(outDir, { recursive: true });
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const keys: Record<string, unknown> = {};
const DROP = new Set(["unlocked_by", "match", "table"]);

for (const mc of manifest.cases) {
  const c = CASES.find((x) => x.id === mc.id);
  if (!c) throw new Error(`no Lab case for ${mc.id}`);
  const reqFor = (q: string) => {
    const r = c.diligence.find((d) => norm(d.question) === norm(q));
    if (!r) throw new Error(`${mc.id}: no diligence request matches "${q}"`);
    return r.id;
  };
  const pages = mc.pages.map((p: { page: number; kind: string; title: string; summary?: string; elements: Record<string, unknown>[] }) => ({
    page: p.page,
    kind: p.kind,
    title: p.title,
    summary: p.summary ?? "",
    elements: p.elements
      .filter((e) => Array.isArray(e.bbox))
      .map((e) => {
        const o: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(e)) if (!DROP.has(k)) o[k] = v;
        if (e.type === "data_room_doc" && typeof e.unlocked_by === "string") o.requestId = reqFor(e.unlocked_by);
        return o;
      }),
  }));
  const layout = {
    caseId: mc.id,
    company: mc.company,
    deckType: mc.deck_type,
    codename: mc.codename,
    author: mc.author,
    authorRole: mc.author_role,
    orientation: mc.orientation,
    pageSize: mc.page_size_pt,
    pageCount: mc.page_count,
    pages,
  };
  fs.copyFileSync(path.join(dir, mc.file), path.join(outDir, `${mc.id}.pdf`));
  fs.writeFileSync(path.join(outDir, `${mc.id}.json`), JSON.stringify(layout));
  const evidence = (ev[mc.id] ?? []).filter((x: { bbox: unknown }) => x.bbox);
  if (!evidence.length) throw new Error(`${mc.id}: no evidence boxes`);
  keys[mc.id] = {
    summary: mc.flaw.summary,
    evidence,
    redHerrings: mc.red_herrings.map((r: { item: string; why_it_holds_up: string }) => ({ item: r.item, why: r.why_it_holds_up })),
    docs: Object.fromEntries(mc.data_room.map((d: { ref: string; title: string; unlocks: string; content: string }) => [reqFor(d.unlocks), { ref: d.ref, title: d.title, content: d.content }])),
  };
}
fs.writeFileSync(path.join(__dirname, "..", "src", "lib", "lab", "keys", "cip.json"), JSON.stringify(keys, null, 1));
console.log(`imported ${manifest.cases.length} decks`);
