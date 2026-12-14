/**
 * Multiplayer deal rooms. Pure rules shared by the server and the UI.
 * - team: 2–4 students share one attempt (one seat), see each other's work live and submit together.
 * - duel: 2–4 students play the same case separately; results compare side by side.
 * - syndicate: students take different seats on the same company (linked cases) and share a deal board.
 * - negotiate: one student plays the seat, another plays the counterparty with private limits.
 */
import type { CaseKey, Inputs, LabCase } from "./types";

export type RoomKind = "team" | "duel" | "syndicate" | "negotiate";
export type RoomRole = "member" | "seat" | "counterparty";
export type RoomMode = "guided" | "independent";

export const ROOM_KINDS: { id: RoomKind; label: string; blurb: string; max: number }[] = [
  { id: "team", label: "Deal team", blurb: "Work one deal together. Everyone sees edits live and submits as a team.", max: 4 },
  { id: "duel", label: "Head-to-head", blurb: "Same deal, separate models. Compare decisions and scores at the end.", max: 4 },
  { id: "syndicate", label: "Syndicate", blurb: "Take different seats on the same company (lender, sponsor, LP) and share a deal board.", max: 4 },
  { id: "negotiate", label: "Negotiation", blurb: "One student underwrites; the other plays the counterparty with private limits.", max: 2 },
];

export const roomKind = (k: string) => ROOM_KINDS.find((x) => x.id === k);

/** Cases that share one company and one set of facts, so students can take different seats. */
export const DEAL_GROUPS: { id: string; label: string; cases: string[] }[] = [
  { id: "summit", label: "Summit Elevator Services", cases: ["summit-lender", "summit-sponsor", "summit-continuation"] },
  { id: "pier8", label: "Pier 8 Logistics Park", cases: ["pier8-logistics", "pier8-bridge"] },
  { id: "cedar", label: "Cedar Capital Partners", cases: ["cedar-fund-iv", "cedar-fund-v"] },
  { id: "patchbay", label: "Patchbay", cases: ["patchbay-seed", "patchbay-debt"] },
];

export const dealGroupFor = (caseId: string) => DEAL_GROUPS.find((g) => g.cases.includes(caseId)) ?? null;

/** Room codes avoid look-alike characters (0/O, 1/I/L). */
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function roomCode(rand: () => number = Math.random): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)];
  return s;
}
export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

export function canJoin(kind: RoomKind, members: { role: string; caseId: string }[], want: { role: RoomRole; caseId: string }): string | null {
  const k = roomKind(kind);
  if (!k) return "Unknown room.";
  if (members.length >= k.max) return "This room is full.";
  if (kind === "negotiate" && members.some((m) => m.role === want.role)) return want.role === "seat" ? "Someone already has the underwriting seat." : "Someone is already playing the counterparty.";
  if (kind === "syndicate" && members.some((m) => m.caseId === want.caseId)) return "That seat is taken. Pick another.";
  return null;
}

/** Seat actions that mean "no deal". */
export const PASS_DECISIONS = ["pass", "none", "decline"];

export type Offer = { terms: Inputs; at: string };
export type CounterpartyScore = {
  total: number;
  items: { id: string; label: string; earned: number; possible: number; note: string }[];
};

/**
 * Scores the human counterparty once the seat freezes. Their job is the seller's: close a deal, give up as little as
 * possible from the original proposal, and never agree to terms outside their private limits (the case's own
 * negotiation rules decide what's outside them).
 */
export function scoreCounterparty(c: LabCase, key: CaseKey, offers: Offer[], frozen: { terms: Inputs; decision: string } | null): CounterpartyScore | null {
  if (!frozen) return null;
  const items: CounterpartyScore["items"] = [];
  const limit = key.negotiate(frozen.terms, [], c.scenarios.base);
  const held = limit.outcome === "accept";
  items.push({ id: "limits", label: "Stayed within your limits", earned: held ? 40 : 0, possible: 40, note: held ? "The final terms are within what your side can accept." : `The final terms break a limit: ${limit.why}` });
  const closed = !PASS_DECISIONS.includes(frozen.decision);
  items.push({ id: "closed", label: "Closed the deal", earned: closed ? 30 : 0, possible: 30, note: closed ? "The other side committed." : "The other side walked away." });
  const first = offers[0]?.terms ?? frozen.terms;
  const shares = c.counterparty.terms.map((k) => {
    const p = c.scenarios.base[k];
    const ask = first[k] ?? p;
    const fin = frozen.terms[k] ?? p;
    const gap = Math.abs(ask - p);
    if (gap < 1e-12) return Math.abs(fin - p) < 1e-12 ? 1 : 0;
    return Math.max(0, Math.min(1, 1 - Math.abs(fin - p) / gap));
  });
  const kept = shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : 1;
  items.push({ id: "kept", label: "Held your ground", earned: Math.round(30 * kept * 10) / 10, possible: 30, note: `You kept ${Math.round(kept * 100)}% of the distance between your opening proposal and the other side's first ask.` });
  return { total: Math.round(items.reduce((a, b) => a + b.earned, 0) * 10) / 10, items };
}
