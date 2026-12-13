import type { Checkpoint, Exhibit, ExhibitRow, InputSpec, Persona, StrategyId, Unit } from "../types";

/** Compact input spec builder for authored cases. */
export function inp(key: string, label: string, unit: Unit, kind: InputSpec["kind"], min: number, max: number, step: number, extra: Partial<InputSpec> = {}): InputSpec {
  return { key, label, unit, kind, min, max, step, ...extra };
}

export function row(id: string, cells: ExhibitRow["cells"], extra: Partial<ExhibitRow> = {}): ExhibitRow {
  return { id, cells, ...extra };
}

export function exhibit(e: Exhibit): Exhibit {
  return e;
}

export function cp(c: Checkpoint): Checkpoint {
  return c;
}

export const PERSONAS: Record<string, Persona[]> = {
  credit: [
    { id: "partner", name: "Morgan Okafor", role: "Skeptical partner", style: "Pushes on whether the cash is real." },
    { id: "risk", name: "Lena Brandt", role: "Risk officer", style: "Asks what breaks first and by how much." },
    { id: "pm", name: "Ravi Sato", role: "Portfolio manager", style: "Asks how this fits the book and what you'd trade." },
  ],
  equity: [
    { id: "partner", name: "Camille Duarte", role: "Managing partner", style: "Asks what you're really paying for." },
    { id: "ops", name: "Theo Lindqvist", role: "Operating partner", style: "Tests whether the plan is executable." },
    { id: "lp", name: "Priya Nandakumar", role: "LP advisory member", style: "Asks how this loses money." },
  ],
  venture: [
    { id: "partner", name: "Jonah Reyes", role: "General partner", style: "Asks whether this can return the fund." },
    { id: "skeptic", name: "Aiko Tan", role: "Skeptical partner", style: "Asks what the numbers hide." },
    { id: "platform", name: "Sam Whitlock", role: "Platform partner", style: "Asks what the company needs next." },
  ],
  real_assets: [
    { id: "ic", name: "Harriet Cole", role: "IC chair", style: "Asks for the downside in dollars." },
    { id: "am", name: "Diego Marín", role: "Asset manager", style: "Tests the business plan." },
    { id: "capital", name: "Ines Faber", role: "Capital markets head", style: "Asks how you refinance." },
  ],
  funds: [
    { id: "cio", name: "Owen Baptiste", role: "CIO", style: "Asks what you're paying for vs. NAV." },
    { id: "risk", name: "Mira Kowalski", role: "Risk officer", style: "Asks about liquidity and concentration." },
    { id: "lp", name: "Grace Odum", role: "Investment committee member", style: "Asks why the discount isn't free money." },
  ],
  markets: [
    { id: "pm", name: "Victor Halloran", role: "Portfolio manager", style: "Asks what's priced in and how you'll know you're wrong." },
    { id: "risk", name: "Nadia Petrov", role: "Risk manager", style: "Asks for the loss at stress against the limit." },
    { id: "partner", name: "Ben Achterberg", role: "Senior analyst", style: "Asks about the catalyst and timing." },
  ],
};

export function personasFor(s: StrategyId): Persona[] {
  if (s === "private_credit" || s === "abl" || s === "structured_credit" || s === "venture_debt" || s === "distressed") return PERSONAS.credit;
  if (s === "private_equity" || s === "growth_equity") return PERSONAS.equity;
  if (s === "venture") return PERSONAS.venture;
  if (s === "real_estate" || s === "re_credit" || s === "infrastructure") return PERSONAS.real_assets;
  if (s === "secondaries" || s === "fund_commitments") return PERSONAS.funds;
  return PERSONAS.markets;
}

export const CREDIT_RISKS = ["Customer concentration", "Earnings quality", "Liquidity", "Leverage / covenant", "Rate risk", "Refinancing", "Operational", "Legal / documentation"];
export const EQUITY_RISKS = ["Valuation", "Earnings quality", "Execution", "Leverage", "Market / exit", "Customer", "Management", "Integration"];
