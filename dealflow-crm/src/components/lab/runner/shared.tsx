"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { Pin, PinOff, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { fmt, fromDisplayInput, toDisplayInput, unitLabel } from "@/lib/lab/format";
import type { Exhibit, InputSpec, LabCase, Metric, Mode, Unit } from "@/lib/lab/types";
import type { AttemptApi } from "./use-attempt";

export type LabCtx = { c: LabCase; api: AttemptApi; mode: Mode; attemptId: string; openExhibit: (exhibitId: string, rowId?: string) => void; exhibits: Exhibit[]; openDeck: (page?: number) => void };
export const LabContext = createContext<LabCtx | null>(null);
export function useLab() {
  const v = useContext(LabContext);
  if (!v) throw new Error("LabContext missing");
  return v;
}

export const STATUS_TONE: Record<string, "neutral" | "accent" | "warn" | "info" | "success" | "danger"> = {
  reported: "info",
  management: "warn",
  student: "accent",
  calculated: "neutral",
  contract: "success",
  seller: "danger",
};
export const STATUS_LABEL: Record<string, string> = {
  reported: "Reported",
  management: "Management",
  student: "Your assumption",
  calculated: "Calculated",
  contract: "Contract",
  seller: "Seller",
};

export function pinId(exhibitId: string, rowId: string) {
  return `${exhibitId}:${rowId}`;
}

/** Human label for a pinned row id ("customers:fn0" → "Customer schedule · footnote 1"). */
export function pinLabel(exhibits: Exhibit[], id: string) {
  const [ex, row] = id.split(":");
  const e = exhibits.find((x) => x.id === ex);
  if (!e) return id;
  if (/^fn\d+$/.test(row)) return `${e.title} · footnote ${Number(row.slice(2)) + 1}`;
  const r = e.rows.find((x) => x.id === row);
  return `${e.title} · ${r ? String(r.cells[0] ?? row) : row}`;
}

function cellText(v: string | number | null) {
  if (v === null) return "—";
  if (typeof v === "number") return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return v;
}

