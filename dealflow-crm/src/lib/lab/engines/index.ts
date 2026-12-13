import type { EngineDef } from "../types";
import { creditEngine } from "./credit";
import { lboEngine } from "./lbo";
import { vcEngine } from "./vc";
import { reEngine } from "./re";
import { secondariesEngine } from "./secondaries";
import { hfEngine } from "./hf";
import { growthEngine, infraEngine, ablEngine, distressedEngine } from "./specialty-a";
import { structuredEngine, fundEngine, ventureDebtEngine, reCreditEngine } from "./specialty-b";

/** One engine per strategy. Rendering never switches on strategy: it reads EngineResult. */
export const ENGINES: Record<string, EngineDef> = Object.fromEntries(
  [creditEngine, lboEngine, vcEngine, reEngine, secondariesEngine, hfEngine, growthEngine, infraEngine, ablEngine, distressedEngine, structuredEngine, fundEngine, ventureDebtEngine, reCreditEngine].map((e) => [e.id, e]),
);
