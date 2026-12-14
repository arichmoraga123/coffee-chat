"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { STRATEGY_LABELS, type Seat, type StrategyId } from "@/lib/lab/types";
import { startAttempt } from "./runner/debrief";
import { StartRoom } from "./room/start-room";

type Summary = { id: string; company: string; title: string; strategy: StrategyId; seat: Seat; industry: string; difficulty: number; minutes: number; skills: string[]; tagline: string; proposal: string; asOf: string; units: string; exhibits: number; checkpoints: number };
type Row = { id: string; caseId: string; mode: string; status: string; score: number | null; updatedAt: string };

const MODES = [
  { id: "guided", label: "Guided", body: "Hints, worked answers after each try, explanations as you go." },
  { id: "independent", label: "Independent", body: "Hints on request. Worked answers only once you're right or reveal." },
  { id: "interview", label: "Interview", body: "Timed. No hints, three management questions, answers in the debrief." },
  { id: "sandbox", label: "Sandbox", body: "Not scored. Explore every scenario freely." },
] as const;
const LIMITS = [10, 20, 30, 45, null] as const;

export function CaseStart({ c, linked, attempts, rooms }: { c: Summary; linked: { id: string; seat: string } | null; attempts: Row[]; rooms: { counterpartyName: string; groupLabel: string | null } }) {
  const router = useRouter();
  const [mode, setMode] = useState<(typeof MODES)[number]["id"]>("guided");
  const [limit, setLimit] = useState<number | null>(30);
  const [busy, setBusy] = useState(false);
  const mine = attempts.filter((a) => a.caseId === c.id);
  const active = mine.find((a) => a.status === "active" && a.mode === mode);
  const linkedDone = linked ? attempts.find((a) => a.caseId === linked.id && a.mode !== "sandbox") : null;

  async function start(fresh: boolean, extra: Record<string, unknown> = {}) {
    setBusy(true);
    const id = await startAttempt({ caseId: c.id, mode, timeLimitMin: mode === "interview" ? limit : null, fresh, ...extra });
    setBusy(false);
    if (id) router.push(`/lab/a/${id}`);
  }

  return (
    <div className="space-y-6">
      <PageHeader title={c.company} subtitle={c.tagline} crumbs={[{ label: "Underwriting Lab", href: "/lab" }, { label: c.company }]} sectionTabs={false} />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Card>
            <div className="space-y-3 p-5">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="accent">{STRATEGY_LABELS[c.strategy]}</Badge>
                <Badge tone="neutral">{c.seat.label}</Badge>
                <Badge tone="neutral">{c.minutes} min</Badge>
                <Badge tone="neutral">{c.exhibits} exhibits</Badge>
                <Badge tone="neutral">{c.checkpoints} checkpoints</Badge>
              </div>
              <p className="text-[15px] leading-relaxed text-ink">{c.proposal}</p>
              <p className="text-[13px] text-ink-2">
                <span className="font-medium text-ink">Your decision:</span> {c.seat.decision}
              </p>
              <p className="text-[12px] text-ink-3">
                {c.industry} · as of {c.asOf} · {c.units}. All companies, people and documents are fictional.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {c.skills.map((s) => (
                  <span key={s} className="rounded-full bg-surface-2 px-2 py-0.5 text-[12px] text-ink-2">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          </Card>
          <Card title="Choose a mode">
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Mode">
              {MODES.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} onClick={() => setMode(m.id)} className={cn("rounded-[var(--radius)] border p-3 text-left", mode === m.id ? "border-accent bg-accent-tint" : "border-border hover:border-border-strong")}>
                  <span className="block text-[14px] font-medium text-ink">{m.label}</span>
                  <span className="text-[13px] text-ink-2">{m.body}</span>
                </button>
              ))}
            </div>
            {mode === "interview" ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-ink-2" role="radiogroup" aria-label="Time limit">
                Time limit:
                {LIMITS.map((l) => (
                  <button key={String(l)} type="button" role="radio" aria-checked={limit === l} onClick={() => setLimit(l)} className={cn("rounded-full border px-3 py-1", limit === l ? "border-accent bg-accent text-on-accent" : "border-border")}>
                    {l ? `${l} min` : "Untimed"}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2">
              {active ? (
                <>
                  <Button variant="primary" onClick={() => router.push(`/lab/a/${active.id}`)}>
                    <Play className="h-4 w-4" /> Resume {mode}
                  </Button>
                  <Button variant="secondary" onClick={() => start(true)} disabled={busy}>
                    Start over
                  </Button>
                </>
              ) : (
                <Button variant="primary" onClick={() => start(false)} disabled={busy}>
                  <Play className="h-4 w-4" /> Start
                </Button>
              )}
            </div>
          </Card>
        </div>
        <aside className="space-y-4">
          {linked ? (
            <Card title="Other side of the table">
              <p className="text-[13px] text-ink-2">The same company from the {linked.seat.toLowerCase()} seat. Starting it from a finished attempt here carries over your bridge decisions, pins and terms.</p>
              <Button className="mt-3 w-full" variant="secondary" asChild>
                <Link href={`/lab/${linked.id}`}>
                  <ArrowLeftRight className="h-4 w-4" /> {linked.seat} seat{linkedDone ? " (you've played it)" : ""}
                </Link>
              </Button>
              {linkedDone ? (
                <Button className="mt-2 w-full" variant="ghost" onClick={() => start(true, { fromAttemptId: linkedDone.id })} disabled={busy}>
                  Start here with my {linked.seat.toLowerCase()} work
                </Button>
              ) : null}
            </Card>
          ) : null}
          <StartRoom caseId={c.id} seatLabel={c.seat.label} counterpartyName={rooms.counterpartyName} hasGroup={Boolean(rooms.groupLabel)} groupLabel={rooms.groupLabel} />
          <Card title="Your attempts">
            {mine.length ? (
              <ul className="space-y-2">
                {mine.map((a) => (
                  <li key={a.id}>
                    <Link href={`/lab/a/${a.id}`} className="flex items-center justify-between rounded border border-border p-2 text-[13px] hover:border-border-strong">
                      <span>
                        <span className="capitalize text-ink">{a.mode}</span>
                        <span className="block text-[12px] text-ink-3">{new Date(a.updatedAt).toLocaleString()}</span>
                      </span>
                      {a.status === "submitted" ? <Badge tone={a.score !== null ? "success" : "neutral"}>{a.score !== null ? a.score.toFixed(0) : "Done"}</Badge> : <Badge tone="warn">In progress</Badge>}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-ink-3">None yet.</p>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
