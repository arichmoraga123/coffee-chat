"use client";

import { useMemo, useRef, useState } from "react";
import { CartesianGrid, ComposedChart, Bar, Line, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Camera, CheckCircle2, Download, Link2, Lock, Redo2, RotateCcw, Undo2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { fmt, unitLabel } from "@/lib/lab/format";
import { authored, bridge, compute, effectiveInputs, findMetric, metricValue, runTests, SCENARIO_LABELS, sensitivity, snapshotInputs, solve, termKeys, type SolveResult } from "@/lib/lab/runtime";
import type { AttemptState, EngineResult, Inputs, InputSpec, Metric, ScenarioId } from "@/lib/lab/types";
import { ExcelSync } from "./excel-sync";
import { FormulaDrawer, MetricTile, NumberField, STATUS_LABEL, STATUS_TONE, useLab } from "./shared";

type Hist = { overrides: AttemptState["overrides"]; terms: Inputs };
const SERIES_COLORS = ["var(--accent)", "var(--info)", "var(--warn)", "var(--danger)", "var(--ink-3)"];

export function useScenarioResult(scenario: ScenarioId) {
  const { c, api } = useLab();
  const s = api.state;
  return useMemo(() => {
    const inputs = effectiveInputs(c, s, scenario, s.event);
    return { inputs, result: compute(c, inputs) };
  }, [c, s, scenario]);
}

export function scenarioOptions(downsideLocked: boolean, hasEvent: boolean): { id: ScenarioId; locked?: boolean }[] {
  const out: { id: ScenarioId; locked?: boolean }[] = [{ id: "base" }, { id: "downside", locked: downsideLocked }, { id: "upside" }, { id: "custom" }, { id: "seller" }];
  if (hasEvent) out.push({ id: "event" });
  return out;
}

export function useDownsideLocked() {
  const { c, api, mode } = useLab();
  const p = c.checkpoints.find((x) => x.unlocks === "downside");
  return Boolean(p) && !api.grading.checks[p!.id] && mode !== "sandbox" && !api.readonly;
}

export function TestsStrip({ result, compact }: { result: EngineResult; compact?: boolean }) {
  const { c } = useLab();
  const tests = runTests(c, result);
  return (
    <ul className={cn("grid gap-2", compact ? "grid-cols-1" : "sm:grid-cols-2 xl:grid-cols-4")} aria-label="Mandate tests">
      {tests.map((t) => (
        <li key={t.id} className={cn("flex items-start gap-2 rounded-[var(--radius)] border px-3 py-2 text-[13px]", t.pass === null ? "border-border" : t.pass ? "border-success/40 bg-success-bg/40" : "border-danger/40 bg-danger-bg/50")}>
          {t.pass ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-label="Pass" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-label="Fail" />}
          <span>
            <span className="block text-ink">{t.label}</span>
            <span className="tabular-nums text-ink-3">
              {fmt(t.actual, t.unit)} · cushion {t.cushion === null ? "n/a" : `${t.cushion >= 0 ? "+" : "−"}${fmt(Math.abs(t.cushion), t.unit)}`}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Workspace({ lockedScenario, title }: { lockedScenario?: ScenarioId; title?: string }) {
  const { c, api } = useLab();
  const s = api.state;
  const frozen = Boolean(api.grading.frozen);
  const downsideLocked = useDownsideLocked();
  const scen: ScenarioId = lockedScenario ?? (s.activeScenario === "downside" && downsideLocked ? "base" : s.activeScenario === "event" && !s.event ? "base" : s.activeScenario);
  const { inputs, result } = useScenarioResult(scen);
  const tk = useMemo(() => termKeys(c), [c]);
  const authoredVals = useMemo(() => authored(c, scen, s.adjustments, s.event), [c, scen, s.adjustments, s.event]);
  const [drawer, setDrawer] = useState<Metric | null>(null);
  const [tool, setTool] = useState<"compare" | "sensitivity" | "solver" | "bridge" | "tables">("compare");
  const [hist, setHist] = useState<{ past: Hist[]; future: Hist[] }>({ past: [], future: [] });
  const last = useRef("");
  const readOnlyScenario = scen === "seller" || api.readonly;

  function record(key: string) {
    // A slider drag produces many changes; record one undo step per burst on the same input.
    const coalesce = last.current === key;
    last.current = key;
    window.setTimeout(() => {
      if (last.current === key) last.current = "";
    }, 800);
    if (coalesce) return;
    setHist((h) => ({ past: [...h.past.slice(-49), { overrides: s.overrides, terms: s.terms }], future: [] }));
  }

  function setInput(key: string, v: number, sc: ScenarioId = scen) {
    if (readOnlyScenario) return;
    if (tk.has(key) && frozen) return;
    record(key);
    if (tk.has(key)) api.setState((st) => ({ ...st, terms: { ...st.terms, [key]: v } }));
    else api.setState((st) => ({ ...st, overrides: { ...st.overrides, [sc]: { ...(st.overrides[sc] ?? {}), [key]: v } } }));
  }
  function resetInput(key: string) {
    record(`reset-${key}`);
    if (tk.has(key)) api.setState((st) => ({ ...st, terms: { ...st.terms, [key]: c.scenarios.base[key] } }));
    else
      api.setState((st) => {
        const own = { ...(st.overrides[scen] ?? {}) };
        delete own[key];
        return { ...st, overrides: { ...st.overrides, [scen]: own } };
      });
  }
  function resetScenario() {
    if (!window.confirm(`Reset every assumption you changed in ${SCENARIO_LABELS[scen]}? Contract terms stay as they are.`)) return;
    record(`reset-scenario-${scen}`);
    api.setState((st) => ({ ...st, overrides: { ...st.overrides, [scen]: {} } }));
  }
  function undo() {
    const prev = hist.past[hist.past.length - 1];
    if (!prev) return;
    setHist((h) => ({ past: h.past.slice(0, -1), future: [{ overrides: s.overrides, terms: s.terms }, ...h.future] }));
    api.setState((st) => ({ ...st, overrides: prev.overrides, terms: frozen ? st.terms : prev.terms }));
  }
  function redo() {
    const next = hist.future[0];
    if (!next) return;
    setHist((h) => ({ past: [...h.past, { overrides: s.overrides, terms: s.terms }], future: h.future.slice(1) }));
    api.setState((st) => ({ ...st, overrides: next.overrides, terms: frozen ? st.terms : next.terms }));
  }

  const visible = c.inputs.filter((i) => !i.hidden);
  const groups: { label: string; items: InputSpec[] }[] = [
    { label: frozen ? "Deal and contract terms (frozen)" : "Deal and contract terms (same in every scenario)", items: visible.filter((i) => i.kind !== "operating") },
    { label: `Operating assumptions · ${SCENARIO_LABELS[scen]}`, items: visible.filter((i) => i.kind === "operating") },
  ];
  const headline = c.headline.map((id) => findMetric(result, id)).filter(Boolean) as Metric[];
  const others = result.metrics.filter((m) => !c.headline.includes(m.id));
  const testTone = (id: string) => {
    const t = runTests(c, result).find((x) => x.metric === id);
    return t ? (t.pass ? "pass" : "fail") : null;
  };

  return (
    <div className="space-y-4">
      {title ? <h2 className="section-title">{title}</h2> : null}
      {!lockedScenario ? (
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Scenario">
          {scenarioOptions(downsideLocked, Boolean(s.event)).map((o) => (
            <button
              key={o.id}
              role="tab"
              aria-selected={scen === o.id}
              disabled={o.locked}
              onClick={() => api.setState((st) => ({ ...st, activeScenario: o.id }))}
              title={o.locked ? "Commit your prediction first (Model step checkpoint)" : c.scenarioNotes[o.id as keyof typeof c.scenarioNotes] ?? ""}
              className={cn("flex items-center gap-1 rounded-full border px-3 py-1 text-[13px]", scen === o.id ? "border-accent bg-accent text-on-accent" : "border-border bg-surface text-ink-2 hover:border-border-strong", o.locked && "cursor-not-allowed opacity-60")}
            >
              {o.locked ? <Lock className="h-3 w-3" /> : null}
              {SCENARIO_LABELS[o.id]}
            </button>
          ))}
          {scen === "custom" ? (
            <span className="ml-1 flex items-center gap-2 text-[12px] text-ink-2">
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={s.customLinked} onChange={(e) => api.setState((st) => ({ ...st, customLinked: e.target.checked }))} className="accent-[var(--accent)]" />
                <Link2 className="h-3 w-3" /> Linked to Base (Base edits flow through)
              </label>
              <button type="button" className="text-accent hover:underline" onClick={() => api.setState((st) => ({ ...st, customLinked: false, overrides: { ...st.overrides, custom: { ...(st.overrides.base ?? {}), ...(st.overrides.custom ?? {}) } } }))}>
                Copy Base and unlink
              </button>
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 text-[13px] text-ink-2">{scen === "event" ? "The event scenario applies the notice's proposed changes on top of your Base view." : c.scenarioNotes[scen as keyof typeof c.scenarioNotes]}</p>
        <ExcelSync />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(280px,360px)_1fr]">
        <aside aria-label="Assumptions" className="order-2 space-y-3 rounded-[var(--radius-lg)] lg:order-1 border border-border bg-surface p-3 lg:max-h-[78vh] lg:overflow-y-auto">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-medium text-ink">Assumptions</p>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" onClick={undo} disabled={!hist.past.length} aria-label="Undo">
                <Undo2 className="h-3.5 w-3.5" />
              </Button>
              <Button size="sm" variant="ghost" onClick={redo} disabled={!hist.future.length} aria-label="Redo">
                <Redo2 className="h-3.5 w-3.5" />
              </Button>
              <Button size="sm" variant="ghost" onClick={resetScenario} disabled={readOnlyScenario || !Object.keys(s.overrides[scen] ?? {}).length} aria-label={`Reset ${SCENARIO_LABELS[scen]}`}>
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          {scen === "seller" ? <p className="rounded bg-warn-bg p-2 text-[12px] text-warn">The seller case is read-only: it shows the deal exactly as presented.</p> : null}
          {groups.map((g) => (
            <details key={g.label} open className="group">
              <summary className="cursor-pointer select-none py-1 text-[12px] font-medium uppercase tracking-wide text-ink-3">{g.label}</summary>
              <div className="space-y-2 pt-1">
                {g.items.map((spec) => {
                  const isTerm = tk.has(spec.key);
                  const overridden = isTerm ? Math.abs((s.terms[spec.key] ?? 0) - (c.scenarios.base[spec.key] ?? 0)) > 1e-12 : s.overrides[scen]?.[spec.key] !== undefined && Math.abs(s.overrides[scen]![spec.key] - (authoredVals[spec.key] ?? 0)) > 1e-12;
                  return (
                    <div key={spec.key}>
                      <NumberField spec={spec} value={inputs[spec.key] ?? 0} onChange={(v) => setInput(spec.key, v)} disabled={readOnlyScenario || (isTerm && frozen)} overridden={overridden} onReset={() => resetInput(spec.key)} compact />
                      <div className="flex flex-wrap items-center gap-1 px-1">
                        {spec.status ? <Badge tone={overridden ? "accent" : STATUS_TONE[spec.status]}>{overridden ? "Your change" : STATUS_LABEL[spec.status]}</Badge> : null}
                        {spec.source ? <SourceLink exhibit={spec.source.exhibit} row={spec.source.row} /> : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </details>
          ))}
        </aside>

        <div className="order-1 min-w-0 space-y-4 lg:order-2">
          <TestsStrip result={result} />
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
            {headline.map((m) => (
              <MetricTile key={m.id} m={m} onOpen={() => setDrawer(m)} tone={testTone(m.id)} />
            ))}
          </div>
          {result.warnings.length ? (
            <ul className="space-y-1" aria-label="Warnings">
              {result.warnings.map((w, i) => (
                <li key={i} className="flex items-start gap-2 rounded bg-warn-bg px-2 py-1.5 text-[13px] text-warn">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {w}
                </li>
              ))}
            </ul>
          ) : null}
          <ScheduleView result={result} />
          <details className="rounded-[var(--radius-lg)] border border-border bg-surface p-3">
            <summary className="cursor-pointer text-[13px] font-medium text-ink">All outputs ({others.length}) and checks</summary>
            <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3">
              {others.map((m) => (
                <MetricTile key={m.id} m={m} onOpen={() => setDrawer(m)} />
              ))}
            </div>
            <ul className="mt-3 space-y-1 text-[12px]">
              {result.reconciliations.map((r, i) => (
                <li key={i} className={r.ok ? "text-success" : "text-danger"}>
                  {r.ok ? "✓" : "✗"} {r.label}: {r.detail}
                </li>
              ))}
            </ul>
          </details>
        </div>
      </div>

      <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-3">
        <div className="mb-3 flex flex-wrap items-center gap-1" role="tablist" aria-label="Analysis tools">
          {(
            [
              ["compare", "Compare"],
              ["sensitivity", "Sensitivity"],
              ["solver", "Solver"],
              ["bridge", "What changed"],
              ["tables", "Tables"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tool === id} onClick={() => setTool(id)} className={cn("rounded-[var(--radius-sm)] px-3 py-1.5 text-[13px]", tool === id ? "bg-accent-tint font-medium text-accent" : "text-ink-2 hover:bg-surface-2")}>
              {label}
            </button>
          ))}
          <span className="ml-auto" />
          <Button size="sm" variant="secondary" onClick={() => exportCsv(c.title, SCENARIO_LABELS[scen], inputs, result, c.inputs)}>
            <Download className="h-3.5 w-3.5" /> CSV
          </Button>
        </div>
        {tool === "compare" ? <CompareTool scen={scen} result={result} downsideLocked={downsideLocked} /> : null}
        {tool === "sensitivity" ? <SensitivityTool inputs={inputs} onApply={(k1, v1, k2, v2) => { setInput(k1, v1); setInput(k2, v2); }} disabled={readOnlyScenario} frozen={frozen} /> : null}
        {tool === "solver" ? <SolverTool inputs={inputs} onApply={(k, v) => setInput(k, v)} disabled={readOnlyScenario} frozen={frozen} /> : null}
        {tool === "bridge" ? <BridgeTool scen={scen} inputs={inputs} /> : null}
        {tool === "tables" ? <TablesView result={result} /> : null}
      </div>
      <FormulaDrawer m={drawer} onClose={() => setDrawer(null)} specs={c.inputs} />
    </div>
  );
}

function SourceLink({ exhibit, row }: { exhibit: string; row: string }) {
  const { openExhibit, exhibits } = useLab();
  const e = exhibits.find((x) => x.id === exhibit);
  return (
    <button type="button" onClick={() => openExhibit(exhibit, `${exhibit}:${row}`)} className="text-[11px] text-accent hover:underline">
      {e ? e.title : exhibit} ↗
    </button>
  );
}

export function ScheduleView({ result }: { result: EngineResult }) {
  const { api } = useLab();
  const sch = result.schedule;
  const sel = Math.min(api.state.selectedPeriod, Math.max(0, sch.periods.length - 1));
  const data = sch.periods.map((p, i) => {
    const o: Record<string, string | number | null> = { period: p };
    for (const ch of sch.chart) o[ch.key] = sch.rows.find((r) => r.key === ch.key)?.values[i] ?? null;
    return o;
  });
  const setSel = (i: number) => {
    if (!api.readonly) api.setState((st) => ({ ...st, selectedPeriod: i }));
  };
  if (!sch.periods.length) return null;
  return (
    <div className="space-y-3 rounded-[var(--radius-lg)] border border-border bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-ink">Schedule</p>
        <label className="flex items-center gap-2 text-[12px] text-ink-2">
          Period
          <select value={sel} onChange={(e) => setSel(Number(e.target.value))} className="h-8 rounded border border-border-strong bg-surface px-2 text-[13px] text-ink">
            {sch.periods.map((p, i) => (
              <option key={i} value={i}>
                {p}
              </option>
            ))}
          </select>
        </label>
      </div>
      {sch.chart.length ? (
        <div className="h-56 w-full" role="img" aria-label={`Chart of ${sch.chart.map((x) => x.label).join(", ")} by period`}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} onClick={(e) => { const i = (e as { activeTooltipIndex?: number } | null)?.activeTooltipIndex; if (typeof i === "number") setSel(i); }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--divider)" />
              <XAxis dataKey="period" tick={{ fill: "var(--ink-3)", fontSize: 11 }} />
              <YAxis tick={{ fill: "var(--ink-3)", fontSize: 11 }} width={44} />
              <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12 }} labelStyle={{ color: "var(--ink)" }} formatter={(v: number) => (typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : v)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <ReferenceLine x={sch.periods[sel]} stroke="var(--ink-3)" strokeDasharray="4 4" />
              {sch.chart.map((ch, i) => (ch.type === "bar" ? <Bar key={ch.key} dataKey={ch.key} name={ch.label} fill={SERIES_COLORS[i % SERIES_COLORS.length]} radius={[3, 3, 0, 0]} /> : <Line key={ch.key} dataKey={ch.key} name={ch.label} stroke={SERIES_COLORS[i % SERIES_COLORS.length]} strokeWidth={2} dot={{ r: 2 }} />))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-[12px]">
          <thead>
            <tr className="text-ink-3">
              <th className="sticky left-0 bg-surface px-2 py-1 text-left font-medium">Line item</th>
              {sch.periods.map((p, i) => (
                <th key={i} className={cn("px-2 py-1 text-right font-medium", i === sel && "bg-accent-tint text-accent")}>
                  <button type="button" onClick={() => setSel(i)} className="hover:underline">
                    {p}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sch.rows.map((r) => (
              <tr key={r.key} className={cn("border-t border-divider", r.emphasis && "font-semibold")}>
                <td className="sticky left-0 bg-surface px-2 py-1 text-ink" style={{ paddingLeft: 8 + (r.indent ?? 0) * 12 }}>
                  {r.label}
                </td>
                {r.values.map((v, i) => (
                  <td key={i} className={cn("px-2 py-1 text-right tabular-nums", v !== null && v < 0 ? "text-danger" : "text-ink", i === sel && "bg-accent-tint/60")}>
                    {v === null ? "—" : fmt(v, r.unit).replace("$", "").replace("M", "")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CompareTool({ scen, result, downsideLocked }: { scen: ScenarioId; result: EngineResult; downsideLocked: boolean }) {
  const { c, api } = useLab();
  const opts = scenarioOptions(downsideLocked, Boolean(api.state.event)).filter((o) => !o.locked);
  const other = (api.state.compare.find((x) => x !== scen && opts.some((o) => o.id === x)) ?? opts.find((o) => o.id !== scen)?.id ?? "base") as ScenarioId;
  const b = useScenarioResult(other);
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-[13px] text-ink-2">
        {SCENARIO_LABELS[scen]} vs
        <select value={other} onChange={(e) => api.setState((st) => ({ ...st, compare: [scen, e.target.value as ScenarioId] }))} className="h-8 rounded border border-border-strong bg-surface px-2 text-[13px] text-ink">
          {opts
            .filter((o) => o.id !== scen)
            .map((o) => (
              <option key={o.id} value={o.id}>
                {SCENARIO_LABELS[o.id]}
              </option>
            ))}
        </select>
      </label>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-[13px]">
          <thead className="text-left text-ink-3">
            <tr>
              <th className="py-1 font-medium">Output</th>
              <th className="py-1 text-right font-medium">{SCENARIO_LABELS[scen]}</th>
              <th className="py-1 text-right font-medium">{SCENARIO_LABELS[other]}</th>
              <th className="py-1 text-right font-medium">Difference</th>
            </tr>
          </thead>
          <tbody>
            {result.metrics
              .filter((m) => m.text === undefined)
              .map((m) => {
                const v2 = metricValue(b.result, m.id);
                const d = m.value !== null && v2 !== null ? m.value - v2 : null;
                return (
                  <tr key={m.id} className={cn("border-t border-divider", c.headline.includes(m.id) && "font-medium")}>
                    <td className="py-1 text-ink">{m.label}</td>
                    <td className="py-1 text-right tabular-nums">{fmt(m.value, m.unit)}</td>
                    <td className="py-1 text-right tabular-nums">{fmt(v2, m.unit)}</td>
                    <td className={cn("py-1 text-right tabular-nums", d !== null && d < 0 ? "text-danger" : "text-ink-2")}>{d === null ? "n/a" : `${d >= 0 ? "+" : "−"}${fmt(Math.abs(d), m.unit)}`}</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      <TestsStrip result={b.result} />
    </div>
  );
}

function SensitivityTool({ inputs, onApply, disabled, frozen }: { inputs: Inputs; onApply: (k1: string, v1: number, k2: string, v2: number) => void; disabled: boolean; frozen: boolean }) {
  const { c } = useLab();
  const sens = c.sensitivity;
  const specX = c.inputs.find((i) => i.key === sens.x.key)!;
  const specY = c.inputs.find((i) => i.key === sens.y.key)!;
  const metric = c.inputs && findMetric(compute(c, inputs), sens.metric);
  const grid = useMemo(() => sensitivity(c, inputs, sens.x.key, sens.x.values, sens.y.key, sens.y.values, sens.metric), [c, inputs, sens]);
  const [pending, setPending] = useState<{ x: number; y: number } | null>(null);
  const tk = termKeys(c);
  const blocked = disabled || (frozen && (tk.has(sens.x.key) || tk.has(sens.y.key)));
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-ink-2">
        {metric?.label} for each {specX.label.toLowerCase()} (across) and {specY.label.toLowerCase()} (down). Green cells pass every mandate test. Your current point is outlined. Click a cell to preview applying it.
      </p>
      <div className="overflow-x-auto">
        <table className="text-[12px]">
          <thead>
            <tr>
              <th className="px-2 py-1 text-left text-ink-3">
                {unitLabel(specY.unit)} ↓ / {unitLabel(specX.unit)} →
              </th>
              {grid.xs.map((x) => (
                <th key={x} className="px-2 py-1 text-right font-medium text-ink-2">
                  {fmt(x, specX.unit, specX.unit === "pct" ? 2 : 0)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.ys.map((y, yi) => (
              <tr key={y}>
                <th className="px-2 py-1 text-right font-medium text-ink-2">{fmt(y, specY.unit, specY.unit === "pct" ? 2 : 0)}</th>
                {grid.cells[yi].map((cell, xi) => {
                  const x = grid.xs[xi];
                  const current = Math.abs(inputs[sens.x.key] - x) < 1e-9 && Math.abs(inputs[sens.y.key] - y) < 1e-9;
                  const isPending = pending?.x === x && pending?.y === y;
                  return (
                    <td key={x} className="p-0.5">
                      <button
                        type="button"
                        onClick={() => setPending({ x, y })}
                        disabled={blocked}
                        aria-label={`${specX.label} ${fmt(x, specX.unit)}, ${specY.label} ${fmt(y, specY.unit)}: ${fmt(cell.value, metric?.unit ?? "x")}, ${cell.pass ? "passes" : "fails"}`}
                        className={cn("w-16 rounded px-1.5 py-1 text-right tabular-nums", cell.pass ? "bg-success-bg text-success" : "bg-danger-bg text-danger", current && "ring-2 ring-ink", isPending && "ring-2 ring-accent")}
                      >
                        {fmt(cell.value, metric?.unit ?? "x")}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pending ? (
        <div className="flex flex-wrap items-center gap-2 rounded bg-accent-tint p-2 text-[13px] text-ink">
          Apply {specX.label} = {fmt(pending.x, specX.unit)} and {specY.label} = {fmt(pending.y, specY.unit)}?
          <Button size="sm" variant="primary" onClick={() => { onApply(sens.x.key, pending.x, sens.y.key, pending.y); setPending(null); }}>
            Apply
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setPending(null)}>
            Cancel
          </Button>
        </div>
      ) : null}
      {blocked && !disabled ? <p className="text-[12px] text-ink-3">Terms are frozen, so the grid is view-only.</p> : null}
    </div>
  );
}

function SolverTool({ inputs, onApply, disabled, frozen }: { inputs: Inputs; onApply: (k: string, v: number) => void; disabled: boolean; frozen: boolean }) {
  const { c } = useLab();
  const [res, setRes] = useState<{ id: string; r: SolveResult } | null>(null);
  const tk = termKeys(c);
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-ink-2">Each solver moves one input, holds everything else at the current scenario, and finds the edge where a mandate test starts to fail.</p>
      <div className="flex flex-wrap gap-2">
        {c.solvers.map((sv) => (
          <Button key={sv.id} size="sm" variant="secondary" onClick={() => setRes({ id: sv.id, r: solve(c, inputs, sv.input, sv.direction, sv.range, sv.tests) })}>
            {sv.label}
          </Button>
        ))}
      </div>
      {res
        ? (() => {
            const sv = c.solvers.find((x) => x.id === res.id)!;
            const spec = c.inputs.find((i) => i.key === sv.input)!;
            const r = res.r;
            const canApply = !disabled && !(frozen && tk.has(sv.input)) && (r.status === "solved" || r.status === "nonmonotonic");
            return (
              <div className="space-y-2 rounded-[var(--radius)] border border-border p-3 text-[13px]" aria-live="polite">
                <p className="font-medium text-ink">{sv.label}</p>
                {r.status === "infeasible" ? <p className="text-danger">{r.message}</p> : null}
                {r.status === "unbounded" ? <p className="text-warn">{r.message}</p> : null}
                {r.status === "solved" || r.status === "nonmonotonic" ? (
                  <>
                    <p className="text-lg font-semibold tabular-nums text-ink">
                      {spec.label}: {fmt(r.value, spec.unit, 2)}
                    </p>
                    {r.status === "nonmonotonic" ? <p className="text-warn">{r.message}</p> : null}
                    <p className="text-ink-2">
                      Binding test just past the edge: <span className="font-medium">{r.binding ?? "n/a"}</span>
                      {r.failing !== null ? ` (fails at ${fmt(r.failing, spec.unit, 2)})` : ""}.
                    </p>
                    <p className="text-[12px] text-ink-3">Current value: {fmt(inputs[sv.input], spec.unit, 2)}. Search range {fmt(sv.range[0], spec.unit, 2)} to {fmt(sv.range[1], spec.unit, 2)}.</p>
                  </>
                ) : null}
                {canApply ? (
                  <Button size="sm" variant="primary" onClick={() => onApply(sv.input, snapToStep((r as { value: number }).value, spec.step, sv.direction))}>
                    Apply (rounded to a passing {fmt(spec.step, spec.unit, spec.unit === "pct" ? 2 : 1)} step)
                  </Button>
                ) : null}
              </div>
            );
          })()
        : null}
    </div>
  );
}

function BridgeTool({ scen, inputs }: { scen: ScenarioId; inputs: Inputs }) {
  const { c, api } = useLab();
  const snaps = api.state.snapshots;
  const [label, setLabel] = useState("");
  const [a, setA] = useState<string>(snaps[0]?.id ?? "");
  const [b, setB] = useState<string>("current");
  const [metricId, setMetric] = useState(c.headline[0]);
  const metricList = compute(c, inputs).metrics.filter((m) => m.text === undefined);
  function snapshot() {
    const id = `s${Date.now().toString(36)}`;
    const ins: Record<string, Inputs> = {};
    for (const sc of ["base", "downside", "upside", "custom"] as ScenarioId[]) ins[sc] = effectiveInputs(c, api.state, sc, api.state.event);
    if (api.state.event) ins.event = effectiveInputs(c, api.state, "event", api.state.event);
    api.setState((st) => ({ ...st, snapshots: [...st.snapshots.slice(-11), { id, label: label.trim() || `Snapshot ${st.snapshots.length + 1}`, at: new Date().toISOString(), terms: { ...st.terms }, inputs: ins }] }));
    setLabel("");
    if (!a) setA(id);
  }
  const pick = (id: string): Inputs | null => (id === "current" ? inputs : (() => { const sn = snaps.find((x) => x.id === id); return sn ? snapshotInputs(c, sn, scen) : null; })());
  const ia = pick(a);
  const ib = pick(b);
  const br = ia && ib ? bridge(c, ia, ib, metricId) : null;
  const unit = metricList.find((m) => m.id === metricId)?.unit ?? "x";
  return (
    <div className="space-y-3 text-[13px]">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Snapshot label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label (e.g. Before resizing)" className="h-8 w-56 rounded border border-border-strong bg-surface px-2 text-[13px]" />
        <Button size="sm" variant="secondary" onClick={snapshot} disabled={api.readonly}>
          <Camera className="h-3.5 w-3.5" /> Save snapshot
        </Button>
        <span className="text-[12px] text-ink-3">{snaps.length} saved</span>
      </div>
      {snaps.length ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            From
            <select aria-label="From snapshot" value={a} onChange={(e) => setA(e.target.value)} className="h-8 rounded border border-border-strong bg-surface px-2">
              <option value="">Choose…</option>
              {snaps.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            to
            <select aria-label="To snapshot" value={b} onChange={(e) => setB(e.target.value)} className="h-8 rounded border border-border-strong bg-surface px-2">
              <option value="current">Current model</option>
              {snaps.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            on
            <select aria-label="Metric" value={metricId} onChange={(e) => setMetric(e.target.value)} className="h-8 rounded border border-border-strong bg-surface px-2">
              {metricList.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <span className="text-ink-3">({SCENARIO_LABELS[scen]})</span>
          </div>
          {br ? (
            <table className="w-full max-w-2xl">
              <thead className="text-left text-ink-3">
                <tr>
                  <th className="py-1 font-medium">Change</th>
                  <th className="py-1 text-right font-medium">Step effect</th>
                  <th className="py-1 text-right font-medium">Alone</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-divider">
                  <td className="py-1">Start</td>
                  <td className="py-1 text-right tabular-nums">{fmt(br.start, unit)}</td>
                  <td />
                </tr>
                {br.steps.map((st) => {
                  const spec = c.inputs.find((i) => i.key === st.key)!;
                  return (
                    <tr key={st.key} className="border-t border-divider">
                      <td className="py-1">
                        {st.label}: {fmt(st.from, spec.unit)} → {fmt(st.to, spec.unit)}
                      </td>
                      <td className="py-1 text-right tabular-nums">{st.delta === null ? "n/a" : `${st.delta >= 0 ? "+" : "−"}${fmt(Math.abs(st.delta), unit)}`}</td>
                      <td className="py-1 text-right tabular-nums text-ink-3">{st.isolated === null ? "n/a" : `${st.isolated >= 0 ? "+" : "−"}${fmt(Math.abs(st.isolated), unit)}`}</td>
                    </tr>
                  );
                })}
                <tr className="border-t border-divider font-semibold">
                  <td className="py-1">End</td>
                  <td className="py-1 text-right tabular-nums">{fmt(br.end, unit)}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          ) : (
            <p className="text-ink-3">Pick two points to bridge.</p>
          )}
          {br ? (
            <p className="text-[12px] text-ink-3">
              Steps apply changes in order (terms first, then operating) and add up to the total{br.reconciles ? " exactly" : ""}. &ldquo;Alone&rdquo; is each change on its own; interaction effect {br.interaction === null ? "n/a" : fmt(br.interaction, unit)}.
              {br.steps.length === 0 ? " Nothing changed between these two points." : ""}
            </p>
          ) : null}
        </>
      ) : (
        <p className="text-ink-3">Save a snapshot before you change things, then bridge to see which change moved the answer.</p>
      )}
    </div>
  );
}

function TablesView({ result }: { result: EngineResult }) {
  if (!result.tables?.length) return <p className="text-[13px] text-ink-3">This model has no extra tables.</p>;
  return (
    <div className="space-y-4">
      {result.tables.map((t) => (
        <div key={t.id} className="overflow-x-auto">
          <p className="mb-1 text-[13px] font-medium text-ink">{t.title}</p>
          <table className="w-full min-w-[360px] text-[12px]">
            <thead className="text-ink-3">
              <tr>
                {t.columns.map((col, i) => (
                  <th key={i} className={cn("px-2 py-1 font-medium", i ? "text-right" : "text-left")}>
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.rows.map((r, ri) => (
                <tr key={ri} className="border-t border-divider">
                  {r.map((v, i) => (
                    <td key={i} className={cn("px-2 py-1", i ? "text-right tabular-nums" : "text-ink")}>
                      {typeof v === "number" ? fmt(v, t.units?.[i] ?? "usd_m") : v ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

/** Rounds a solved edge to the input's step on the passing side (down for a maximum, up for a minimum). */
function snapToStep(v: number, step: number, direction: "max" | "min") {
  const k = v / step;
  const n = direction === "max" ? Math.floor(k + 1e-9) : Math.ceil(k - 1e-9);
  return Math.round(n * step * 1e8) / 1e8;
}

function csvCell(v: unknown) {
  const s = v === null || v === undefined ? "" : String(v);
  // Neutralise spreadsheet formula injection and quote.
  const safe = /^[=+\-@]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function exportCsv(title: string, scenario: string, inputs: Inputs, r: EngineResult, specs: InputSpec[]) {
  const lines: string[] = [];
  lines.push([title, scenario, "Raw values (percent as decimals, $ in millions)"].map(csvCell).join(","));
  lines.push("");
  lines.push(["Input", "Value", "Unit"].map(csvCell).join(","));
  for (const s of specs) lines.push([s.label, inputs[s.key], s.unit].map(csvCell).join(","));
  lines.push("");
  lines.push(["Output", "Value", "Unit", "Timing", "Formula"].map(csvCell).join(","));
  for (const m of r.metrics) lines.push([m.label, m.text ?? m.value, m.unit, m.timing, m.formula].map(csvCell).join(","));
  lines.push("");
  lines.push(["Line item", ...r.schedule.periods].map(csvCell).join(","));
  for (const row of r.schedule.rows) lines.push([row.label, ...row.values].map(csvCell).join(","));
  const blob = new Blob([lines.join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${scenario.toLowerCase().replace(/\s+/g, "-")}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
