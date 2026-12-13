import type { Inputs, Metric, Unit } from "../types";

export function metric(
  id: string,
  label: string,
  unit: Unit,
  timing: string,
  value: number | null,
  formula: string,
  substituted: string,
  interpretation: string,
  mistake: string,
  inputs?: string[],
  unavailable?: string,
): Metric {
  const ok = value !== null && Number.isFinite(value);
  return {
    id,
    label,
    unit,
    timing,
    value: ok ? value : null,
    formula,
    substituted,
    interpretation,
    mistake,
    inputs,
    unavailable: ok ? undefined : unavailable ?? "Not meaningful for these inputs.",
  };
}

export function textMetric(id: string, label: string, timing: string, text: string, formula: string, interpretation: string, mistake: string): Metric {
  return { id, label, unit: "text", timing, value: null, text, formula, substituted: text, interpretation, mistake };
}

/** Read an input with a default, so older saves without a new field still compute. */
export function get(i: Inputs, k: string, d = 0): number {
  const v = i[k];
  return typeof v === "number" && Number.isFinite(v) ? v : d;
}

export const range = (n: number) => Array.from({ length: Math.max(0, Math.floor(n)) }, (_, k) => k);

export function sum(a: number[]) {
  return a.reduce((s, x) => s + x, 0);
}

export const close = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
