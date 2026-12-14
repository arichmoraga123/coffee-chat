"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, BookOpen, Check, CloudOff, Loader2, Lock, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { CipDeck } from "./cip-deck";
import { STRATEGY_LABELS, type AttemptScore, type Exhibit, type LabCase, type Stage } from "@/lib/lab/types";
import type { PublicAttempt } from "@/lib/lab/server";
import { Brief, DealRoom } from "./deal-room";
import { CheckpointCard } from "./checkpoint-card";
import { Debrief, type DebriefData } from "./debrief";
import { ExhibitTable, LabContext, type LabCtx } from "./shared";
import { CommitteeStage, EventStage, TermsStage } from "./stages";
import { useAttempt, type Unlocked } from "./use-attempt";
import { Workspace } from "./workspace";
import { RoomBar, type RoomRef } from "../room/room-bar";

const STAGES: { id: Stage; label: string }[] = [
  { id: "brief", label: "Brief" },
  { id: "diligence", label: "Deal room" },
  { id: "model", label: "Model" },
  { id: "terms", label: "Terms" },
  { id: "event", label: "Event" },
  { id: "committee", label: "Committee" },
  { id: "debrief", label: "Debrief" },
];
const MODE_LABEL: Record<string, string> = { guided: "Guided", independent: "Independent", interview: "Interview", sandbox: "Sandbox" };

