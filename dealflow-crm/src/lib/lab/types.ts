/**
 * Underwriting Lab — shared types. Everything in a public case is plain JSON (it is passed from server
 * components to the client). Answer keys, hints, events and challenge rules live in keys/*.ts and stay
 * on the server.
 */

export const CALC_VERSION = 1;

/** Internal convention: percentages are decimals (0.09). Multiples are plain numbers (4.0 = 4.00x). */
export type Unit =
  | "usd_m" // currency in millions (case currency)
  | "usd" // currency per unit (per share, per SF, per unit)
  | "x" // multiple / ratio
  | "pct" // decimal percent
  | "bps" // basis points stored as decimal (0.0080 = 80 bps)
  | "years"
  | "months"
  | "cents" // cents per dollar of claim, stored as decimal (0.6667)
  | "count"
  | "shares_m"
  | "mwh_k" // thousand MWh
  | "text";

export type StrategyId =
  | "private_credit"
  | "private_equity"
  | "venture"
  | "real_estate"
  | "secondaries"
  | "hedge_funds"
  | "growth_equity"
  | "infrastructure"
  | "abl"
  | "distressed"
  | "structured_credit"
  | "fund_commitments"
  | "venture_debt"
  | "re_credit";

export type InputStatus = "reported" | "management" | "student" | "calculated" | "contract" | "seller";

export type InputSpec = {
  key: string;
  label: string;
  unit: Unit;
  /** term = contractual, fixed across operating scenarios. operating = varies by scenario. deal = price/size. */
  kind: "term" | "operating" | "deal";
  min: number;
  max: number;
  step: number;
  period?: string;
  status?: InputStatus;
  source?: { exhibit: string; row: string };
  help?: string;
  /** Discrete choices (stored as the option value). */
  options?: { value: number; label: string }[];
  /** Hidden in the panel (structural data the case sets, e.g. number of years). */
  hidden?: boolean;
};

export type Inputs = Record<string, number>;

export type Metric = {
  id: string;
  label: string;
  unit: Unit;
  /** "At close", "Year 1", "Through exit"… */
  timing: string;
  value: number | null;
  /** Why the value is not meaningful (shown instead of NaN / Infinity / a false zero). */
  unavailable?: string;
  formula: string;
  /** Formula with numbers substituted. */
  substituted: string;
  /** Input keys the metric reads (links to exhibit rows). */
  inputs?: string[];
  interpretation: string;
  mistake: string;
  /** Text value for non-numeric metrics (e.g. "Year 2"). */
  text?: string;
};

export type ScheduleRow = {
  key: string;
  label: string;
  unit: Unit;
  values: (number | null)[];
  emphasis?: boolean;
  /** indent level for sub-rows */
  indent?: number;
};

export type Schedule = {
  periods: string[];
  rows: ScheduleRow[];
  /** Row keys to plot. */
  chart: { key: string; label: string; type?: "line" | "bar" }[];
};

export type Reconciliation = { label: string; ok: boolean; detail: string };

export type EngineResult = {
  metrics: Metric[];
  schedule: Schedule;
  warnings: string[];
  reconciliations: Reconciliation[];
  /** Signed cash flows by stakeholder, period 0 = close. */
  flows: { id: string; label: string; values: number[]; dates?: string[] }[];
  /** Extra tables (waterfalls, cap tables, borrowing base…) rendered generically. */
  tables?: { id: string; title: string; columns: string[]; rows: (string | number | null)[][]; units?: Unit[] }[];
};

export type EngineDef = {
  id: string;
  label: string;
  compute: (inputs: Inputs, data?: CaseData) => EngineResult;
};

/** Structured case data some engines read (rent roll, cap table, AR aging…). Plain JSON. */
export type CaseData = Record<string, unknown>;

export type ExhibitCell = string | number | null;
export type ExhibitRow = {
  id: string;
  cells: ExhibitCell[];
  /** Units per numeric cell (defaults to the exhibit's unit). */
  status?: InputStatus;
  note?: string;
  emphasis?: boolean;
};
export type Exhibit = {
  id: string;
  title: string;
  kind: "teaser" | "financials" | "qoe" | "customers" | "terms" | "rent_roll" | "cap_table" | "fund" | "notice" | "transcript" | "other";
  date: string;
  source: string;
  unit: string;
  intro?: string;
  columns: string[];
  rows: ExhibitRow[];
  footnotes?: string[];
};

