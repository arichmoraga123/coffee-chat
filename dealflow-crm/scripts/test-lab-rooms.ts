/**
 * Underwriting Lab — deal-room logic tests (team merge, room codes, counterparty scoring).
 * Expected values are worked out by hand in the comments, not produced by the code under test.
 * Run: npx tsx scripts/test-lab-rooms.ts
 */
import { mergeState } from "../src/lib/lab/merge";
import { canJoin, normalizeCode, roomCode, scoreCounterparty, dealGroupFor } from "../src/lib/lab/rooms";
import { getCase } from "../src/lib/lab/cases";
import { KEYS } from "../src/lib/lab/keys";

let failed = 0;
let passed = 0;
function ok(label: string, cond: boolean, detail?: unknown) {
  if (cond) passed++;
  else {
    failed++;
    console.error(`FAIL ${label}`, detail ?? "");
  }
}
const J = (x: unknown) => JSON.stringify(x);

/* ───── Three-way merge ───── */
{
  const base = { inputs: { price: 250, rollover: 0 }, notes: { thesis: "" }, pins: ["a"] };
  // Different keys changed on each side: both survive.
  const m1 = mergeState(base, { ...base, inputs: { price: 240, rollover: 0 } }, { ...base, inputs: { price: 250, rollover: 10 } });
  ok("merge keeps both edits", J(m1.inputs) === J({ price: 240, rollover: 10 }), m1.inputs);
  // Same key changed on both: mine wins.
  const m2 = mergeState(base, { ...base, inputs: { price: 240, rollover: 0 } }, { ...base, inputs: { price: 230, rollover: 0 } });
  ok("merge conflict: mine wins", m2.inputs.price === 240, m2.inputs);
  // I changed nothing: take theirs whole.
  const theirs = { ...base, notes: { thesis: "Buy it" } };
  ok("merge unchanged mine takes theirs", J(mergeState(base, base, theirs)) === J(theirs));
  // Pins are a union.
  const m3 = mergeState(base, { ...base, pins: ["a", "b"] }, { ...base, pins: ["a", "c"] });
  ok("merge pins union", J([...m3.pins].sort()) === J(["a", "b", "c"]), m3.pins);
}

/* ───── Codes and joining ───── */
{
  const c = roomCode();
  ok("room code is 6 unambiguous chars", /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/.test(c), c);
  ok("normalize code", normalizeCode(" ab-c 2d3 ") === "ABC2D3", normalizeCode(" ab-c 2d3 "));
  ok("summit group has three seats", dealGroupFor("summit-sponsor")?.cases.length === 3);
  const m = (role: string) => ({ role, caseId: "summit-sponsor" });
  ok("negotiate room caps at 2", canJoin("negotiate", [m("seat"), m("counterparty")], { role: "seat", caseId: "summit-sponsor" }) !== null);
  ok("negotiate seat taken", canJoin("negotiate", [m("seat")], { role: "seat", caseId: "summit-sponsor" }) !== null);
  ok("negotiate counterparty free", canJoin("negotiate", [m("seat")], { role: "counterparty", caseId: "summit-sponsor" }) === null);
  ok("team room takes a 4th", canJoin("team", [m("seat"), m("seat"), m("seat")], { role: "seat", caseId: "summit-sponsor" }) === null);
}

/* ───── Counterparty scoring (Summit sponsor: seller's banker, base price 250, rollover 0) ───── */
{
  const c = getCase("summit-sponsor")!;
  const key = KEYS["summit-sponsor"];
  // First ask 210/0, final 238 with $10 rollover, deal done.
  // Limits: 238 < 240 with rollover 10 → accept → 40. Closed → 30.
  // Kept: price 1 − |238−250|/|210−250| = 0.7; rollover gap 0 but moved to 10 → 0. Mean 0.35 → 10.5. Total 80.5.
  const s1 = scoreCounterparty(c, key, [{ terms: { price: 210, rollover: 0 }, at: "1" }], { terms: { price: 238, rollover: 10 }, decision: "approve" })!;
  ok("cp score 80.5", s1.total === 80.5, s1);
  // Final 220/0 and the buyer passes. Limits: 220 < 225 → 0. Closed 0.
  // Kept: price 1 − 30/40 = 0.25; rollover 1 → mean 0.625 → 18.75 → 18.8.
  const s2 = scoreCounterparty(c, key, [{ terms: { price: 210, rollover: 0 }, at: "1" }], { terms: { price: 220, rollover: 0 }, decision: "pass" })!;
  ok("cp score 18.8", s2.total === 18.8, s2);
  ok("cp unscored before freeze", scoreCounterparty(c, key, [], null) === null);
}

console.log(`\nLab rooms: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
