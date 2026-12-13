/** Server-only answer keys. Never import this from a client component. */
import type { CaseKey } from "../types";
import { summitLenderKey } from "./summit-lender";
import { summitSponsorKey } from "./summit-sponsor";
import { patchbayKey } from "./patchbay";
import { lindenCourtKey } from "./linden-court";

export const KEYS: Record<string, CaseKey> = Object.fromEntries([summitLenderKey, summitSponsorKey, patchbayKey, lindenCourtKey].map((k) => [k.caseId, k]));