export type Adjustment = {
  id: string;
  label: string;
  amount: number;
  evidence: string;
  exhibit: string;
  row: string;
  /** Whether a defensible lender/underwriter accepts it by default — revealed in the debrief, not before. */
  documented: boolean;
};

export type DiligenceRequest = { id: string; question: string; category: "financial" | "commercial" | "legal" | "operational" | "market" };

export type CheckpointKind = "numeric" | "choice" | "evidence" | "terms" | "text" | "prediction";
export type CheckpointCategory = "read" | "calculate" | "forecast" | "risk" | "terms" | "defend";
export type Dimension = "diligence" | "model" | "risk" | "structure" | "decision" | "adaptation";
export type Stage = "brief" | "diligence" | "model" | "terms" | "event" | "committee" | "debrief";

export type FormulaVar = { id: string; label: string; value: number; unit: Unit; source?: string };

export type Checkpoint = {
  id: string;
  stage: Stage;
  category: CheckpointCategory;
  dimension: Dimension;
  kind: CheckpointKind;
  points: number;
  skill: string;
  prompt: string;
  /** Unit expected in the answer (numeric). */
  unit?: Unit;
  /** Line items the formula builder offers (numeric). */
  vars?: FormulaVar[];
  options?: { id: string; label: string }[];
  multi?: boolean;
  /** Evidence picks come from these exhibits (all when omitted). */
  exhibits?: string[];
  /** Rubric shown for self-assessed text answers. */
  rubric?: string[];
  /** For prediction checkpoints, what it unlocks. */
  unlocks?: "downside";
};

export type MandateTest = {
  id: string;
  label: string;
  metric: string;
  op: "<=" | ">=";
  limit: number;
  unit: Unit;
};

export type Sensitivity = {
  x: { key: string; values: number[] };
  y: { key: string; values: number[] };
  metric: string;
};

export type Solver = {
  id: string;
  label: string;
  /** Input to move. */
  input: string;
  direction: "max" | "min";
  range: [number, number];
  /** Test ids that must pass (all mandate tests when omitted). */
  tests?: string[];
};

export type Persona = { id: string; name: string; role: string; style: string };

export type Seat = {
  id: string;
  label: string;
  role: string;
  decision: string;
  actions: { id: string; label: string }[];
};

export type LabCase = {
  id: string;
  version: number;
  title: string;
  company: string;
  strategy: StrategyId;
  /** Specialty tracks sit under their nearest core track. */
  specialty?: string;
  track: StrategyId;
  seat: Seat;
  linkedCaseId?: string;
  industry: string;
  difficulty: 1 | 2 | 3;
  minutes: number;
  skills: string[];
  units: string;
  asOf: string;
  tagline: string;
  /** One-paragraph proposed deal shown in the first 60 seconds. */
  proposal: string;
  /** The first consequential choice. */
  firstChoice: { prompt: string; options: { id: string; label: string }[] };
  walkAwayPrompt: string;
  mandate: { objective: string; constraints: string[]; discretionary: string[] };
  exhibits: Exhibit[];
  engine: string;
  data?: CaseData;
  inputs: InputSpec[];
  scenarios: { base: Inputs; downside: Partial<Inputs>; upside: Partial<Inputs>; seller?: Partial<Inputs> };
  scenarioNotes: { base: string; downside: string; upside: string; seller?: string };
  headline: string[];
  tests: MandateTest[];
  sensitivity: Sensitivity;
  solvers: Solver[];
  adjustments?: Adjustment[];
  /** Input the accepted adjustments roll into (e.g. normalized EBITDA). */
  adjustmentBase?: { input: string; reported: number; label: string };
  diligence: DiligenceRequest[];
  checkpoints: Checkpoint[];
  counterparty: { name: string; role: string; priorities: string[]; walkAway: string; terms: string[] };
  event: { date: string; title: string; teaser: string };
  personas: Persona[];
  /** Concern categories offered in the concerns log. */
  riskTypes: string[];
};