export function LabRunner({ c, attempt, unlocked, initialDebrief, initialScore, linkedTitle, room = null }: { c: LabCase; attempt: PublicAttempt; unlocked: Unlocked; initialDebrief: DebriefData | null; initialScore: AttemptScore | null; linkedTitle: string | null; room?: RoomRef | null }) {
  const api = useAttempt(attempt, unlocked, { team: room?.kind === "team" });
  const [debrief, setDebrief] = useState<DebriefData | null>(initialDebrief);
  const [score, setScore] = useState<AttemptScore | null>(initialScore);
  const [exhibitModal, setExhibitModal] = useState<{ id: string; row?: string } | null>(null);
  const [deckPage, setDeckPage] = useState<number | null>(null);
  const mode = attempt.mode;
  const frozen = Boolean(api.grading.frozen);
  const submitted = api.status === "submitted";

  const exhibits: Exhibit[] = useMemo(() => {
    const extra = Object.values(api.unlocked.diligence)
      .map((d) => d.exhibit)
      .filter((e): e is Exhibit => Boolean(e));
    const ev = api.state.event?.exhibit ? [api.state.event.exhibit] : [];
    return [...c.exhibits, ...extra, ...ev];
  }, [c.exhibits, api.unlocked.diligence, api.state.event]);

  const openExhibit = useCallback((id: string, row?: string) => setExhibitModal({ id, row }), []);
  const openDeck = useCallback((page?: number) => setDeckPage(page ?? 1), []);
  const ctx: LabCtx = { c, api, mode, attemptId: attempt.id, openExhibit, exhibits, openDeck };

  // Timer (interview mode).
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!attempt.deadlineAt || submitted) return;
    const tick = () => setNow(Date.now());
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [attempt.deadlineAt, submitted]);
  const remaining = attempt.deadlineAt && now !== null ? Math.max(0, new Date(attempt.deadlineAt).getTime() - now) : null;
  const expired = remaining === 0 || api.save === "expired";

  const stage: Stage = submitted ? (api.state.stage === "debrief" || !api.state.stage ? "debrief" : api.state.stage) : api.state.stage ?? "brief";
  const [viewStage, setViewStage] = useState<Stage>(submitted ? "debrief" : stage);
  const goTo = useCallback(
    (s: Stage) => {
      setViewStage(s);
      if (!submitted) api.setState((st) => ({ ...st, stage: s }));
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [api, submitted],
  );

  const locked = (s: Stage) => (s === "event" ? !frozen : s === "committee" ? !frozen && !expired : s === "debrief" ? !submitted : false);
  const stageDone = (s: Stage) => {
    const cps = c.checkpoints.filter((x) => x.stage === s && x.kind !== "terms");
    const answered = cps.filter((x) => api.grading.checks[x.id]).length;
    return { answered, total: cps.length };
  };

  const next = nextAction();
  function nextAction(): { label: string; run: () => void } | null {
    if (submitted) return viewStage === "debrief" ? null : { label: "Back to the debrief", run: () => goTo("debrief") };
    if (expired) return { label: "Time's up: submit", run: () => goTo("committee") };
    const firstOpen = (s: Stage) => c.checkpoints.find((x) => x.stage === s && x.kind !== "terms" && !api.grading.checks[x.id]);
    const scrollTo = (id: string) => () => document.getElementById(`cp-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    switch (viewStage) {
      case "brief":
        return api.state.firstChoice ? { label: "Open the deal room", run: () => goTo("diligence") } : { label: "Make your first call", run: () => document.querySelector<HTMLInputElement>('input[name="firstChoice"]')?.focus() };
      case "diligence": {
        const o = firstOpen("diligence");
        return o ? { label: `Answer: ${o.skill}`, run: scrollTo(o.id) } : { label: "Build the model", run: () => goTo("model") };
      }
      case "model": {
        const o = firstOpen("model");
        return o ? { label: `Answer: ${o.skill}`, run: scrollTo(o.id) } : { label: "Set your terms", run: () => goTo("terms") };
      }
      case "terms":
        return frozen ? { label: "Read the event", run: () => goTo("event") } : { label: "Choose and freeze", run: () => document.querySelector('input[name="decision"]')?.scrollIntoView({ behavior: "smooth", block: "center" }) };
      case "event": {
        const o = firstOpen("event");
        if (!frozen) return { label: "Go to Terms", run: () => goTo("terms") };
        return o ? { label: `Answer: ${o.skill}`, run: scrollTo(o.id) } : { label: "Go to committee", run: () => goTo("committee") };
      }
      case "committee":
        return frozen ? null : { label: "Go to Terms", run: () => goTo("terms") };
      default:
        return null;
    }
  }

  const modelCps = c.checkpoints.filter((x) => x.stage === "model");
  const exModal = exhibitModal ? exhibits.find((e) => e.id === exhibitModal.id) : null;
  useEffect(() => {
    if (exhibitModal?.row) window.setTimeout(() => document.getElementById(`row-${exhibitModal.row}`)?.scrollIntoView({ block: "center" }), 60);
  }, [exhibitModal]);

  return (
    <LabContext.Provider value={ctx}>
      <div className="space-y-4">
        <header className="sticky top-12 z-20 -mx-4 space-y-2 border-b border-border bg-bg/95 px-4 pb-2 pt-3 backdrop-blur print:hidden md:top-0 md:-mx-8 md:px-8 lg:-mx-6 lg:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <nav aria-label="Breadcrumb" className="text-[12px] text-ink-3">
                <Link href="/lab" className="hover:text-accent">
                  Underwriting Lab
                </Link>{" "}
                / {STRATEGY_LABELS[c.strategy]}
              </nav>
              <h1 className="truncate text-[18px] font-semibold text-ink">
                {c.company} <span className="font-normal text-ink-3">· {c.seat.label}</span>
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={mode === "interview" ? "warn" : mode === "sandbox" ? "info" : "accent"}>{MODE_LABEL[mode] ?? mode}</Badge>
              {remaining !== null ? (
                <span className={cn("flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] tabular-nums", remaining < 120_000 ? "bg-danger-bg text-danger" : "bg-surface-2 text-ink")} aria-live={remaining < 60_000 ? "assertive" : "off"}>
                  <Timer className="h-3.5 w-3.5" />
                  {Math.floor(remaining / 60000)}:{String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0")}
                </span>
              ) : null}
              <Button size="sm" variant="secondary" onClick={() => openDeck()}>
                <BookOpen className="h-3.5 w-3.5" /> Seller deck
              </Button>
              <SaveStatus api={api} />
              {next ? (
                <Button size="sm" variant="primary" onClick={next.run}>
                  {next.label} <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
          </div>
          <nav aria-label="Steps" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
            {STAGES.map((s, i) => {
              const l = locked(s.id);
              const d = stageDone(s.id);
              const active = viewStage === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={l}
                  onClick={() => goTo(s.id)}
                  aria-current={active ? "step" : undefined}
                  className={cn("flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[13px]", active ? "border-accent bg-accent text-on-accent" : "border-border bg-surface text-ink-2 hover:border-border-strong", l && "cursor-not-allowed opacity-50")}
                >
                  {l ? <Lock className="h-3 w-3" /> : <span className="tabular-nums text-[11px] opacity-70">{i + 1}</span>}
                  {s.label}
                  {d.total ? (
                    <span className={cn("text-[11px] tabular-nums", active ? "opacity-80" : d.answered === d.total ? "text-success" : "text-ink-3")}>
                      {d.answered}/{d.total}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
          {room ? <RoomBar room={room} api={api} /> : null}
        </header>

        {expired && !submitted ? (
          <p role="alert" className="flex items-center gap-2 rounded-[var(--radius)] bg-danger-bg p-3 text-[13px] text-danger">
            <AlertTriangle className="h-4 w-4" /> Time is up. Your work is saved; answer the committee and submit to see the debrief.
          </p>
        ) : null}
        {api.save === "error" ? (
          <p role="alert" className="flex items-center gap-2 rounded-[var(--radius)] bg-warn-bg p-3 text-[13px] text-warn">
            <CloudOff className="h-4 w-4" /> Your last change didn&apos;t save. It&apos;s still here.
            <Button size="sm" variant="secondary" onClick={() => api.retrySave()}>
              Retry now
            </Button>
          </p>
        ) : null}

        {viewStage === "brief" ? <Brief /> : null}
        {viewStage === "diligence" ? <DealRoom /> : null}
        {viewStage === "model" ? (
          <div className="space-y-4">
            {modelCps.length ? (
              <div className="grid gap-3 xl:grid-cols-2">
                {modelCps.map((cp) => (
                  <CheckpointCard key={cp.id} cp={cp} index={c.checkpoints.indexOf(cp)} />
                ))}
              </div>
            ) : null}
            <Workspace />
          </div>
        ) : null}
        {viewStage === "terms" ? <TermsStage goTo={goTo} /> : null}
        {viewStage === "event" ? <EventStage /> : null}
        {viewStage === "committee" ? (
          <CommitteeStage
            expired={expired}
            onSubmitted={(r) => {
              if (r.debrief) setDebrief(r.debrief as DebriefData);
              setScore((r.score as AttemptScore | null) ?? null);
              goTo("debrief");
            }}
          />
        ) : null}
        {viewStage === "debrief" && debrief ? <Debrief data={debrief} score={score} linkedTitle={linkedTitle} /> : null}

        <Modal open={Boolean(exModal)} title={exModal?.title ?? "Exhibit"} onClose={() => setExhibitModal(null)} className="max-w-3xl">
          {exModal ? <ExhibitTable e={exModal} pins={api.state.pins} highlight={exhibitModal?.row ?? null} onPin={(id) => api.setState((st) => ({ ...st, pins: st.pins.includes(id) ? st.pins.filter((p) => p !== id) : [...st.pins, id] }))} readonly={api.readonly} /> : null}
        </Modal>

        <Modal open={deckPage !== null} title={`${c.company}: seller's deck`} onClose={() => setDeckPage(null)} className="max-w-6xl">
          {deckPage !== null ? <CipDeck key={deckPage} initialPage={deckPage} reveal={submitted ? debrief?.deck ?? null : null} /> : null}
        </Modal>

        <Modal open={Boolean(api.conflict)} title="This attempt changed in another tab" onClose={() => undefined}>
          <div className="space-y-3 text-[14px] text-ink-2">
            <p>A newer version was saved {api.conflict?.sameTab ? "earlier from this tab" : "from another tab or device"}. Choose which work to keep. Nothing is overwritten until you choose.</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => api.resolveConflict("theirs")}>
                Load the newer version
              </Button>
              <Button variant="primary" onClick={() => api.resolveConflict("mine")}>
                Keep this tab&apos;s work
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </LabContext.Provider>
  );
}

function SaveStatus({ api }: { api: ReturnType<typeof useAttempt> }) {
  const map = {
    saved: { icon: <Check className="h-3.5 w-3.5" />, text: "Saved", cls: "text-ink-3" },
    dirty: { icon: <Loader2 className="h-3.5 w-3.5" />, text: "Unsaved", cls: "text-ink-3" },
    saving: { icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />, text: "Saving", cls: "text-ink-3" },
    error: { icon: <CloudOff className="h-3.5 w-3.5" />, text: "Not saved", cls: "text-warn" },
    conflict: { icon: <AlertTriangle className="h-3.5 w-3.5" />, text: "Conflict", cls: "text-danger" },
    expired: { icon: <Timer className="h-3.5 w-3.5" />, text: "Time up", cls: "text-danger" },
    readonly: { icon: <Lock className="h-3.5 w-3.5" />, text: "Submitted", cls: "text-ink-3" },
  }[api.save];
  return (
    <span className={cn("flex items-center gap-1 text-[12px]", map.cls)} role="status" aria-live="polite">
      {map.icon}
      {map.text}
    </span>
  );
}
