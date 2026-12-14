import type { LabCase } from "../types";
import { summitLender } from "./summit-lender";
import { summitSponsor } from "./summit-sponsor";
import { patchbay } from "./patchbay";
import { lindenCourt } from "./linden-court";
import { cedarFundIV } from "./cedar-fund-iv";
import { northstarRetail } from "./northstar-retail";
import { forgeline } from "./forgeline";
import { harborpoint } from "./harborpoint";
import { meadowDental } from "./meadow-dental";
import { atlasPackaging } from "./atlas-packaging";
import { cobaltHealth } from "./cobalt-health";
import { loomworks } from "./loomworks";
import { pier8Logistics } from "./pier8-logistics";
import { unionSquare } from "./union-square";
import { meridianPortfolio } from "./meridian-portfolio";
import { summitContinuation } from "./summit-continuation";
import { signalFleet } from "./signal-fleet";
import { redwoodMerger } from "./redwood-merger";
import { beaconAnalytics } from "./beacon-analytics";
import { sunfieldSolar } from "./sunfield-solar";
import { baybridgeDistribution } from "./baybridge-distribution";
import { ironwoodFreight } from "./ironwood-freight";
import { lakesideAuto } from "./lakeside-auto";
import { cedarFundV } from "./cedar-fund-v";
import { patchbayDebt } from "./patchbay-debt";
import { pier8Bridge } from "./pier8-bridge";

/**
 * Case catalog. Only cases listed here are playable; each must have an answer key in keys/index.ts and pass
 * scripts/validate-lab-cases.ts. Unfinished cases are never added here.
 */
export const CASES: LabCase[] = [summitLender, summitSponsor, patchbay, lindenCourt, cedarFundIV, northstarRetail, forgeline, harborpoint, meadowDental, atlasPackaging, cobaltHealth, loomworks, pier8Logistics, unionSquare, meridianPortfolio, summitContinuation, signalFleet, redwoodMerger, beaconAnalytics, sunfieldSolar, baybridgeDistribution, ironwoodFreight, lakesideAuto, cedarFundV, patchbayDebt, pier8Bridge];

export function getCase(id: string): LabCase | undefined {
  return CASES.find((c) => c.id === id);
}
