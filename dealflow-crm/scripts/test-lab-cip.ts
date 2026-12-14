/**
 * Underwriting Lab — seller deck (CIM/CIP) tests: flag scoring, team merge of flags, and deck file integrity.
 * Expected values are worked out by hand in the comments, not produced by the code under test.
 * Run: npx tsx scripts/test-lab-cip.ts
 */
import fs from "fs";
import path from "path";
import { scoreFlags, validFlag, MAX_FLAGS, type CipKey, type CipLayout, type DeckFlag } from "../src/lib/lab/cip";
import { CIP_KEYS } from "../src/lib/lab/keys/cip";
import { mergeState } from "../src/lib/lab/merge";
import { CASES } from "../src/lib/lab/cases";

let failed = 0;
let passed = 0;
function ok(label: string, cond: boolean, detail?: unknown) {
  if (cond) passed++;
  else {
    failed++;
    console.error(`FAIL ${label}`, detail ?? "");
  }
}

/* ───── Scoring on a hand-built key ───── */
{
  // Two distinct anchors; anchor A appears on pages 3 and 9 (counts once).
  const key: CipKey = {
    summary: "s",
    evidence: [
      { anchor: "A", page: 3, bbox: [0.1, 0.1, 0.3, 0.15] },
      { anchor: "A", page: 9, bbox: [0.1, 0.5, 0.9, 0.55] },
      { anchor: "B", page: 12, bbox: [0.5, 0.8, 0.9, 0.85] },
    ],
    redHerrings: [],
    docs: {},
  };
  const f = (id: string, page: number, bbox: [number, number, number, number]): DeckFlag => ({ id, page, bbox });
  // No flags: 0 of 2.
  let r = scoreFlags(key, []);
  ok("no flags finds nothing", r.found === 0 && r.of === 2 && r.flags === 0, r);
  // A flag on page 9 overlapping A's second location finds A; a flag on the right box but wrong page does not find B.
  r = scoreFlags(key, [f("1", 9, [0.2, 0.52, 0.3, 0.6]), f("2", 11, [0.5, 0.8, 0.9, 0.85])]);
  ok("overlap on the right page counts", r.found === 1, r);
  ok("wrong page is 'other'", r.other === 1, r);
  // Both locations of A flagged plus B: 2 of 2, no double count.
  r = scoreFlags(key, [f("1", 3, [0.15, 0.12, 0.2, 0.13]), f("2", 9, [0.1, 0.5, 0.2, 0.55]), f("3", 12, [0.6, 0.81, 0.7, 0.84])]);
  ok("all found, anchors counted once", r.found === 2 && r.of === 2 && r.other === 0, r);
  // A box disjoint by more than the 0.004 pad misses: A on page 3 ends at x=0.3, flag starts at 0.31.
  r = scoreFlags(key, [f("1", 3, [0.31, 0.1, 0.4, 0.15])]);
  ok("disjoint box misses", r.found === 0, r);
  // Oversized flag (0.5 × 0.5 = 0.25 of the page > 0.08) is ignored, so blanketing a page finds nothing.
  ok("oversized flag invalid", !validFlag(f("x", 3, [0, 0, 0.5, 0.5])));
  r = scoreFlags(key, [f("x", 3, [0, 0, 0.5, 0.5])]);
  ok("oversized flag ignored", r.found === 0 && r.flags === 0, r);
  // Malformed flags are ignored (inverted box, out-of-range, non-integer page).
  ok("inverted box invalid", !validFlag(f("x", 3, [0.3, 0.1, 0.1, 0.2])));
  ok("out of range invalid", !validFlag(f("x", 3, [0.1, 0.1, 1.2, 0.2])));
  ok("fractional page invalid", !validFlag({ id: "x", page: 2.5, bbox: [0.1, 0.1, 0.2, 0.2] }));
  // Only the first MAX_FLAGS valid flags count: 15 misses then the hit → hit ignored.
  const spam = Array.from({ length: MAX_FLAGS }, (_, i) => f(`s${i}`, 1, [0.1, 0.1, 0.2, 0.2]));
  r = scoreFlags(key, [...spam, f("hit", 12, [0.6, 0.81, 0.7, 0.84])]);
  ok("flag cap applies", r.found === 0 && r.flags === MAX_FLAGS, r);
}

