/** Server-only answer keys. Never import this from a client component. */
import type { CaseKey } from "../types";
import { summitLenderKey } from "./summit-lender";
import { summitSponsorKey } from "./summit-sponsor";
import { patchbayKey } from "./patchbay";
import { lindenCourtKey } from "./linden-court";
import { cedarFundIVKey } from "./cedar-fund-iv";
import { northstarRetailKey } from "./northstar-retail";
import { forgelineKey } from "./forgeline";
import { harborpointKey } from "./harborpoint";
import { meadowDentalKey } from "./meadow-dental";
import { atlasPackagingKey } from "./atlas-packaging";
import { cobaltHealthKey } from "./cobalt-health";

export const KEYS: Record<string, CaseKey> = Object.fromEntries([summitLenderKey, summitSponsorKey, patchbayKey, lindenCourtKey, cedarFundIVKey, northstarRetailKey, forgelineKey, harborpointKey, meadowDentalKey, atlasPackagingKey, cobaltHealthKey].map((k) => [k.caseId, k]));