/** An exhibit as a dated source document. Rows and footnotes can be pinned as evidence. */
export function ExhibitTable({ e, pins, onPin, highlight, readonly }: { e: Exhibit; pins: string[]; onPin?: (id: string) => void; highlight?: string | null; readonly?: boolean }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-ink">{e.title}</h3>
        <p className="text-[12px] text-ink-3">
          {e.source} · {e.date} · {e.unit}
        </p>
      </div>
      {e.intro ? <p className="text-[13px] text-ink-2">{e.intro}</p> : null}
      <div className="overflow-x-auto rounded-[var(--radius)] border border-border">
        <table className="w-full min-w-[420px] text-[13px]">
          <thead className="bg-surface-2 text-left text-ink-3">
            <tr>
              {onPin ? <th className="w-9 px-2 py-1.5" aria-label="Pin" /> : null}
              {e.columns.map((col, i) => (
                <th key={i} className={cn("px-2 py-1.5 font-medium", i > 0 && "text-right")}>
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {e.rows.map((r) => {
              const id = pinId(e.id, r.id);
              const pinned = pins.includes(id);
              return (
                <tr key={r.id} id={`row-${id}`} className={cn("border-t border-divider", r.emphasis && "font-semibold", highlight === id && "bg-[var(--cell-answer)]", pinned && "bg-accent-tint")}>
                  {onPin ? (
                    <td className="px-2 py-1">
                      <button
                        type="button"
                        disabled={readonly}
                        onClick={() => onPin(id)}
                        aria-pressed={pinned}
                        aria-label={pinned ? `Unpin ${String(r.cells[0])}` : `Pin ${String(r.cells[0])} as evidence`}
                        className="rounded p-1 text-ink-3 hover:bg-surface-2 hover:text-accent disabled:opacity-40"
                      >
                        {pinned ? <PinOff className="h-3.5 w-3.5 text-accent" /> : <Pin className="h-3.5 w-3.5" />}
                      </button>
                    </td>
                  ) : null}
                  {r.cells.map((v, i) => (
                    <td key={i} className={cn("px-2 py-1.5 text-ink", i > 0 && "text-right tabular-nums")}>
                      {cellText(v)}
                      {i === 0 && r.status ? (
                        <span className="ml-2 align-middle">
                          <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                        </span>
                      ) : null}
                      {i === 0 && r.note ? <span className="block text-[12px] font-normal text-ink-3">{r.note}</span> : null}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {e.footnotes?.length ? (
        <ol className="space-y-1 text-[12px] text-ink-2">
          {e.footnotes.map((f, i) => {
            const id = pinId(e.id, `fn${i}`);
            const pinned = pins.includes(id);
            return (
              <li key={i} id={`row-${id}`} className={cn("flex items-start gap-2 rounded px-1 py-0.5", highlight === id && "bg-[var(--cell-answer)]", pinned && "bg-accent-tint")}>
                {onPin ? (
                  <button type="button" disabled={readonly} onClick={() => onPin(id)} aria-pressed={pinned} aria-label={pinned ? `Unpin footnote ${i + 1}` : `Pin footnote ${i + 1} as evidence`} className="mt-0.5 rounded p-0.5 text-ink-3 hover:text-accent disabled:opacity-40">
                    {pinned ? <PinOff className="h-3.5 w-3.5 text-accent" /> : <Pin className="h-3.5 w-3.5" />}
                  </button>
                ) : null}
                <span>
                  <sup className="mr-1">{i + 1}</sup>
                  {f}
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}

/** Number entry in display units (9 for 9%), committing on blur or Enter, with a slider. */
export function NumberField({ spec, value, onChange, disabled, overridden, onReset, compact }: { spec: InputSpec; value: number; onChange: (v: number) => void; disabled?: boolean; overridden?: boolean; onReset?: () => void; compact?: boolean }) {
  const display = toDisplayInput(value, spec.unit);
  const [text, setText] = useState(String(round6(display)));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(String(round6(display)));
  }, [display, focused]);
  const commit = () => {
    const v = Number(text.replace(/[,$%x\s]/g, ""));
    if (!Number.isFinite(v)) {
      setText(String(round6(display)));
      return;
    }
    const raw = fromDisplayInput(v, spec.unit);
    const clamped = Math.min(spec.max, Math.max(spec.min, raw));
    onChange(clamped);
    setText(String(round6(toDisplayInput(clamped, spec.unit))));
  };
  const id = `in-${spec.key}`;
  if (spec.options) {
    return (
      <div className="space-y-1">
        <label htmlFor={id} className="text-[13px] text-ink-2">
          {spec.label}
        </label>
        <select id={id} disabled={disabled} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-9 w-full rounded-[var(--radius)] border border-border-strong bg-surface px-2 text-sm text-ink">
          {spec.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {spec.help && !compact ? <p className="text-[12px] text-ink-3">{spec.help}</p> : null}
      </div>
    );
  }
  return (
    <div className={cn("space-y-1 rounded-[var(--radius)] px-1 py-1", overridden && "bg-accent-tint/60")}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] text-ink-2">
          {spec.label}
          {spec.period ? <span className="text-ink-3"> · {spec.period}</span> : null}
        </label>
        <div className="flex items-center gap-1">
          {overridden && onReset ? (
            <button type="button" onClick={onReset} disabled={disabled} className="rounded p-1 text-ink-3 hover:text-accent" aria-label={`Reset ${spec.label}`} title="Reset to the scenario value">
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <input
            id={id}
            inputMode="decimal"
            disabled={disabled}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              commit();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
            className="h-8 w-24 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2 text-right text-sm tabular-nums text-ink disabled:opacity-60"
          />
          <span className="w-10 text-[12px] text-ink-3">{unitLabel(spec.unit)}</span>
        </div>
      </div>
      {spec.max > spec.min ? (
        <input
          type="range"
          aria-label={`${spec.label} slider`}
          min={spec.min}
          max={spec.max}
          step={spec.step}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full accent-[var(--accent)]"
        />
      ) : null}
      {spec.help && !compact ? <p className="text-[12px] text-ink-3">{spec.help}</p> : null}
    </div>
  );
}

function round6(v: number) {
  return Math.round(v * 1e6) / 1e6;
}

export function MetricTile({ m, onOpen, compareTo, tone }: { m: Metric; onOpen?: () => void; compareTo?: number | null; tone?: "pass" | "fail" | null }) {
  const delta = compareTo !== undefined && compareTo !== null && m.value !== null ? m.value - compareTo : null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex min-h-[84px] flex-col justify-between rounded-[var(--radius)] border bg-surface p-3 text-left transition-colors hover:border-border-strong",
        tone === "fail" ? "border-danger/50" : tone === "pass" ? "border-success/40" : "border-border",
      )}
      aria-label={`${m.label}: ${m.text ?? fmt(m.value, m.unit)}. Show formula.`}
    >
      <span className="text-[12px] text-ink-3">
        {m.label} · {m.timing}
      </span>
      <span className="text-lg font-semibold tabular-nums text-ink">{m.text ?? (m.value === null ? <span className="text-[13px] font-normal text-ink-3">{m.unavailable ?? "n/a"}</span> : fmt(m.value, m.unit))}</span>
      {delta !== null && Math.abs(delta) > 1e-9 ? (
        <span className={cn("text-[12px] tabular-nums", delta > 0 ? "text-success" : "text-danger")}>
          {delta > 0 ? "+" : "−"}
          {fmt(Math.abs(delta), m.unit)} vs compare
        </span>
      ) : null}
    </button>
  );
}

/** Formula, substituted values, interpretation and the common mistake behind one output. */
export function FormulaDrawer({ m, onClose, specs }: { m: Metric | null; onClose: () => void; specs: InputSpec[] }) {
  const { openExhibit } = useLab();
  return (
    <Modal open={Boolean(m)} title={m ? m.label : ""} onClose={onClose}>
      {m ? (
        <div className="space-y-3 text-sm">
          <p className="text-2xl font-semibold tabular-nums text-ink">{m.text ?? (m.value === null ? m.unavailable ?? "n/a" : fmt(m.value, m.unit))}</p>
          <p className="text-[12px] text-ink-3">{m.timing}</p>
          <div>
            <p className="text-[12px] font-medium uppercase tracking-wide text-ink-3">Formula</p>
            <p className="font-mono text-[13px] text-ink">{m.formula}</p>
          </div>
          <div>
            <p className="text-[12px] font-medium uppercase tracking-wide text-ink-3">With your numbers</p>
            <p className="font-mono text-[13px] text-ink">{m.substituted}</p>
          </div>
          {m.unavailable && m.value === null ? <p className="rounded bg-warn-bg p-2 text-[13px] text-warn">{m.unavailable}</p> : null}
          <div>
            <p className="text-[12px] font-medium uppercase tracking-wide text-ink-3">What it means</p>
            <p className="text-ink-2">{m.interpretation}</p>
          </div>
          <div>
            <p className="text-[12px] font-medium uppercase tracking-wide text-ink-3">Common mistake</p>
            <p className="text-ink-2">{m.mistake}</p>
          </div>
          {m.inputs?.length ? (
            <div className="flex flex-wrap gap-1.5">
              {m.inputs.map((k) => {
                const s = specs.find((x) => x.key === k);
                if (!s) return null;
                return s.source ? (
                  <button key={k} type="button" onClick={() => openExhibit(s.source!.exhibit, pinId(s.source!.exhibit, s.source!.row))} className="rounded-full border border-border px-2 py-0.5 text-[12px] text-accent hover:bg-accent-tint">
                    {s.label} → source
                  </button>
                ) : (
                  <span key={k} className="rounded-full border border-border px-2 py-0.5 text-[12px] text-ink-2">
                    {s.label}
                  </span>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

export function unitHint(u?: Unit) {
  if (!u) return "";
  if (u === "pct") return "Enter a percent, e.g. 9.5 for 9.5%";
  if (u === "x") return "Enter a multiple, e.g. 4.25";
  if (u === "usd_m") return "Enter $ millions, e.g. 12.5";
  if (u === "cents") return "Enter cents per dollar, e.g. 66.7";
  if (u === "bps") return "Enter basis points";
  return "";
}
