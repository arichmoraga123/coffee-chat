"use client";

import { useState } from "react";
import { BookOpen, FileText, MessageSquareText, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { fmt } from "@/lib/lab/format";
import { adjustedValue } from "@/lib/lab/runtime";
import type { Concern } from "@/lib/lab/types";
import { CheckpointCard } from "./checkpoint-card";
import { ExhibitTable, pinLabel, useLab } from "./shared";

export function Brief() {
  const { c, api, openDeck } = useLab();
  const s = api.state;
  const ro = api.readonly;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <Card>
          <div className="space-y-3 p-5">
            <p className="text-[12px] font-medium uppercase tracking-wide text-ink-3">
              {c.industry} · as of {c.asOf} · {c.units}
            </p>
            <p className="text-[15px] leading-relaxed text-ink">{c.proposal}</p>
            <div className="rounded-[var(--radius)] bg-accent-tint p-3 text-[14px] text-ink">
              <p className="font-medium">Your seat: {c.seat.label}</p>
              <p className="text-ink-2">{c.seat.role}</p>
              <p className="mt-1 text-ink-2">
                <span className="font-medium text-ink">Decision:</span> {c.seat.decision}
              </p>
            </div>
          </div>
        </Card>
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-[14px] font-medium text-ink">Read the seller&apos;s deck</p>
              <p className="text-[13px] text-ink-2">The pitch you&apos;ve been sent, in the seller&apos;s words. Somewhere in it, the deck contradicts its own story. Flag what you find{(s.deckFlags?.length ?? 0) ? ` (${s.deckFlags!.length} flagged so far)` : ""}.</p>
            </div>
            <Button size="sm" variant="primary" onClick={() => openDeck()}>
              <BookOpen className="h-3.5 w-3.5" /> Open the deck
            </Button>
          </div>
        </Card>
        {s.linkedFrom ? (
          <p className="rounded-[var(--radius)] border border-info/40 bg-info-bg p-3 text-[13px] text-info">
            You switched seats. Your EBITDA bridge decisions, pins and operating view carried over from your other seat; the terms you set there appear as the starting point here.
          </p>
        ) : null}
        <Card title="First call">
          <fieldset className="space-y-2">
            <legend className="mb-2 text-[14px] text-ink">{c.firstChoice.prompt}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {c.firstChoice.options.map((o) => (
                <label key={o.id} className={cn("flex cursor-pointer items-center gap-2 rounded-[var(--radius)] border px-3 py-2 text-[14px]", s.firstChoice === o.id ? "border-accent bg-accent-tint" : "border-border")}>
                  <input type="radio" name="firstChoice" disabled={ro} checked={s.firstChoice === o.id} onChange={() => api.setState((st) => ({ ...st, firstChoice: o.id }))} className="accent-[var(--accent)]" />
                  {o.label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="mt-4 block text-[14px] text-ink" htmlFor="walkaway">
            {c.walkAwayPrompt}
          </label>
          <textarea id="walkaway" disabled={ro} value={s.walkAway ?? ""} onChange={(e) => api.setState((st) => ({ ...st, walkAway: e.target.value }))} rows={2} className="mt-1 w-full rounded-[var(--radius)] border border-border-strong bg-surface p-2 text-sm" placeholder="Write it down now. You'll see it again at committee." />
        </Card>
      </div>
      <div className="space-y-4">
        <Card title="Mandate">
          <p className="text-[13px] text-ink">{c.mandate.objective}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-ink-2">
            {c.mandate.constraints.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] font-medium uppercase tracking-wide text-ink-3">Your discretion</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] text-ink-2">
            {c.mandate.discretionary.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Card>
        <Card title="Across the table">
          <p className="text-[14px] font-medium text-ink">{c.counterparty.name}</p>
          <p className="text-[13px] text-ink-3">{c.counterparty.role}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-ink-2">
            {c.counterparty.priorities.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

export function DealRoom() {
  const { c, api, exhibits, mode } = useLab();
  const s = api.state;
  const [active, setActive] = useState(exhibits[0]?.id ?? "");
  const e = exhibits.find((x) => x.id === active) ?? exhibits[0];
  const togglePin = (id: string) => api.setState((st) => ({ ...st, pins: st.pins.includes(id) ? st.pins.filter((p) => p !== id) : [...st.pins, id] }));
  const cps = c.checkpoints.filter((x) => x.stage === "diligence");
  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[1fr_400px]">
        <Card>
          <div className="p-4">
            <div className="mb-3 flex flex-wrap gap-1" role="tablist" aria-label="Exhibits">
              {exhibits.map((x) => (
                <button key={x.id} role="tab" aria-selected={x.id === e?.id} onClick={() => setActive(x.id)} className={cn("flex items-center gap-1 rounded-[var(--radius-sm)] border px-2.5 py-1 text-[13px]", x.id === e?.id ? "border-accent bg-accent-tint text-accent" : "border-border text-ink-2 hover:border-border-strong")}>
                  <FileText className="h-3.5 w-3.5" />
                  {x.title}
                </button>
              ))}
            </div>
            {e ? <ExhibitTable e={e} pins={s.pins} onPin={togglePin} readonly={api.readonly} /> : null}
            <p className="mt-3 text-[12px] text-ink-3">
              Pinned {s.pins.length}: pins are your evidence for checkpoints, concerns and the memo.
            </p>
          </div>
        </Card>
        <div className="space-y-4">
          {cps.map((cp) => (
            <CheckpointCard key={cp.id} cp={cp} index={c.checkpoints.indexOf(cp)} />
          ))}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <BridgeCard />
        <AskManagement interview={mode === "interview"} />
      </div>
      <ConcernsLog />
    </div>
  );
}

function BridgeCard() {
  const { c, api, openExhibit } = useLab();
  if (!c.adjustments?.length || !c.adjustmentBase) return null;
  const s = api.state;
  const total = adjustedValue(c, s.adjustments);
  return (
    <Card title={`${c.adjustmentBase.label} bridge`}>
      <p className="mb-3 text-[13px] text-ink-2">Accept or challenge each add-back. Your decisions set the number the Base case uses.</p>
      <table className="w-full text-[13px]">
        <tbody>
          <tr className="border-b border-divider">
            <td className="py-1.5 text-ink">Reported</td>
            <td className="py-1.5 text-right tabular-nums">{fmt(c.adjustmentBase.reported, "usd_m")}</td>
            <td />
          </tr>
          {c.adjustments.map((a) => {
            const d = s.adjustments[a.id] ?? "accept";
            return (
              <tr key={a.id} className="border-b border-divider align-top">
                <td className="py-1.5">
                  <span className="text-ink">{a.label}</span>
                  <span className="block text-[12px] text-ink-3">{a.evidence}</span>
                  <button type="button" onClick={() => openExhibit(a.exhibit, `${a.exhibit}:${a.row}`)} className="text-[12px] text-accent hover:underline">
                    View source ↗
                  </button>
                  {d === "challenge" ? (
                    <input aria-label={`Why you challenge ${a.label}`} disabled={api.readonly} value={s.adjustmentNotes[a.id] ?? ""} onChange={(e) => api.setState((st) => ({ ...st, adjustmentNotes: { ...st.adjustmentNotes, [a.id]: e.target.value } }))} placeholder="Why? (one line)" className="mt-1 h-8 w-full rounded border border-border-strong bg-surface px-2 text-[12px]" />
                  ) : null}
                </td>
                <td className={cn("py-1.5 text-right tabular-nums", d === "challenge" && "text-ink-3 line-through")}>+{fmt(a.amount, "usd_m")}</td>
                <td className="py-1.5 pl-2 text-right">
                  <div className="inline-flex overflow-hidden rounded-[var(--radius-sm)] border border-border" role="radiogroup" aria-label={`${a.label} decision`}>
                    {(["accept", "challenge"] as const).map((v) => (
                      <button key={v} role="radio" aria-checked={d === v} disabled={api.readonly} onClick={() => api.setState((st) => ({ ...st, adjustments: { ...st.adjustments, [a.id]: v } }))} className={cn("px-2 py-1 text-[12px]", d === v ? (v === "accept" ? "bg-accent text-on-accent" : "bg-danger text-white") : "bg-surface text-ink-2")}>
                        {v === "accept" ? "Accept" : "Challenge"}
                      </button>
                    ))}
                  </div>
                </td>
              </tr>
            );
          })}
          <tr className="font-semibold">
            <td className="py-1.5 text-ink">Your {c.adjustmentBase.label}</td>
            <td className="py-1.5 text-right tabular-nums text-ink">{fmt(total, "usd_m")}</td>
            <td />
          </tr>
        </tbody>
      </table>
    </Card>
  );
}

const KIND_TONE = { data: "info", risk: "warn", unavailable: "neutral" } as const;
const KIND_LABEL = { data: "New data", risk: "Risk flag", unavailable: "Not available" } as const;

function AskManagement({ interview }: { interview: boolean }) {
  const { c, api } = useLab();
  const asked = api.grading.diligence;
  const [busy, setBusy] = useState<string | null>(null);
  const left = interview ? Math.max(0, 3 - asked.length) : null;
  async function ask(id: string) {
    setBusy(id);
    const r = await api.act({ type: "diligence", requestId: id });
    setBusy(null);
    if (r.error) toast.error(r.error);
  }
  return (
    <Card title="Ask management" action={left !== null ? <Badge tone={left ? "warn" : "danger"}>{left} of 3 left</Badge> : null}>
      <p className="mb-3 text-[13px] text-ink-2">Each answer is dated and either gives you data, flags a risk, or tells you it isn&apos;t available. {interview ? "Interview mode: choose three." : "Pick the questions that would change your decision."}</p>
      <ul className="space-y-2">
        {c.diligence.map((d) => {
          const r = api.unlocked.diligence[d.id];
          const was = asked.includes(d.id);
          return (
            <li key={d.id} className="rounded-[var(--radius)] border border-border p-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[13px] text-ink">{d.question}</p>
                  <p className="text-[11px] uppercase tracking-wide text-ink-3">{d.category}</p>
                </div>
                {!was ? (
                  <Button size="sm" variant="secondary" onClick={() => ask(d.id)} disabled={busy !== null || api.readonly || left === 0}>
                    <MessageSquareText className="h-3.5 w-3.5" /> Ask
                  </Button>
                ) : null}
              </div>
              {r ? (
                <div className="mt-2 space-y-2 rounded bg-surface-2 p-2 text-[13px]">
                  <Badge tone={KIND_TONE[r.kind]}>{KIND_LABEL[r.kind]}</Badge>
                  <p className="text-ink">{r.response}</p>
                  {r.exhibit ? <p className="text-[12px] text-ink-3">New exhibit added to the deal room: {r.exhibit.title}</p> : null}
                  {r.doc ? (
                    <div className="rounded border border-border bg-surface p-2" data-testid="data-room-doc">
                      <p className="text-[12px] font-medium text-ink">
                        Data room {r.doc.ref}: {r.doc.title}
                      </p>
                      <p className="mt-1 text-[12px] text-ink-2">{r.doc.content}</p>
                    </div>
                  ) : null}
                </div>
              ) : was ? (
                <p className="mt-1 text-[12px] text-ink-3">Asked.</p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function ConcernsLog() {
  const { c, api, exhibits } = useLab();
  const s = api.state;
  const blank: Concern = { id: "", text: "", type: c.riskTypes[0] ?? "Other", probability: 0.3, dollars: 0, source: "", mitigant: "" };
  const [draft, setDraft] = useState<Concern>(blank);
  function add() {
    if (draft.text.trim().length < 5) return toast.error("Describe the concern.");
    api.setState((st) => ({ ...st, concerns: [...st.concerns, { ...draft, id: `k${Date.now().toString(36)}` }].slice(0, 20) }));
    setDraft(blank);
  }
  const ro = api.readonly;
  return (
    <Card title="Concerns log">
      <p className="mb-3 text-[13px] text-ink-2">Log what could go wrong, how likely, how many dollars, the source row, and your mitigant. Sourced concerns with a mitigant score in the risk dimension.</p>
      {s.concerns.length ? (
        <ul className="mb-3 space-y-2">
          {s.concerns.map((k) => (
            <li key={k.id} className="flex items-start justify-between gap-2 rounded border border-border p-2 text-[13px]">
              <div>
                <p className="text-ink">{k.text}</p>
                <p className="text-[12px] text-ink-3">
                  {k.type} · {Math.round(k.probability * 100)}% · {fmt(k.dollars, "usd_m")} · {k.source ? pinLabel(exhibits, k.source) : "no source"} · {k.mitigant ? `Mitigant: ${k.mitigant}` : "no mitigant"}
                </p>
              </div>
              <button type="button" disabled={ro} onClick={() => api.setState((st) => ({ ...st, concerns: st.concerns.filter((x) => x.id !== k.id) }))} aria-label="Remove concern" className="rounded p-1 text-ink-3 hover:text-danger">
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {!ro ? (
        <div className="grid gap-2 md:grid-cols-6">
          <input aria-label="Concern" value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} placeholder="What could go wrong?" className="h-9 rounded border border-border-strong bg-surface px-2 text-[13px] md:col-span-2" />
          <select aria-label="Risk type" value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })} className="h-9 rounded border border-border-strong bg-surface px-2 text-[13px]">
            {c.riskTypes.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <label className="flex items-center gap-1 text-[12px] text-ink-2">
            Prob.
            <input aria-label="Probability percent" type="number" min={0} max={100} value={Math.round(draft.probability * 100)} onChange={(e) => setDraft({ ...draft, probability: Math.min(100, Math.max(0, Number(e.target.value))) / 100 })} className="h-9 w-16 rounded border border-border-strong bg-surface px-2 text-[13px]" />%
          </label>
          <label className="flex items-center gap-1 text-[12px] text-ink-2">
            $M
            <input aria-label="Dollar impact in millions" type="number" step="0.5" value={draft.dollars} onChange={(e) => setDraft({ ...draft, dollars: Number(e.target.value) })} className="h-9 w-20 rounded border border-border-strong bg-surface px-2 text-[13px]" />
          </label>
          <select aria-label="Source" value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value })} className="h-9 rounded border border-border-strong bg-surface px-2 text-[13px]">
            <option value="">Source (pinned row)</option>
            {s.pins.map((p) => (
              <option key={p} value={p}>
                {pinLabel(exhibits, p)}
              </option>
            ))}
          </select>
          <input aria-label="Mitigant" value={draft.mitigant} onChange={(e) => setDraft({ ...draft, mitigant: e.target.value })} placeholder="Mitigant" className="h-9 rounded border border-border-strong bg-surface px-2 text-[13px] md:col-span-5" />
          <Button size="sm" variant="secondary" onClick={add} className="h-9">
            <Plus className="h-3.5 w-3.5" /> Add concern
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