/* ───── Team merge: flags are a set keyed by id ───── */
{
  const a: DeckFlag = { id: "a", page: 1, bbox: [0.1, 0.1, 0.2, 0.2] };
  const b: DeckFlag = { id: "b", page: 2, bbox: [0.1, 0.1, 0.2, 0.2] };
  const c: DeckFlag = { id: "c", page: 3, bbox: [0.1, 0.1, 0.2, 0.2] };
  // Base has a. I add b; teammate adds c → a, b, c (theirs first, then mine).
  let m = mergeState({ deckFlags: [a] }, { deckFlags: [a, b] }, { deckFlags: [a, c] });
  ok("both additions kept", m.deckFlags.map((x) => x.id).join() === "a,c,b", m.deckFlags);
  // Teammate removed a while I added b → b only.
  m = mergeState({ deckFlags: [a] }, { deckFlags: [a, b] }, { deckFlags: [] });
  ok("removal respected", m.deckFlags.map((x) => x.id).join() === "b", m.deckFlags);
  // Both edited a's note (different object, same id) and I added b: one a survives (theirs), plus b.
  m = mergeState({ deckFlags: [a] }, { deckFlags: [{ ...a, note: "mine" }, b] }, { deckFlags: [{ ...a, note: "theirs" }] });
  ok("same id not duplicated", m.deckFlags.filter((x) => x.id === "a").length === 1 && m.deckFlags.some((x) => x.id === "b"), m.deckFlags);
}

/* ───── Every case has a deck, a layout and a key that line up ───── */
{
  const dir = path.join(__dirname, "..", "content", "cip");
  for (const c of CASES) {
    const key = CIP_KEYS[c.id];
    ok(`${c.id}: key`, Boolean(key));
    ok(`${c.id}: pdf`, fs.existsSync(path.join(dir, `${c.id}.pdf`)));
    const lp = path.join(dir, `${c.id}.json`);
    if (!fs.existsSync(lp)) {
      ok(`${c.id}: layout`, false);
      continue;
    }
    const layout = JSON.parse(fs.readFileSync(lp, "utf8")) as CipLayout;
    ok(`${c.id}: page count`, layout.pages.length === layout.pageCount, layout.pageCount);
    const reqs = new Set(c.diligence.map((d) => d.id));
    for (const p of layout.pages)
      for (const e of p.elements) {
        if (e.requestId) ok(`${c.id}: data room row maps to a request`, reqs.has(e.requestId), e.requestId);
        if (e.go_to_page) ok(`${c.id}: contents link in range`, e.go_to_page >= 1 && e.go_to_page <= layout.pageCount, e.go_to_page);
      }
    if (!key) continue;
    for (const id of Object.keys(key.docs)) ok(`${c.id}: doc ${id} maps to a request`, reqs.has(id));
    for (const e of key.evidence) ok(`${c.id}: evidence page in range`, e.page >= 1 && e.page <= layout.pageCount, e);
    // Flagging each evidence box exactly finds everything (the evidence is reachable).
    const all = key.evidence.map((e, i) => ({ id: `e${i}`, page: e.page, bbox: e.bbox }));
    const r = scoreFlags(key, all);
    ok(`${c.id}: every evidence location is flaggable`, r.found === r.of && r.of > 0, r);
    // Layout must not carry grading-only fields.
    const raw = fs.readFileSync(lp, "utf8");
    ok(`${c.id}: layout has no answer fields`, !/unlocked_by|red_herrings|after_the_deck|resolution|"evidence"/.test(raw));
  }
}

console.log(`cip: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