/** Per-case authored content kept on the server. */
export type DiligenceResponse = { id: string; response: string; kind: "data" | "risk" | "unavailable"; why: string; exhibit?: Exhibit; doc?: { ref: string; title: string; content: string } | null };

export type NumericKey = {
  kind: "numeric";
  /** Authoritative value, computed from the original case inputs. */
  answer: number;
  tolerance: { abs?: number; rel?: number };
  /** Values a student commonly lands on, with the diagnosis. */
  mistakes?: { value: number; code: GradeCode; message: string }[];
  worked: string;
};
export type ChoiceKey = { kind: "choice"; correct: string[]; feedback: Record<string, string>; worked: string };
export type EvidenceKey = { kind: "evidence"; required: string[]; accepted?: string[]; /** Other complete sets of evidence that prove the same point (e.g. a footnote that states the total). */ alternatives?: string[][]; worked: string };
export type TextKey = { kind: "text"; sample: string; worked: string };
export type PredictionKey = { kind: "prediction"; answer: number; tolerance: { abs?: number; rel?: number }; worked: string; options?: never };
export type TermsKey = { kind: "terms"; worked: string; grade: (ctx: TermsContext) => { fraction: number; feedback: string } };

export type CheckpointKey = (NumericKey | ChoiceKey | EvidenceKey | TextKey | PredictionKey | TermsKey) & {
  hints: [string, string, string];
};

export type GradeCode = "correct" | "rounding" | "sign" | "unit" | "period" | "stale" | "wrong" | "follow_through";

export type TermsContext = {
  terms: Inputs;
  decision: string;
  base: EngineResult;
  stress: EngineResult | null;
  inputs: Inputs;
};

export type NegotiationResponse = {
  outcome: "accept" | "counter" | "reject";
  message: string;
  counter?: Inputs;
  why: string;
};

export type ChallengeContext = {
  decision: string;
  terms: Inputs;
  inputs: Inputs;
  base: EngineResult;
  stress: EngineResult | null;
  adjustments: Record<string, "accept" | "challenge">;
  diligence: string[];
  memo: Memo;
  walkAway: string;
  metric: (id: string, which?: "base" | "stress") => number | null;
};

export type Challenge = {
  id: string;
  persona: string;
  prompt: string;
  /** Numeric challenges are graded; text ones are self-assessed against the guide. */
  answer?: { value: number; unit: Unit; tolerance: { abs?: number; rel?: number } };
  guide: string;
  followUp?: string;
};

export type ChallengeRule = { when: (ctx: ChallengeContext) => boolean; build: (ctx: ChallengeContext) => Challenge };

export type CaseEvent = {
  id: string;
  date: string;
  title: string;
  body: string;
  exhibit?: Exhibit;
  /** Proposed operating changes (applied to a new "event" scenario, never silently to the student's inputs). */
  changes: Partial<Inputs>;
  changeNotes: string[];
  question: string;
  paths: { id: string; label: string; consequence: string }[];
};

export type CaseKey = {
  caseId: string;
  checkpoints: Record<string, CheckpointKey>;
  diligence: Record<string, DiligenceResponse>;
  /** Which request ids a strong student would prioritise (interview mode feedback). */
  topDiligence: string[];
  discrepancy: { title: string; resolution: string; exhibit: string };
  adjustments?: Record<string, string>;
  negotiate: (terms: Inputs, history: { terms: Inputs; outcome: string }[], base: Inputs) => NegotiationResponse;
  event: CaseEvent;
  challenges: ChallengeRule[];
  /** Fallback challenges when fewer than two rules fire. */
  fallbackChallenges: Challenge[];
  interview: { q: string; a: string }[];
  /** Range of defensible decisions for the debrief. */
  defensible: { decision: string; when: string }[];
  /** Concepts to drill when a checkpoint is missed. */
  drills: Record<string, string>;
  /** Independently computed reference values. With `check`, the validator asserts the engine reproduces them. */
  fixtures: { label: string; value: number; unit: Unit; check?: { scenario: ScenarioId; metric: string; set?: Inputs; tol?: number } }[];
};

export type Memo = {
  action: string;
  amount: string;
  thesis: string;
  evidence: string[];
  downside: string;
  mitigation: string;
  walkAway: string;
  changeMind: string;
};

