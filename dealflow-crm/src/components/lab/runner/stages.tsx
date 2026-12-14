"use client";

import { useMemo, useState } from "react";
import { Handshake, Lock, Send, Snowflake } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { fmt } from "@/lib/lab/format";
import { compute, effectiveInputs, findMetric, metricValue, SCENARIO_LABELS } from "@/lib/lab/runtime";
import type { Inputs, Memo, Stage } from "@/lib/lab/types";
import { CheckpointCard } from "./checkpoint-card";
import { ExhibitTable, NumberField, pinLabel, useLab } from "./shared";
import { TestsStrip, useDownsideLocked, useScenarioResult, Workspace } from "./workspace";

function actionLabel(c: { seat: { actions: { id: string; label: string }[] } }, id?: string) {
  return c.seat.actions.find((a) => a.id === id)?.label ?? "—";
}

export function TermsStage({ goTo }: { goTo: (s: Stage) => void }) {
  const { c, api } = useLab();
  const s = api.state;
  const frozen = api.grading.frozen;
  const downsideLocked = useDownsideLocked();
  const base = useScenarioResult("base");
  const down = useScenarioResult(downsideLocked ? "base" : "downside");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  // The latest counter on record (from the scripted counterparty or a classmate's later reply), until dismissed.
  const [dismissed, setDismissed] = useState<string | null>(null);
  const lastNeg = api.grading.negotiation.at(-1);
  const lastCounter: Inputs | null = lastNeg?.outcome === "counter" && lastNeg.counter && dismissed !== lastNeg.at ? lastNeg.counter : null;
  const dismissCounter = () => setDismissed(lastNeg?.at ?? null);
  const specs = c.counterparty.terms.map((k) => c.inputs.find((i) => i.key === k)).filter(Boolean) as typeof c.inputs;
  const cps = c.checkpoints.filter((x) => x.stage === "terms");
  const termsOnly = useMemo(() => Object.fromEntries(Object.entries(s.terms).filter(([k]) => c.inputs.some((i) => i.key === k && i.kind !== "operating"))), [s.terms, c.inputs]);
  const counterResult = useMemo(() => {
    if (!lastCounter) return null;
    const ins = effectiveInputs(c, { ...s, terms: { ...s.terms, ...lastCounter } }, "base");
    return compute(c, ins);
  }, [lastCounter, c, s]);

  async function propose() {
    setBusy(true);
    const r = await api.act({ type: "negotiate", terms: termsOnly });
    setBusy(false);
    if (r.error) return toast.error(r.error);
  }
  async function freeze() {
    if (!s.decision) return toast.error("Choose your decision first.");
    setBusy(true);
    const r = await api.act({ type: "freeze", terms: termsOnly, decision: s.decision });
    setBusy(false);
    setConfirm(false);
    if (r.error) return toast.error(r.error);
    toast.success("Terms frozen. Something just landed in your inbox.");
    goTo("event");
  }
  const neg = api.grading.negotiation;
  const pending = neg.at(-1)?.outcome === "pending";
  return (
    <div className="space-y-4">
      {frozen ? (
        <p className="flex items-center gap-2 rounded-[var(--radius)] border border-info/40 bg-info-bg p-3 text-[13px] text-info">
          <Lock className="h-4 w-4" /> Frozen {new Date(frozen.at).toLocaleString()}: {actionLabel(c, frozen.decision)}. Terms can no longer change; your revision goes on the Event step.
        </p>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[minmax(280px,380px)_1fr]">
        <Card title="Your terms">
          <div className="space-y-2">
            {specs.map((spec) => (
              <NumberField key={spec.key} spec={spec} value={s.terms[spec.key] ?? c.scenarios.base[spec.key]} disabled={Boolean(frozen) || api.readonly} onChange={(v) => api.setState((st) => ({ ...st, terms: { ...st.terms, [spec.key]: v } }))} overridden={Math.abs((s.terms[spec.key] ?? 0) - c.scenarios.base[spec.key]) > 1e-12} onReset={() => api.setState((st) => ({ ...st, terms: { ...st.terms, [spec.key]: c.scenarios.base[spec.key] } }))} />
            ))}
          </div>
          {!frozen && !api.readonly ? (
            <Button className="mt-3 w-full" variant="secondary" onClick={propose} disabled={busy || pending}>
              <Handshake className="h-4 w-4" /> {pending ? `Waiting for ${c.counterparty.name.split(" (")[0]} to reply…` : `Propose to ${c.counterparty.name.split(" (")[0]}`}
            </Button>
          ) : null}
        </Card>
        <div className="space-y-4">
          <Card title="Economics at these terms (Base)">
            <TestsStrip result={base.result} />
            <div className="mt-3 grid grid-cols-2 gap-2 text-[13px] md:grid-cols-3">
              {c.headline.map((id) => {
                const m = findMetric(base.result, id);
                return m ? (
                  <div key={id} className="rounded border border-border p-2">
                    <p className="text-[12px] text-ink-3">{m.label}</p>
                    <p className="font-semibold tabular-nums text-ink">{m.text ?? fmt(m.value, m.unit)}</p>
                  </div>
                ) : null;
              })}
            </div>
          </Card>
          <Card title={downsideLocked ? "Downside (locked until you commit your prediction)" : "Same terms in the Downside"}>{downsideLocked ? <p className="text-[13px] text-ink-3">Commit the prediction checkpoint on the Model step to unlock.</p> : <TestsStrip result={down.result} />}</Card>
        </div>
      </div>

      {neg.length ? (
        <Card title="Negotiation">
          <ol className="space-y-2">
            {neg.map((n, i) => (
              <li key={i} className="rounded border border-border p-2 text-[13px]">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={n.outcome === "accept" ? "success" : n.outcome === "counter" ? "warn" : n.outcome === "pending" ? "info" : "danger"}>{n.outcome === "accept" ? "Accepted" : n.outcome === "counter" ? "Counter" : n.outcome === "pending" ? "Waiting for reply" : "Rejected"}</Badge>
                  <span className="text-ink-3">Round {i + 1}</span>
                </div>
                <p className="mt-1 text-ink">{n.message}</p>
                <p className="text-[12px] text-ink-3">
                  You proposed: {Object.entries(n.terms).filter(([k]) => c.counterparty.terms.includes(k)).map(([k, v]) => { const sp = c.inputs.find((x) => x.key === k)!; return `${sp.label} ${fmt(v, sp.unit)}`; }).join(" · ")}
                </p>
              </li>
            ))}
          </ol>
          {lastCounter && counterResult && !frozen ? (
            <div className="mt-3 space-y-2 rounded bg-warn-bg/60 p-3 text-[13px]">
              <p className="font-medium text-ink">Their counter, before you accept it:</p>
              <ul className="text-ink-2">
                {Object.entries(lastCounter).map(([k, v]) => {
                  const sp = c.inputs.find((x) => x.key === k);
                  return sp ? (
                    <li key={k}>
                      {sp.label}: {fmt(s.terms[k], sp.unit)} → <span className="font-medium text-ink">{fmt(v, sp.unit)}</span>
                    </li>
                  ) : null;
                })}
              </ul>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                {c.headline.map((id) => {
                  const m = findMetric(counterResult, id);
                  const now = metricValue(base.result, id);
                  return m ? (
                    <div key={id} className="rounded border border-border bg-surface p-2">
                      <p className="text-[12px] text-ink-3">{m.label}</p>
                      <p className="tabular-nums text-ink">
                        {fmt(now, m.unit)} → <span className="font-semibold">{fmt(m.value, m.unit)}</span>
                      </p>
                    </div>
                  ) : null;
                })}
              </div>
              <TestsStrip result={counterResult} />
              <div className="flex gap-2">
                <Button size="sm" variant="primary" onClick={() => { api.setState((st) => ({ ...st, terms: { ...st.terms, ...lastCounter } })); dismissCounter(); }}>
                  Accept counter into my terms
                </Button>
                <Button size="sm" variant="ghost" onClick={() => dismissCounter()}>
                  Keep mine
                </Button>
              </div>
            </div>
          ) : null}
        </Card>
      ) : null}

      {cps.map((cp) => (
        <CheckpointCard key={cp.id} cp={cp} index={c.checkpoints.indexOf(cp)} />
      ))}

      <Card title="Decision">
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="sr-only">Decision</legend>
          {c.seat.actions.map((a) => (
            <label key={a.id} className={cn("flex cursor-pointer items-center gap-2 rounded-[var(--radius)] border px-3 py-2 text-[14px]", (frozen?.decision ?? s.decision) === a.id ? "border-accent bg-accent-tint" : "border-border")}>
              <input type="radio" name="decision" disabled={Boolean(frozen) || api.readonly} checked={(frozen?.decision ?? s.decision) === a.id} onChange={() => api.setState((st) => ({ ...st, decision: a.id }))} className="accent-[var(--accent)]" />
              {a.label}
            </label>
          ))}
        </fieldset>
        {!frozen && !api.readonly ? (
          <Button className="mt-3" variant="primary" onClick={() => (s.decision ? setConfirm(true) : toast.error("Choose your decision first."))}>
            <Snowflake className="h-4 w-4" /> Freeze terms and decision
          </Button>
        ) : null}
      </Card>
      <Modal open={confirm} title="Freeze your terms?" onClose={() => setConfirm(false)}>
        <div className="space-y-3 text-[14px]">
          <p className="text-ink-2">After you freeze, terms are locked and a dated event is revealed. You can record a revised decision, but your original stays on the record.</p>
          <p>
            <span className="text-ink-3">Decision:</span> <span className="font-medium">{actionLabel(c, s.decision)}</span>
          </p>
          <ul className="text-[13px] text-ink-2">
            {specs.map((sp) => (
              <li key={sp.key}>
                {sp.label}: <span className="tabular-nums text-ink">{fmt(s.terms[sp.key], sp.unit)}</span>
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Keep working
            </Button>
            <Button variant="primary" onClick={freeze} disabled={busy}>
              Freeze
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function EventStage() {
  const { c, api } = useLab();
  const s = api.state;
  const ev = s.event;
  const frozen = api.grading.frozen;
  const base = useScenarioResult("base");
  const after = useScenarioResult("event");
  if (!frozen || !ev) {
    return (
      <Card>
        <div className="flex items-center gap-2 p-5 text-[14px] text-ink-2">
          <Lock className="h-4 w-4" /> {c.event.teaser} Freeze your terms on the Terms step to see it.
        </div>
      </Card>
    );
  }
  const cps = c.checkpoints.filter((x) => x.stage === "event");
  const changed = Object.keys(ev.changes);
  const override = s.acceptedEventChanges === false;
  return (
    <div className="space-y-4">
      <Card>
        <div className="space-y-2 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="warn">Event · {ev.date}</Badge>
            <h2 className="text-[16px] font-semibold text-ink">{ev.title}</h2>
          </div>
          <p className="whitespace-pre-line text-[14px] text-ink">{ev.body}</p>
          {ev.exhibit ? <ExhibitTable e={ev.exhibit} pins={s.pins} onPin={(id) => api.setState((st) => ({ ...st, pins: st.pins.includes(id) ? st.pins.filter((p) => p !== id) : [...st.pins, id] }))} readonly={api.readonly} /> : null}
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Proposed changes to your view">
          <table className="w-full text-[13px]">
            <thead className="text-left text-ink-3">
              <tr>
                <th className="py-1 font-medium">Assumption</th>
                <th className="py-1 text-right font-medium">Your Base</th>
                <th className="py-1 text-right font-medium">After event</th>
              </tr>
            </thead>
            <tbody>
              {changed.map((k) => {
                const sp = c.inputs.find((i) => i.key === k)!;
                return (
                  <tr key={k} className="border-t border-divider">
                    <td className="py-1">{sp.label}</td>
                    <td className="py-1 text-right tabular-nums">{fmt(base.inputs[k], sp.unit)}</td>
                    <td className="py-1 text-right tabular-nums font-medium">{fmt(after.inputs[k], sp.unit)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[12px] text-ink-3">
            {ev.changeNotes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <fieldset className="mt-3 space-y-1.5 text-[13px]">
            <legend className="sr-only">Accept or override</legend>
            <label className="flex items-center gap-2">
              <input type="radio" name="evAccept" disabled={api.readonly} checked={!override} onChange={() => api.setState((st) => ({ ...st, acceptedEventChanges: true, overrides: { ...st.overrides, event: {} } }))} className="accent-[var(--accent)]" />
              Use the proposed changes
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="evAccept" disabled={api.readonly} checked={override} onChange={() => api.setState((st) => ({ ...st, acceptedEventChanges: false }))} className="accent-[var(--accent)]" />
              Override with my own view (explain)
            </label>
          </fieldset>
          {override ? (
            <div className="mt-2 space-y-2">
              <textarea aria-label="Why you override" disabled={api.readonly} value={s.eventOverrideReason ?? ""} onChange={(e) => api.setState((st) => ({ ...st, eventOverrideReason: e.target.value }))} rows={2} placeholder="Which evidence supports a different number?" className="w-full rounded border border-border-strong bg-surface p-2 text-[13px]" />
              {changed.map((k) => {
                const sp = c.inputs.find((i) => i.key === k)!;
                if (sp.kind !== "operating") return null;
                return <NumberField key={k} spec={sp} value={after.inputs[k]} disabled={api.readonly} compact onChange={(v) => api.setState((st) => ({ ...st, overrides: { ...st.overrides, event: { ...(st.overrides.event ?? {}), [k]: v } } }))} />;
              })}
            </div>
          ) : null}
        </Card>
        <Card title="Your frozen terms after the event">
          <TestsStrip result={after.result} compact />
          <table className="mt-3 w-full text-[13px]">
            <thead className="text-left text-ink-3">
              <tr>
                <th className="py-1 font-medium">Output</th>
                <th className="py-1 text-right font-medium">{SCENARIO_LABELS.base}</th>
                <th className="py-1 text-right font-medium">After event</th>
              </tr>
            </thead>
            <tbody>
              {c.headline.map((id) => {
                const m = findMetric(after.result, id);
                const b = findMetric(base.result, id);
                return m ? (
                  <tr key={id} className="border-t border-divider">
                    <td className="py-1">{m.label}</td>
                    <td className="py-1 text-right tabular-nums">{b?.text ?? fmt(b?.value, m.unit)}</td>
                    <td className="py-1 text-right font-medium tabular-nums">{m.text ?? fmt(m.value, m.unit)}</td>
                  </tr>
                ) : null;
              })}
            </tbody>
          </table>
        </Card>
      </div>
      <Card title={ev.question}>
        <fieldset className="space-y-2">
          <legend className="sr-only">{ev.question}</legend>
          {ev.paths.map((p) => (
            <label key={p.id} className={cn("block cursor-pointer rounded-[var(--radius)] border px-3 py-2 text-[14px]", s.eventPath === p.id ? "border-accent bg-accent-tint" : "border-border")}>
              <span className="flex items-center gap-2">
                <input type="radio" name="eventPath" disabled={api.readonly} checked={s.eventPath === p.id} onChange={() => api.setState((st) => ({ ...st, eventPath: p.id }))} className="accent-[var(--accent)]" />
                {p.label}
              </span>
              {s.eventPath === p.id ? <span className="mt-1 block pl-6 text-[13px] text-ink-2">{p.consequence}</span> : null}
            </label>
          ))}
        </fieldset>
      </Card>
      {cps.map((cp) => (
        <CheckpointCard key={cp.id} cp={cp} index={c.checkpoints.indexOf(cp)} />
      ))}
      <Card title="Revised decision">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded bg-surface-2 p-3 text-[13px]">
            <p className="text-[12px] uppercase tracking-wide text-ink-3">Original (frozen {frozen.at.slice(0, 10)})</p>
            <p className="font-medium text-ink">{actionLabel(c, frozen.decision)}</p>
          </div>
          <div className="space-y-2">
            <select aria-label="Revised decision" disabled={api.readonly} value={s.revisedDecision ?? ""} onChange={(e) => api.setState((st) => ({ ...st, revisedDecision: e.target.value }))} className="h-9 w-full rounded border border-border-strong bg-surface px-2 text-[14px]">
              <option value="">Choose your revised decision…</option>
              {c.seat.actions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
            <textarea aria-label="Why you revised" disabled={api.readonly} value={s.revisedReason ?? ""} onChange={(e) => api.setState((st) => ({ ...st, revisedReason: e.target.value }))} rows={3} placeholder="What changed, with a number." className="w-full rounded border border-border-strong bg-surface p-2 text-[13px]" />
          </div>
        </div>
      </Card>
      <details className="rounded-[var(--radius-lg)] border border-border bg-surface p-3">
        <summary className="cursor-pointer text-[13px] font-medium text-ink">Open the full model on the event scenario</summary>
        <div className="mt-3">
          <Workspace lockedScenario="event" />
        </div>
      </details>
    </div>
  );
}

const MEMO_FIELDS: { key: keyof Omit<Memo, "evidence">; label: string; ph: string; rows?: number }[] = [
  { key: "action", label: "Action", ph: "e.g. Approve $85, not $100" },
  { key: "amount", label: "Size and price", ph: "Dollar amount, pricing, key protections" },
  { key: "thesis", label: "Thesis", ph: "Why this works, in two sentences", rows: 3 },
  { key: "downside", label: "Downside", ph: "What breaks first and by how much", rows: 2 },
  { key: "mitigation", label: "Mitigation", ph: "The structure that protects you", rows: 2 },
  { key: "walkAway", label: "Walk-away", ph: "The condition that kills the deal" },
  { key: "changeMind", label: "What would change my mind", ph: "One fact, with a number" },
];

export function CommitteeStage({ onSubmitted, expired }: { onSubmitted: (r: Record<string, unknown>) => void; expired?: boolean }) {
  const { c, api, exhibits, mode, attemptId } = useLab();
  const s = api.state;
  const frozen = api.grading.frozen;
  const [busy, setBusy] = useState(false);
  const [guides, setGuides] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const challenges = api.grading.challenges ?? [];
  const results = api.grading.challengeResults ?? {};
  const cps = c.checkpoints.filter((x) => x.stage === "committee");
  async function submitNow() {
    setBusy(true);
    const r = await api.act({ type: "submit" });
    setBusy(false);
    if (r.error) return toast.error(r.error);
    onSubmitted(r);
  }
  if (!frozen) {
    return (
      <Card>
        <div className="space-y-3 p-5 text-[14px] text-ink-2">
          <p className="flex items-center gap-2">
            <Lock className="h-4 w-4" /> {expired ? "Time ran out before you froze your terms. Terms score zero, everything else you answered still counts." : "Freeze your terms first. Committee reviews a decision you've committed to."}
          </p>
          {expired && !api.readonly ? (
            <Button variant="primary" onClick={() => void submitNow()} disabled={busy}>
              Submit and see the debrief
            </Button>
          ) : null}
        </div>
      </Card>
    );
  }
  const setMemo = (patch: Partial<Memo>) => api.setState((st) => ({ ...st, memo: { ...st.memo, ...patch } }));
  async function convene() {
    setBusy(true);
    const r = await api.act({ type: "committee" });
    setBusy(false);
    if (r.error) toast.error(r.error);
  }
  async function answer(id: string, numeric: boolean, unit?: string) {
    const raw = s.challengeAnswers[id] ?? "";
    let value: number | undefined;
    if (numeric) {
      const v = Number(raw.replace(/[,$%x\s]/g, ""));
      if (!Number.isFinite(v) || !raw.trim()) return toast.error("Enter a number.");
      value = unit === "pct" ? v / 100 : v;
    }
    const selfMet = s.challengeAnswers[`${id}:met`] === "1";
    setBusy(true);
    const r = await api.act({ type: "challenge", challengeId: id, value, text: numeric ? undefined : raw, selfMet });
    setBusy(false);
    if (r.error) return toast.error(r.error);
    if (typeof r.guide === "string" && r.guide) setGuides((g) => ({ ...g, [id]: r.guide as string }));
  }
  async function submit() {
    setBusy(true);
    const r = await api.act({ type: "submit" });
    setBusy(false);
    setConfirm(false);
    if (r.error) return toast.error(r.error);
    onSubmitted(r);
  }
  const persona = (id: string) => c.personas.find((p) => p.id === id);
  return (
    <div className="space-y-4">
      <Card title="Investment memo">
        <div className="grid gap-3 md:grid-cols-2">
          {MEMO_FIELDS.map((f) => (
            <label key={f.key} className={cn("block text-[13px] text-ink-2", (f.rows ?? 1) > 1 && "md:col-span-2")}>
              {f.label}
              {f.key === "walkAway" && s.walkAway ? <span className="block text-[12px] text-ink-3">At the start you wrote: &ldquo;{s.walkAway}&rdquo;</span> : null}
              <textarea disabled={api.readonly} value={s.memo[f.key]} onChange={(e) => setMemo({ [f.key]: e.target.value } as Partial<Memo>)} rows={f.rows ?? 1} placeholder={f.ph} className="mt-1 w-full rounded border border-border-strong bg-surface p-2 text-[14px] text-ink" />
            </label>
          ))}
        </div>
        <div className="mt-3">
          <p className="text-[13px] text-ink-2">Evidence (choose at least two pinned rows)</p>
          {s.pins.length ? (
            <div className="mt-1 flex flex-wrap gap-1.5">
              {s.pins.map((p) => {
                const on = s.memo.evidence.includes(p);
                return (
                  <button key={p} type="button" disabled={api.readonly} aria-pressed={on} onClick={() => setMemo({ evidence: on ? s.memo.evidence.filter((x) => x !== p) : [...s.memo.evidence, p] })} className={cn("rounded-full border px-2.5 py-1 text-[12px]", on ? "border-accent bg-accent-tint text-accent" : "border-border text-ink-2")}>
                    {pinLabel(exhibits, p)}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-[12px] text-ink-3">No pins yet. Pin rows in the deal room.</p>
          )}
        </div>
        <p className="mt-3 text-[12px] text-ink-3">
          <a className="text-accent hover:underline" href={`/lab/a/${attemptId}/memo`} target="_blank" rel="noreferrer">
            Open a printable one-page memo ↗
          </a>
        </p>
      </Card>
      {cps.map((cp) => (
        <CheckpointCard key={cp.id} cp={cp} index={c.checkpoints.indexOf(cp)} />
      ))}
      <Card title="Committee questions">
        {!challenges.length ? (
          <div className="space-y-2 text-[13px] text-ink-2">
            <p>Three committee members read your memo and numbers. Their questions depend on what you decided.</p>
            <Button variant="secondary" onClick={convene} disabled={busy || api.readonly}>
              Face the committee
            </Button>
          </div>
        ) : (
          <ol className="space-y-3">
            {challenges.map((ch) => {
              const p = persona(ch.persona);
              const res = results[ch.id];
              const numeric = Boolean(ch.answer);
              return (
                <li key={ch.id} className="rounded border border-border p-3">
                  <p className="text-[12px] text-ink-3">
                    {p ? `${p.name}, ${p.role}` : ch.persona}
                  </p>
                  <p className="text-[14px] text-ink">{ch.prompt}</p>
                  {!res && !api.readonly ? (
                    <div className="mt-2 space-y-2">
                      {numeric ? (
                        <input aria-label="Your answer" inputMode="decimal" value={s.challengeAnswers[ch.id] ?? ""} onChange={(e) => api.setState((st) => ({ ...st, challengeAnswers: { ...st.challengeAnswers, [ch.id]: e.target.value } }))} placeholder={ch.answer?.unit === "pct" ? "Percent, e.g. 8.6" : ch.answer?.unit === "x" ? "Multiple" : "$ millions"} className="h-9 w-40 rounded border border-border-strong bg-surface px-2 text-right text-sm" />
                      ) : (
                        <>
                          <textarea aria-label="Your answer" value={s.challengeAnswers[ch.id] ?? ""} onChange={(e) => api.setState((st) => ({ ...st, challengeAnswers: { ...st.challengeAnswers, [ch.id]: e.target.value } }))} rows={3} className="w-full rounded border border-border-strong bg-surface p-2 text-[13px]" />
                          <label className="flex items-center gap-2 text-[12px] text-ink-2">
                            <input type="checkbox" checked={s.challengeAnswers[`${ch.id}:met`] === "1"} onChange={(e) => api.setState((st) => ({ ...st, challengeAnswers: { ...st.challengeAnswers, [`${ch.id}:met`]: e.target.checked ? "1" : "" } }))} className="accent-[var(--accent)]" />
                            I answered with a number and a source (self-assessed)
                          </label>
                        </>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => answer(ch.id, numeric, ch.answer?.unit)} disabled={busy}>
                        <Send className="h-3.5 w-3.5" /> Answer
                      </Button>
                    </div>
                  ) : null}
                  {res ? (
                    <div className="mt-2 text-[13px]">
                      <Badge tone={res.correct === true ? "success" : res.correct === false ? "danger" : "neutral"}>{res.correct === true ? "Holds up" : res.correct === false ? "Doesn't reconcile" : "Self-assessed"}</Badge>
                      <p className="mt-1 text-ink-2">{res.feedback}</p>
                      {s.challengeAnswers[ch.id] ? <p className="text-[12px] text-ink-3">You said: {s.challengeAnswers[ch.id]}</p> : null}
                      {guides[ch.id] && mode !== "interview" ? <p className="mt-1 rounded bg-surface-2 p-2 text-ink">{guides[ch.id]}</p> : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </Card>
      {!api.readonly ? (
        <div className="flex flex-wrap items-center justify-end gap-3">
          <p className="text-[12px] text-ink-3">Submitting locks the attempt and opens the debrief with every answer.</p>
          <Button variant="primary" onClick={() => setConfirm(true)} disabled={busy}>
            Submit to committee
          </Button>
        </div>
      ) : null}
      <Modal open={confirm} title="Submit this attempt?" onClose={() => setConfirm(false)}>
        <div className="space-y-3 text-[14px] text-ink-2">
          <p>Unanswered checkpoints and challenges score zero. You can replay the case or clone it into the sandbox afterwards.</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Not yet
            </Button>
            <Button variant="primary" onClick={submit} disabled={busy}>
              Submit
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
