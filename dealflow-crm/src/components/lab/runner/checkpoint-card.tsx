"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, CircleDashed, Lightbulb, Lock, Sigma, XCircle } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { evalFormula } from "@/lib/lab/formula";
import { fmt, fromDisplayInput } from "@/lib/lab/format";
import type { Checkpoint } from "@/lib/lab/types";
import { pinLabel, unitHint, useLab } from "./shared";

const CODE_LABEL: Record<string, string> = { correct: "Correct", rounding: "Rounding", sign: "Sign error", unit: "Unit error", period: "Wrong period", stale: "Stale input", wrong: "Not yet", follow_through: "Follow-through" };
const CATEGORY_LABEL: Record<string, string> = { read: "Read", calculate: "Calculate", forecast: "Forecast", risk: "Risk", terms: "Terms", defend: "Defend" };

export function CheckpointCard({ cp, index }: { cp: Checkpoint; index?: number }) {
  const { api, mode, exhibits, c } = useLab();
  const chk = api.grading.checks[cp.id];
  const hintLevel = api.grading.hints[cp.id] ?? 0;
  const hints = api.unlocked.hints[cp.id] ?? [];
  const worked = api.unlocked.worked[cp.id];
  const drill = api.unlocked.drills[cp.id];
  const [value, setValue] = useState("");
  const [useFormula, setUseFormula] = useState(false);
  const [formula, setFormula] = useState("");
  const [choice, setChoice] = useState<string[]>([]);
  const [evidence, setEvidence] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [rubric, setRubric] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const interview = mode === "interview";
  const done = Boolean(chk?.correct) || Boolean(chk?.revealed) || (cp.kind === "prediction" && Boolean(chk));
  const locked = api.readonly;

  const vars = useMemo(() => Object.fromEntries((cp.vars ?? []).map((v) => [v.id, v.value])), [cp.vars]);
  const preview = useMemo(() => (useFormula && formula.trim() ? evalFormula(formula, vars) : null), [useFormula, formula, vars]);

  async function submit() {
    setError(null);
    let answer: Record<string, unknown> = {};
    if (cp.kind === "numeric" || cp.kind === "prediction") {
      if (useFormula && cp.kind === "numeric") {
        if (!preview || !preview.ok) return setError(preview && !preview.ok ? preview.error : "Build a formula first.");
        answer = { formula };
      } else {
        const v = Number(value.replace(/[,$%x\s]/g, ""));
        if (!value.trim() || !Number.isFinite(v)) return setError("Enter a number.");
        answer = { value: fromDisplayInput(v, cp.unit ?? "usd_m") };
      }
    } else if (cp.kind === "choice") {
      if (!choice.length) return setError("Pick an option.");
      answer = { choice };
    } else if (cp.kind === "evidence") {
      if (!evidence.length) return setError("Select at least one pinned row.");
      answer = { evidence };
    } else if (cp.kind === "text") {
      if (text.trim().length < 20) return setError("Write at least a sentence or two.");
      answer = { text, rubric };
    }
    setBusy(true);
    const r = await api.act({ type: "check", checkpointId: cp.id, answer });
    setBusy(false);
    if (r.error) setError(r.error);
  }

  async function hint() {
    setBusy(true);
    const r = await api.act({ type: "hint", checkpointId: cp.id });
    setBusy(false);
    if (r.error) toast.error(r.error);
  }

  async function reveal() {
    if (!window.confirm("Reveal the worked answer? This checkpoint will earn no points.")) return;
    setBusy(true);
    const r = await api.act({ type: "reveal", checkpointId: cp.id });
    setBusy(false);
    if (r.error) toast.error(r.error);
  }

  const pins = api.state.pins.filter((p) => !cp.exhibits || cp.exhibits.includes(p.split(":")[0]));

  return (
    <section id={`cp-${cp.id}`} aria-labelledby={`cp-${cp.id}-title`} className={cn("rounded-[var(--radius-lg)] border bg-surface p-4", done ? (chk?.correct && !chk.revealed ? "border-success/40" : "border-border") : "border-border")}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {done ? chk?.correct && !chk.revealed ? <CheckCircle2 className="h-4 w-4 text-success" aria-hidden /> : <CircleDashed className="h-4 w-4 text-ink-3" aria-hidden /> : <CircleDashed className="h-4 w-4 text-ink-3" aria-hidden />}
        <span className="text-[12px] font-medium uppercase tracking-wide text-ink-3">
          {index !== undefined ? `Checkpoint ${index + 1} · ` : ""}
          {CATEGORY_LABEL[cp.category]} · {cp.points} pts
        </span>
        <Badge tone="neutral">{cp.skill}</Badge>
        {chk ? <Badge tone={chk.correct && !chk.revealed ? "success" : chk.revealed ? "warn" : "danger"}>{chk.revealed ? "Revealed" : CODE_LABEL[chk.code] ?? chk.code}</Badge> : null}
        {chk && cp.kind !== "text" && cp.kind !== "prediction" ? <span className="text-[12px] text-ink-3">{chk.tries} {chk.tries === 1 ? "try" : "tries"}</span> : null}
      </div>
      <h3 id={`cp-${cp.id}-title`} className="text-[15px] font-medium text-ink">
        {cp.prompt}
      </h3>

      {cp.kind === "terms" ? <p className="mt-2 text-[13px] text-ink-2">Graded when you freeze your terms and submit. Set them on the Terms step.</p> : null}

      {(cp.kind === "numeric" || cp.kind === "prediction") && !done ? (
        <div className="mt-3 space-y-2">
          {cp.kind === "prediction" ? <p className="text-[12px] text-warn">One shot: commit to a number before the model shows you. Partial credit for a reasonable guess.</p> : null}
          {cp.kind === "numeric" && cp.vars?.length ? (
            <div className="flex gap-2 text-[13px]" role="radiogroup" aria-label="Answer method">
              <button type="button" role="radio" aria-checked={!useFormula} onClick={() => setUseFormula(false)} className={cn("rounded-full border px-3 py-1", !useFormula ? "border-accent bg-accent-tint text-accent" : "border-border text-ink-2")}>
                Type a number
              </button>
              <button type="button" role="radio" aria-checked={useFormula} onClick={() => setUseFormula(true)} className={cn("flex items-center gap-1 rounded-full border px-3 py-1", useFormula ? "border-accent bg-accent-tint text-accent" : "border-border text-ink-2")}>
                <Sigma className="h-3.5 w-3.5" /> Build a formula
              </button>
            </div>
          ) : null}
          {useFormula && cp.kind === "numeric" ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {cp.vars!.map((v) => (
                  <button key={v.id} type="button" onClick={() => setFormula((f) => `${f}${f && !/[\s(+\-*/^]$/.test(f) ? " " : ""}[${v.id}]`)} className="rounded-[var(--radius-sm)] border border-border bg-surface-2 px-2 py-1 text-[12px] text-ink hover:border-accent" title={v.source ? `Source: ${pinLabel(exhibits, v.source)}` : undefined}>
                    <span className="font-mono font-semibold">{v.id}</span> {v.label} = {fmt(v.value, v.unit)}
                  </button>
                ))}
                {["+", "−", "×", "÷", "(", ")"].map((op) => (
                  <button key={op} type="button" onClick={() => setFormula((f) => `${f} ${op === "−" ? "-" : op === "×" ? "*" : op === "÷" ? "/" : op} `)} className="w-8 rounded-[var(--radius-sm)] border border-border px-2 py-1 font-mono text-[13px] text-ink hover:border-accent" aria-label={`Insert ${op}`}>
                    {op}
                  </button>
                ))}
              </div>
              <input aria-label="Formula" value={formula} onChange={(e) => setFormula(e.target.value)} placeholder="e.g. [E] - [CI] - [CX]" className="h-9 w-full rounded-[var(--radius)] border border-border-strong bg-surface px-2 font-mono text-sm text-ink" />
              <p className="text-[12px] text-ink-3" aria-live="polite">
                {preview ? (preview.ok ? `= ${fmt(preview.value, cp.unit ?? "usd_m", 4)}` : preview.error) : "Click line items and operators, or type. Only arithmetic is allowed."}
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <input aria-label="Your answer" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} className="h-9 w-40 rounded-[var(--radius)] border border-border-strong bg-surface px-2 text-right text-sm tabular-nums text-ink" />
              <span className="text-[12px] text-ink-3">{unitHint(cp.unit)}</span>
            </div>
          )}
        </div>
      ) : null}

      {cp.kind === "choice" && !done ? (
        <fieldset className="mt-3 space-y-1.5">
          <legend className="sr-only">{cp.prompt}</legend>
          {cp.options?.map((o) => {
            const on = choice.includes(o.id);
            return (
              <label key={o.id} className={cn("flex cursor-pointer items-start gap-2 rounded-[var(--radius)] border px-3 py-2 text-[14px]", on ? "border-accent bg-accent-tint" : "border-border hover:border-border-strong")}>
                <input type={cp.multi ? "checkbox" : "radio"} name={`cp-${cp.id}`} checked={on} onChange={() => setChoice((s) => (cp.multi ? (on ? s.filter((x) => x !== o.id) : [...s, o.id]) : [o.id]))} className="mt-1 accent-[var(--accent)]" />
                <span className="text-ink">{o.label}</span>
              </label>
            );
          })}
        </fieldset>
      ) : null}

      {cp.kind === "evidence" && !done ? (
        <div className="mt-3 space-y-2">
          {pins.length === 0 ? (
            <p className="rounded bg-surface-2 p-2 text-[13px] text-ink-2">Pin rows or footnotes in the deal room ({(cp.exhibits ?? []).map((e) => c.exhibits.find((x) => x.id === e)?.title ?? e).join(", ") || "any exhibit"}) with the pin icon, then select them here.</p>
          ) : (
            pins.map((p) => (
              <label key={p} className="flex items-center gap-2 text-[13px] text-ink">
                <input type="checkbox" checked={evidence.includes(p)} onChange={() => setEvidence((s) => (s.includes(p) ? s.filter((x) => x !== p) : [...s, p]))} className="accent-[var(--accent)]" />
                {pinLabel(exhibits, p)}
              </label>
            ))
          )}
        </div>
      ) : null}

      {cp.kind === "text" && !chk ? (
        <div className="mt-3 space-y-2">
          <textarea aria-label="Your answer" value={text} onChange={(e) => setText(e.target.value)} rows={5} className="w-full rounded-[var(--radius)] border border-border-strong bg-surface p-2 text-sm text-ink" placeholder="Write it the way you'd say it to committee." />
          {cp.rubric?.length ? (
            <fieldset className="space-y-1">
              <legend className="text-[12px] font-medium text-ink-3">Self-assess: tick what your answer does (scored as self-assessed)</legend>
              {cp.rubric.map((r, i) => (
                <label key={i} className="flex items-start gap-2 text-[13px] text-ink-2">
                  <input type="checkbox" checked={rubric.includes(i)} onChange={() => setRubric((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]))} className="mt-0.5 accent-[var(--accent)]" />
                  {r}
                </label>
              ))}
            </fieldset>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-2 text-[13px] text-danger">
          {error}
        </p>
      ) : null}

      {chk ? (
        <div aria-live="polite" className={cn("mt-3 flex items-start gap-2 rounded-[var(--radius)] p-2 text-[13px]", chk.correct && !chk.revealed ? "bg-success-bg text-success" : "bg-surface-2 text-ink-2")}>
          {chk.correct && !chk.revealed ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" />}
          <div>
            <p>{chk.feedback}</p>
            {answerSummary(chk.answer, cp)}
          </div>
        </div>
      ) : null}

      {hints.length ? (
        <ol className="mt-3 space-y-1.5 border-l-2 border-warn/40 pl-3 text-[13px] text-ink-2">
          {hints.map((h, i) => (
            <li key={i}>
              <span className="font-medium text-warn">Hint {i + 1}{i === 2 ? " (full method, caps credit at 50%)" : ""}:</span> {h}
            </li>
          ))}
        </ol>
      ) : null}

      {worked ? (
        <div className="mt-3 rounded-[var(--radius)] border border-border bg-surface-2 p-3 text-[13px] text-ink">
          <p className="mb-1 text-[12px] font-medium uppercase tracking-wide text-ink-3">{cp.kind === "text" ? "Sample answer" : "Worked answer"}</p>
          <p className="whitespace-pre-line">{worked}</p>
        </div>
      ) : null}
      {drill && !chk?.correct ? (
        <p className="mt-2 text-[13px]">
          <Link className="text-accent underline-offset-2 hover:underline" href={`/lab/drills?concept=${drill}`}>
            Practice this with a short drill →
          </Link>
        </p>
      ) : null}

      {!locked && cp.kind !== "terms" ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {!done || (cp.kind === "text" && !chk) ? (
            <Button size="sm" variant="primary" onClick={submit} disabled={busy}>
              {cp.kind === "prediction" ? "Commit prediction" : cp.kind === "text" ? "Save answer" : chk ? "Try again" : "Check"}
            </Button>
          ) : null}
          {!interview && !done && cp.kind !== "prediction" && cp.kind !== "text" && hintLevel < 3 ? (
            <Button size="sm" variant="ghost" onClick={hint} disabled={busy}>
              <Lightbulb className="h-3.5 w-3.5" /> {hintLevel === 0 ? "Hint" : `Hint ${hintLevel + 1} of 3`}
            </Button>
          ) : null}
          {!interview && !done && cp.kind !== "prediction" && cp.kind !== "text" ? (
            <Button size="sm" variant="ghost" onClick={reveal} disabled={busy}>
              Show solution
            </Button>
          ) : null}
          {interview && !done ? (
            <span className="flex items-center gap-1 text-[12px] text-ink-3">
              <Lock className="h-3 w-3" /> Interview mode: no hints. Solutions appear in the debrief.
            </span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function answerSummary(answer: unknown, cp: Checkpoint) {
  const a = answer as { value?: number; formula?: string | null; choice?: string[]; evidence?: string[] } | null;
  if (!a) return null;
  if (typeof a.value === "number") return <p className="text-ink-3">Your answer: {fmt(a.value, cp.unit ?? "usd_m", 4)}{a.formula ? ` from ${a.formula}` : ""}</p>;
  if (a.choice) return <p className="text-ink-3">Your answer: {a.choice.map((x) => cp.options?.find((o) => o.id === x)?.label ?? x).join(", ")}</p>;
  return null;
}