export type Concern = {
  id: string;
  text: string;
  type: string;
  probability: number;
  dollars: number;
  source: string;
  mitigant: string;
};

export type ScenarioId = "base" | "downside" | "upside" | "custom" | "event" | "seller";

export type Snapshot = { id: string; label: string; at: string; terms: Inputs; inputs: Record<string, Inputs>; locked?: boolean };

/** Client-writable attempt state. Graded results live in AttemptGrading (server-written). */
export type AttemptState = {
  stage: Stage;
  firstChoice?: string;
  walkAway?: string;
  adjustments: Record<string, "accept" | "challenge">;
  adjustmentNotes: Record<string, string>;
  concerns: Concern[];
  pins: string[];
  /** Passages flagged in the seller deck (CIM/CIP). */
  deckFlags?: import("./cip").DeckFlag[];
  /** Student overrides per scenario (operating inputs). */
  overrides: Partial<Record<ScenarioId, Inputs>>;
  /** Custom scenario inherits Base unless unlinked. */
  customLinked: boolean;
  /** Contractual terms the student proposes (shared across scenarios). */
  terms: Inputs;
  activeScenario: ScenarioId;
  compare: ScenarioId[];
  selectedPeriod: number;
  snapshots: Snapshot[];
  decision?: string;
  revisedDecision?: string;
  revisedReason?: string;
  eventPath?: string;
  eventOverrideReason?: string;
  acceptedEventChanges?: boolean;
  memo: Memo;
  challengeAnswers: Record<string, string>;
  notes: string;
  /** Revealed by the server when terms are frozen. */
  event?: CaseEvent;
  /** Seat switch: the attempt this one was linked from. */
  linkedFrom?: { attemptId: string; caseId: string; terms: Inputs };
};

export type CheckResult = {
  checkpointId: string;
  tries: number;
  correct: boolean;
  code: GradeCode;
  fraction: number;
  feedback: string;
  answer: unknown;
  hintLevel: number;
  revealed: boolean;
  at: string;
};

export type AttemptGrading = {
  checks: Record<string, CheckResult>;
  hints: Record<string, number>;
  diligence: string[];
  negotiation: { at: string; terms: Inputs; outcome: string; message: string; counter?: Inputs; why: string }[];
  frozen?: { at: string; terms: Inputs; decision: string; inputs: Record<string, Inputs> };
  eventRevealed?: string;
  challenges?: Challenge[];
  challengeResults?: Record<string, { correct: boolean | null; feedback: string }>;
};

export type DimensionScore = { dimension: Dimension; label: string; earned: number; possible: number; weight: number; points: number; selfAssessed: number };

export type AttemptScore = {
  total: number;
  outOf: 100;
  dimensions: DimensionScore[];
  selfAssessedPoints: number;
  assisted: boolean;
  items: { id: string; label: string; dimension: Dimension; earned: number; possible: number; note: string; selfAssessed?: boolean }[];
};

export const DIMENSIONS: { id: Dimension; label: string; weight: number }[] = [
  { id: "diligence", label: "Source selection and diligence", weight: 15 },
  { id: "model", label: "Model and arithmetic", weight: 25 },
  { id: "risk", label: "Downside and risk", weight: 20 },
  { id: "structure", label: "Price, size and structure", weight: 20 },
  { id: "decision", label: "Decision and defense", weight: 15 },
  { id: "adaptation", label: "Adaptation", weight: 5 },
];

export const MODES = ["guided", "independent", "interview", "sandbox"] as const;
export type Mode = (typeof MODES)[number] | "drill";

export const STRATEGY_LABELS: Record<StrategyId, string> = {
  private_credit: "Private credit",
  private_equity: "Private equity",
  venture: "Venture capital",
  real_estate: "Real estate",
  secondaries: "Secondaries",
  hedge_funds: "Hedge funds",
  growth_equity: "Growth equity",
  infrastructure: "Infrastructure",
  abl: "Asset-based lending",
  distressed: "Distressed",
  structured_credit: "Structured credit",
  fund_commitments: "Fund commitments",
  venture_debt: "Venture debt",
  re_credit: "Real estate credit",
};
