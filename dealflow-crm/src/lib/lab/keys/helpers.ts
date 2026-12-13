/**
 * Authoring helpers for answer keys: a mandate-based terms grader, rule-based counterparties and metric
 * challenges. Kept generic so every case grades structure the same way.
 */
import { fmt } from "../format";
import { metricValue } from "../runtime";
import type { CaseKey, Challenge, ChallengeContext, EngineResult, Inputs, MandateTest, NegotiationResponse, TermsContext, Unit } from "../types";

function testPass(r: EngineResult, t: MandateTest) {
  const v = metricValue(r, t.metric);
  if (v === null) return { v, pass: false };
  return { v, pass: t.op === "<=" ? v <= t.limit + 1e-9 : v >= t.limit - 1e-9 };
}

/**
 * Grades frozen terms against the mandate under the post-event stress (and the base case). An investing decision
 * earns credit for each test it passes under stress; a pass/decline earns full credit when the stress genuinely
 * fails and partial credit when the structure would have worked (a defensible but costly pass).
 */
export function mandateGrader(tests: MandateTest[], opts: { passDecisions: string[]; baseWeight?: number; bonus?: (ctx: TermsContext) => { points: number; note: string } | null }) {
  return (ctx: TermsContext) => {
    const stress = ctx.stress ?? ctx.base;
    const fails = tests.map((t) => ({ t, ...testPass(stress, t) }));
    const failing = fails.filter((x) => !x.pass);
    if (opts.passDecisions.includes(ctx.decision)) {
      return failing.length
        ? { fraction: 1, feedback: `A disciplined pass: under the event your terms fail ${failing.map((x) => `${x.t.label} (${fmt(x.v, x.t.unit)})`).join("; ")}. Full marks when you state what would change your mind.` }
        : { fraction: 0.6, feedback: "You passed on terms that survive the event stress. Defensible only if your concern is something the model can't capture." };
    }
    const baseW = opts.baseWeight ?? 0.25;
    const basePass = tests.every((t) => testPass(ctx.base, t).pass);
    const stressShare = (tests.length - failing.length) / Math.max(1, tests.length);
    let f = (basePass ? baseW : 0) + stressShare * (1 - baseW);
    const lines = [basePass ? "Your base case passes every mandate test." : "Your base case already fails a mandate test."];
    lines.push(failing.length ? `Under the event your terms fail: ${failing.map((x) => `${x.t.label} at ${fmt(x.v, x.t.unit)}`).join("; ")}.` : "Your terms pass every test under the event stress.");
    const b = opts.bonus?.(ctx);
    if (b) {
      f += b.points;
      lines.push(b.note);
    }
    return { fraction: Math.max(0, Math.min(1, f)), feedback: lines.join(" ") };
  };
}

export type NegRule = { when: (t: Inputs, history: { terms: Inputs; outcome: string }[]) => boolean; outcome: NegotiationResponse["outcome"]; message: string | ((t: Inputs) => string); counter?: (t: Inputs) => Inputs; why: string };

/** First matching rule answers; otherwise the counterparty accepts. */
export function negotiator(rules: NegRule[], accept = "Agreed. Let's paper it.", acceptWhy = "Within the counterparty's limits."): CaseKey["negotiate"] {
  return (terms, history) => {
    for (const r of rules) {
      if (r.when(terms, history)) return { outcome: r.outcome, message: typeof r.message === "function" ? r.message(terms) : r.message, counter: r.counter ? r.counter(terms) : undefined, why: r.why };
    }
    return { outcome: "accept", message: accept, why: acceptWhy };
  };
}

/** A numeric challenge whose answer is read from the student's own frozen model (base or event). */
export function metricChallenge(o: { id: string; persona: string; when: (c: ChallengeContext) => boolean; prompt: (c: ChallengeContext) => string; metric: string; which?: "base" | "stress"; unit: Unit; tol?: { abs?: number; rel?: number }; guide: (c: ChallengeContext) => string }) {
  return {
    when: (c: ChallengeContext) => o.when(c) && c.metric(o.metric, o.which) !== null,
    build: (c: ChallengeContext): Challenge => ({ id: o.id, persona: o.persona, prompt: o.prompt(c), answer: { value: c.metric(o.metric, o.which) as number, unit: o.unit, tolerance: o.tol ?? (o.unit === "pct" ? { abs: 0.0005 } : { rel: 0.01, abs: 0.01 }) }, guide: o.guide(c) }),
  };
}

export function textChallenge(o: { id: string; persona: string; when: (c: ChallengeContext) => boolean; prompt: string; guide: string }) {
  return { when: o.when, build: (): Challenge => ({ id: o.id, persona: o.persona, prompt: o.prompt, guide: o.guide }) };
}
