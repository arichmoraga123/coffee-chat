/** Server-only deck answer data. Never import this from a client component. */
import type { CipKey } from "../cip";
import data from "./cip.json";

export const CIP_KEYS = data as unknown as Record<string, CipKey>;

/** The data-room document a diligence request unlocks, if the case's deck has one. */
export function cipDoc(caseId: string, requestId: string) {
  return CIP_KEYS[caseId]?.docs[requestId] ?? null;
}
