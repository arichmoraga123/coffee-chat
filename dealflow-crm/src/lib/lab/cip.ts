/**
 * Seller decks (CIM/CIP): shared types and pure scoring. The answer data (where the deck tells on itself, red
 * herrings, data-room contents) lives in keys/cip.json and is only read on the server; see keys/cip.ts.
 */

export type Box = [number, number, number, number];

export type CipElement = {
  type: string;
  anchor: string;
  bbox: Box;
  label?: string;
  values?: Record<string, string>;
  go_to_page?: number;
  ref?: string;
  requestId?: string;
  [k: string]: unknown;
};

export type CipPage = { page: number; kind: string; title: string; summary: string; elements: CipElement[] };

export type CipLayout = {
  caseId: string;
  company: string;
  deckType: string;
  codename: string;
  author: string;
  authorRole: string;
  orientation: string;
  pageSize: [number, number];
  pageCount: number;
  pages: CipPage[];
};

/** A passage the student flagged: a page and a box in page fractions (origin top-left). */
export type DeckFlag = { id: string; page: number; bbox: Box; anchor?: string; note?: string };

export type CipKey = {
  summary: string;
  evidence: { anchor: string; page: number; bbox: Box }[];
  redHerrings: { item: string; why: string }[];
  docs: Record<string, { ref: string; title: string; content: string }>;
};

export const MAX_FLAGS = 15;
/** A drawn flag larger than this share of the page is rejected: flag a passage, not a page. */
export const MAX_FLAG_AREA = 0.08;

export const area = (b: Box) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);

export function overlaps(a: Box, b: Box, pad = 0.004): boolean {
  return a[0] < b[2] + pad && b[0] < a[2] + pad && a[1] < b[3] + pad && b[1] < a[3] + pad;
}

export function validFlag(f: unknown): f is DeckFlag {
  if (!f || typeof f !== "object") return false;
  const x = f as DeckFlag;
  return (
    typeof x.id === "string" &&
    Number.isInteger(x.page) &&
    x.page > 0 &&
    Array.isArray(x.bbox) &&
    x.bbox.length === 4 &&
    x.bbox.every((v) => typeof v === "number" && v >= 0 && v <= 1) &&
    x.bbox[2] > x.bbox[0] &&
    x.bbox[3] > x.bbox[1] &&
    area(x.bbox) <= MAX_FLAG_AREA
  );
}

/**
 * Deterministic deck-reading result: each evidence location counts as found when a valid flag on its page overlaps
 * its box. Flags that touch no evidence are "other" (not penalised; a strong reader flags more than the answer).
 * Only the first MAX_FLAGS valid flags count, so flagging everything can't find everything.
 */
export function scoreFlags(key: CipKey, flags: unknown[]) {
  const valid = (Array.isArray(flags) ? flags : []).filter(validFlag).slice(0, MAX_FLAGS);
  const evidence = key.evidence.map((e) => ({ ...e, found: valid.some((f) => f.page === e.page && overlaps(f.bbox, e.bbox)) }));
  // Evidence that repeats the same anchor on several pages counts once.
  const anchors = [...new Set(key.evidence.map((e) => e.anchor))];
  const found = anchors.filter((a) => evidence.some((e) => e.anchor === a && e.found)).length;
  const other = valid.filter((f) => !key.evidence.some((e) => f.page === e.page && overlaps(f.bbox, e.bbox))).length;
  return { found, of: anchors.length, flags: valid.length, other, evidence, summary: key.summary, redHerrings: key.redHerrings };
}

export type DeckResult = ReturnType<typeof scoreFlags>;
