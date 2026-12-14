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
import { loomworksKey } from "./loomworks";
import { pier8LogisticsKey } from "./pier8-logistics";
import { unionSquareKey } from "./union-square";
import { meridianPortfolioKey } from "./meridian-portfolio";
import { summitContinuationKey } from "./summit-continuation";
import { signalFleetKey } from "./signal-fleet";
import { redwoodMergerKey } from "./redwood-merger";
import { beaconAnalyticsKey } from "./beacon-analytics";
import { sunfieldSolarKey } from "./sunfield-solar";
import { baybridgeDistributionKey } from "./baybridge-distribution";
import { ironwoodFreightKey } from "./ironwood-freight";
import { lakesideAutoKey } from "./lakeside-auto";
import { cedarFundVKey } from "./cedar-fund-v";
import { patchbayDebtKey } from "./patchbay-debt";

export const KEYS: Record<string, CaseKey> = Object.fromEntries([summitLenderKey, summitSponsorKey, patchbayKey, lindenCourtKey, cedarFundIVKey, northstarRetailKey, forgelineKey, harborpointKey, meadowDentalKey, atlasPackagingKey, cobaltHealthKey, loomworksKey, pier8LogisticsKey, unionSquareKey, meridianPortfolioKey, summitContinuationKey, signalFleetKey, redwoodMergerKey, beaconAnalyticsKey, sunfieldSolarKey, baybridgeDistributionKey, ironwoodFreightKey, lakesideAutoKey, cedarFundVKey, patchbayDebtKey].map((k) => [k.caseId, k]));
