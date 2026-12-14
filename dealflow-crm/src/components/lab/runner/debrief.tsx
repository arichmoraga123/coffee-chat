"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, BookOpen, Copy, FileText, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { fmt } from "@/lib/lab/format";
import type { debrief as debriefFn } from "@/lib/lab/attempt-logic";
import type { AttemptScore } from "@/lib/lab/types";
import { useLab } from "./shared";

export type DebriefData = ReturnType<typeof debriefFn>;

export async function startAttempt(body: Record<string, unknown>): Promise<string | null> {
  const res = await fetch("/api/lab/attempts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
  if (!res.ok || !j.id) {
    toast.error(j.error ?? "Couldn't start the attempt.");
    return null;
  }
  return j.id;
}

export function Debrief({ data, score, linkedTitle }: { data: DebriefData; score: AttemptScore | null; linkedTitle?: string | null }) {
  const { c, api, mode, attemptId } = useLab();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const s = api.state;
  const frozen = api.grading.frozen;
  const go = async (body: Record<string, unknown>) => {
    setBusy(true);
    const id = await startAttempt(body);
    setBusy(false);
    if (id) router.push(`/lab/a/${id}`);
  };
  const actionLabel = (id?: string) => c.seat.actions.find((a) => a.id === id)?.label ?? "—";
  const dims = score?.dimensions ?? [];
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4 p-5">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-wide text-ink-3">{mode === "sandbox" ? "Sandbox (not scored)" : "Your score"}</p>
            {score ? (
              <p className="text-4xl font-semibold tabular-nums text-ink">
                {score.total.toFixed(1)}
                <span className="text-lg font-normal text-ink-3"> / 100</span>
              </p>
            ) : (
              <p className="text-lg text-ink-2">Explored in the sandbox</p>
            )}
            {score ? (
              <p className="mt-1 text-[13px] text-ink-2">
                {score.selfAssessedPoints > 0 ? `${score.selfAssessedPoints.toFixed(1)} points are self-assessed (memo defense and text answers). ` : ""}
                {score.assisted ? "Hints or revealed solutions were used, so this attempt counts as assisted." : "Unaided attempt."}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => go({ caseId: c.id, mode: mode === "sandbox" ? "guided" : mode, fresh: true })} disabled={busy}>
              <RefreshCw className="h-4 w-4" /> Replay
            </Button>
            {c.linkedCaseId ? (
              <Button variant="secondary" onClick={() => go({ caseId: c.linkedCaseId, mode: mode === "sandbox" ? "guided" : mode, fromAttemptId: attemptId })} disabled={busy}>
                <ArrowLeftRight className="h-4 w-4" /> Switch seat{linkedTitle ? `: ${linkedTitle}` : ""}
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => go({ caseId: c.id, mode: "sandbox", fromAttemptId: attemptId, clone: true })} disabled={busy}>
              <Copy className="h-4 w-4" /> Clone to sandbox
            </Button>
            <Button variant="ghost" asChild>
              <Link href={`/lab/a/${attemptId}/memo`} target="_blank">
                <FileText className="h-4 w-4" /> Memo
              </Link>
            </Button>
          </div>
        </div>
        {dims.length ? (
          <div className="grid gap-3 border-t border-divider p-5 md:grid-cols-2 xl:grid-cols-3">
            {dims.map((d) => (
              <div key={d.dimension}>
                <div className="mb-1 flex justify-between text-[13px]">
                  <span className="text-ink">{d.label}</span>
                  <span className="tabular-nums text-ink-2">
                    {d.points.toFixed(1)} / {d.weight}
                  </span>
                </div>
                <ProgressBar value={d.points} max={d.weight} size="sm" />
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Your decision">
          <div className="grid grid-cols-2 gap-3 text-[13px]">
            <div className="rounded bg-surface-2 p-3">
              <p className="text-[12px] uppercase tracking-wide text-ink-3">Original</p>
              <p className="font-medium text-ink">{actionLabel(frozen?.decision)}</p>
            </div>
            <div className="rounded bg-surface-2 p-3">
              <p className="text-[12px] uppercase tracking-wide text-ink-3">After the event</p>
              <p className="font-medium text-ink">{s.revisedDecision ? actionLabel(s.revisedDecision) : "Not revised"}</p>
              {s.revisedReason ? <p className="mt-1 text-ink-2">{s.revisedReason}</p> : null}
            </div>
          </div>
          <p className="mt-3 text-[12px] font-medium uppercase tracking-wide text-ink-3">Defensible range</p>
          <ul className="mt-1 space-y-1 text-[13px]">
            {data.defensible.map((d) => (
              <li key={d.decision}>
                <span className="font-medium text-ink">{d.decision}</span> <span className="text-ink-2">— {d.when}</span>
              </li>
            ))}
          </ul>
        </Card>
        {data.deck ? <DeckReading deck={data.deck} /> : null}
        <Card title="The discrepancy in the file">
          <p className="text-[14px] font-medium text-ink">{data.discrepancy.title}</p>
          <p className="mt-1 text-[13px] text-ink-2">{data.discrepancy.resolution}</p>
          {data.stressTests.length ? (
            <>
              <p className="mt-3 text-[12px] font-medium uppercase tracking-wide text-ink-3">Your frozen terms under the event</p>
              <ul className="mt-1 space-y-1 text-[13px]">
                {data.stressTests.map((t) => (
                  <li key={t.id} className={t.pass ? "text-success" : "text-danger"}>
                    {t.pass ? "✓" : "✗"} {t.label}: {fmt(t.actual, t.unit)}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Card>
      </div>

      <Card title="Checkpoint review">
        <ol className="space-y-3">
          {data.checkpoints.map((cp, i) => {
            const r = cp.result;
            const item = score?.items.find((x) => x.id === cp.id);
            return (
              <li key={cp.id} className="rounded border border-border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12px] text-ink-3">{i + 1}.</span>
                  <p className="text-[14px] text-ink">{cp.prompt}</p>
                  {item ? (
                    <Badge tone={item.earned >= item.possible * 0.75 ? "success" : item.earned > 0 ? "warn" : "danger"}>
                      {item.earned.toFixed(1)} / {item.possible}
                      {item.selfAssessed ? " · self" : ""}
                    </Badge>
                  ) : null}
                  {cp.hints ? <Badge tone="neutral">{cp.hints} hint{cp.hints > 1 ? "s" : ""}</Badge> : null}
                  {r?.revealed ? <Badge tone="warn">Revealed</Badge> : null}
                </div>
                {item?.note ? <p className="mt-1 text-[13px] text-ink-2">{item.note}</p> : null}
                <details className="mt-2">
                  <summary className="cursor-pointer text-[13px] text-accent">{cp.kind === "text" ? "Sample answer" : "Worked answer"}</summary>
                  <p className="mt-1 whitespace-pre-line rounded bg-surface-2 p-2 text-[13px] text-ink">{cp.sample ?? cp.worked}</p>
                  {cp.sample && cp.worked ? <p className="mt-1 whitespace-pre-line text-[13px] text-ink-2">{cp.worked}</p> : null}
                </details>
              </li>
            );
          })}
        </ol>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Questions you didn't ask">
          {data.missedDiligence.length ? (
            <ul className="space-y-2 text-[13px]">
              {data.missedDiligence.map((d) => (
                <li key={d.id}>
                  <p className="text-ink">{d.question}</p>
                  <p className="text-ink-2">{d.why}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-success">You asked every high-value question.</p>
          )}
        </Card>
        <Card title="Practice next">
          {data.drills.length ? (
            <ul className="flex flex-wrap gap-2">
              {data.drills.map((d) => (
                <li key={d}>
                  <Link href={`/lab/drills?concept=${d}`} className="rounded-full border border-border px-3 py-1 text-[13px] text-accent hover:bg-accent-tint">
                    {d.replace(/_/g, " ")} drill →
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-ink-2">No weak spots in the graded math. Try interview mode next.</p>
          )}
        </Card>
      </div>

      {data.challenges.length ? (
        <Card title="Committee review">
          <ul className="space-y-3 text-[13px]">
            {data.challenges.map((ch) => (
              <li key={ch.id}>
                <p className="text-ink">{ch.prompt}</p>
                {ch.answer ? <p className="text-ink-3">Answer: {fmt(ch.answer.value, ch.answer.unit)}</p> : null}
                <p className="mt-1 rounded bg-surface-2 p-2 text-ink-2">{ch.guide}</p>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {data.negotiation.length ? (
        <Card title="Negotiation log">
          <ol className="space-y-2 text-[13px]">
            {data.negotiation.map((n, i) => (
              <li key={i}>
                <Badge tone={n.outcome === "accept" ? "success" : n.outcome === "counter" ? "warn" : "danger"}>{n.outcome}</Badge> <span className="text-ink">{n.message}</span>
                <p className="text-ink-3">Why: {n.why}</p>
              </li>
            ))}
          </ol>
        </Card>
      ) : null}

      <Card title="Interview questions on this deal">
        <ul className="space-y-2">
          {data.interview.map((q) => (
            <li key={q.q}>
              <details className="rounded border border-border p-2">
                <summary className={cn("cursor-pointer text-[14px] text-ink")}>{q.q}</summary>
                <p className="mt-1 text-[13px] text-ink-2">{q.a}</p>
              </details>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/** How the student's flags in the seller deck line up with where the deck contradicts itself. Feedback only, not scored. */
function DeckReading({ deck }: { deck: NonNullable<DebriefData["deck"]> }) {
  const { openDeck } = useLab();
  const seen = new Set<string>();
  const rows = deck.evidence.filter((e) => (seen.has(e.anchor) ? false : (seen.add(e.anchor), true)));
  return (
    <Card title="Reading the seller's deck" action={<Badge tone={deck.found === deck.of ? "success" : deck.found ? "warn" : "danger"}>{deck.found} of {deck.of} found</Badge>}>
      <p className="text-[13px] text-ink-2">{deck.summary}</p>
      <p className="mt-2 text-[12px] text-ink-3">
        You flagged {deck.flags} passage{deck.flags === 1 ? "" : "s"}; {deck.other} didn&apos;t touch the evidence below. Feedback only; it isn&apos;t scored.
      </p>
      <ul className="mt-3 space-y-1.5 text-[13px]" aria-label="Where the deck tells on itself">
        {rows.map((e) => {
          const found = deck.evidence.some((x) => x.anchor === e.anchor && x.found);
          return (
            <li key={e.anchor} className="flex items-start justify-between gap-2">
              <span className={found ? "text-success" : "text-danger"}>
                {found ? "✓" : "✗"} <span className="text-ink">&ldquo;{e.anchor}&rdquo;</span>
              </span>
              <button type="button" onClick={() => openDeck(e.page)} className="shrink-0 text-[12px] text-accent hover:underline">
                Page {e.page} ↗
              </button>
            </li>
          );
        })}
      </ul>
      {deck.redHerrings.length ? (
        <>
          <p className="mt-3 text-[12px] font-medium uppercase tracking-wide text-ink-3">Looks aggressive, but holds up</p>
          <ul className="mt-1 space-y-1 text-[13px]">
            {deck.redHerrings.map((r) => (
              <li key={r.item}>
                <span className="font-medium text-ink">{r.item}.</span> <span className="text-ink-2">{r.why}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <Button className="mt-3" size="sm" variant="secondary" onClick={() => openDeck()}>
        <BookOpen className="h-3.5 w-3.5" /> Review the deck with answers
      </Button>
    </Card>
  );
}
