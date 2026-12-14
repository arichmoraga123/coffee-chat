"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Dices, Dumbbell, Search, Target } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { JoinRoom } from "./room/start-room";
import { KIND_LABEL } from "./room/room-shared";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { STRATEGY_LABELS, type StrategyId } from "@/lib/lab/types";
import { DRILL_CONCEPTS } from "@/lib/lab/drills";
import { weakestSkill, type SkillProgress } from "@/lib/lab/progress";

export type CaseCard = {
  id: string;
  title: string;
  company: string;
  seat: string;
  strategy: StrategyId;
  specialty: string | null;
  track: StrategyId;
  industry: string;
  difficulty: 1 | 2 | 3;
  minutes: number;
  skills: string[];
  tagline: string;
  linkedCaseId: string | null;
  activeAttemptId: string | null;
  best: number | null;
  attempts: number;
};
type Recent = { id: string; caseId: string; title: string; seat: string; mode: string; status: string; score: number | null; updatedAt: string };

const DIFF = { 1: "Intro", 2: "Core", 3: "Advanced" } as const;

export type RoomCard = { id: string; code: string; kind: string; caseTitle: string; seat: string; members: number };

export function LabLibrary({ cards, progress, recent, rooms = [] }: { cards: CaseCard[]; progress: SkillProgress[]; recent: Recent[]; rooms?: RoomCard[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [track, setTrack] = useState<string>("all");
  const [specialty, setSpecialty] = useState<string>("all");
  const [difficulty, setDifficulty] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  // Specialist cases sit under their nearest core track; the specialty filter narrows within a track.
  const tracks = useMemo(() => [...new Set(cards.map((c) => c.track))], [cards]);
  const specialties = useMemo(() => [...new Set(cards.filter((c) => c.strategy !== c.track && (track === "all" || c.track === track)).map((c) => c.strategy))], [cards, track]);
  const shown = cards.filter((c) => {
    if (track !== "all" && c.track !== track) return false;
    if (specialty === "core" && c.strategy !== c.track) return false;
    if (specialty !== "all" && specialty !== "core" && c.strategy !== specialty) return false;
    if (difficulty !== "all" && String(c.difficulty) !== difficulty) return false;
    if (status === "new" && c.attempts > 0) return false;
    if (status === "progress" && !c.activeAttemptId) return false;
    if (status === "done" && c.best === null) return false;
    const t = q.trim().toLowerCase();
    if (t && ![c.company, c.title, c.seat, c.industry, c.tagline, STRATEGY_LABELS[c.strategy], STRATEGY_LABELS[c.track], ...c.skills].join(" ").toLowerCase().includes(t)) return false;
    return true;
  });
  const unseen = cards.filter((c) => c.attempts === 0);
  const weak = weakestSkill(progress);
  const weakDrill = weak ? DRILL_CONCEPTS.find((d) => d.skill === weak.skill) : null;
  const weakCase = weak ? cards.find((c) => c.skills.includes(weak.skill)) : null;
  const mastered = progress.filter((p) => p.mastered).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Underwriting Lab"
        subtitle="Fictional deals, real decisions. Read the file, build the numbers, negotiate, react to new facts and defend it to committee."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={!unseen.length} onClick={() => unseen.length && router.push(`/lab/${unseen[Math.floor(Math.random() * unseen.length)].id}`)}>
              <Dices className="h-4 w-4" /> Random unseen case
            </Button>
            <Button variant="secondary" asChild>
              <Link href="/lab/drills">
                <Dumbbell className="h-4 w-4" /> Drills
              </Link>
            </Button>
          </div>
        }
      />

      <Card title="Deal rooms">
        <div className="flex flex-wrap items-start gap-6">
          <div className="max-w-sm space-y-1">
            <p className="text-[13px] text-ink-2">Work a deal with classmates: share one model, race on the same case, take different seats on one company, or play the counterparty. Open a room from any case page, or join with a code.</p>
            <JoinRoom />
          </div>
          {rooms.length ? (
            <ul className="grid flex-1 gap-2 md:grid-cols-2" aria-label="Your deal rooms">
              {rooms.map((r) => (
                <li key={r.id}>
                  <Link href={`/lab/room/${r.id}`} className="flex items-center justify-between rounded-[var(--radius)] border border-border p-3 hover:border-border-strong">
                    <span>
                      <span className="block text-[14px] font-medium text-ink">{r.caseTitle}</span>
                      <span className="text-[12px] text-ink-3">
                        {KIND_LABEL[r.kind] ?? r.kind} · {r.seat} · {r.members} in · {r.code}
                      </span>
                    </span>
                    <span className="text-[13px] text-accent">Enter →</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </Card>

      {recent.some((r) => r.status === "active") ? (
        <Card title="Pick up where you left off">
          <ul className="grid gap-2 md:grid-cols-2">
            {recent
              .filter((r) => r.status === "active")
              .slice(0, 4)
              .map((r) => (
                <li key={r.id}>
                  <Link href={`/lab/a/${r.id}`} className="flex items-center justify-between rounded-[var(--radius)] border border-border p-3 hover:border-border-strong">
                    <span>
                      <span className="block text-[14px] font-medium text-ink">
                        {r.title} · {r.seat}
                      </span>
                      <span className="text-[12px] text-ink-3">
                        {r.mode} · saved {new Date(r.updatedAt).toLocaleDateString()}
                      </span>
                    </span>
                    <span className="text-[13px] text-accent">Resume →</span>
                  </Link>
                </li>
              ))}
          </ul>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-ink-3" />
              <input aria-label="Search cases" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company, skill or strategy" className="h-9 w-full rounded-[var(--radius)] border border-border-strong bg-surface pl-8 pr-2 text-sm" />
            </label>
            <select
              aria-label="Track"
              value={track}
              onChange={(e) => {
                setTrack(e.target.value);
                setSpecialty("all");
              }}
              className="h-9 rounded-[var(--radius)] border border-border-strong bg-surface px-2 text-sm"
            >
              <option value="all">All tracks</option>
              {tracks.map((s) => (
                <option key={s} value={s}>
                  {STRATEGY_LABELS[s]}
                </option>
              ))}
            </select>
            <select aria-label="Specialty" value={specialty} onChange={(e) => setSpecialty(e.target.value)} className="h-9 rounded-[var(--radius)] border border-border-strong bg-surface px-2 text-sm">
              <option value="all">Core and specialty</option>
              <option value="core">Core cases only</option>
              {specialties.map((s) => (
                <option key={s} value={s}>
                  {STRATEGY_LABELS[s]}
                </option>
              ))}
            </select>
            <select aria-label="Difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="h-9 rounded-[var(--radius)] border border-border-strong bg-surface px-2 text-sm">
              <option value="all">Any level</option>
              <option value="1">Intro</option>
              <option value="2">Core</option>
              <option value="3">Advanced</option>
            </select>
            <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 rounded-[var(--radius)] border border-border-strong bg-surface px-2 text-sm">
              <option value="all">Any status</option>
              <option value="new">Not started</option>
              <option value="progress">In progress</option>
              <option value="done">Completed</option>
            </select>
          </div>
          {shown.length ? (
            <ul className="grid gap-3 md:grid-cols-2" aria-label="Cases">
              {shown.map((c) => (
                <li key={c.id}>
                  <Link href={`/lab/${c.id}`} className="flex h-full flex-col gap-2 rounded-[var(--radius-lg)] border border-border bg-surface p-4 transition-colors hover:border-border-strong">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="accent">{STRATEGY_LABELS[c.track]}</Badge>
                      {c.strategy !== c.track ? <Badge tone="info">Specialty · {STRATEGY_LABELS[c.strategy]}</Badge> : null}
                      <Badge tone="neutral">{c.seat}</Badge>
                      <Badge tone="neutral">{DIFF[c.difficulty]}</Badge>
                      {c.best !== null ? <Badge tone="success">Best {c.best.toFixed(0)}</Badge> : c.activeAttemptId ? <Badge tone="warn">In progress</Badge> : null}
                    </div>
                    <p className="text-[16px] font-semibold text-ink">{c.company}</p>
                    <p className="text-[13px] text-ink-2">{c.tagline}</p>
                    <p className="mt-auto flex items-center gap-3 text-[12px] text-ink-3">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" /> {c.minutes} min
                      </span>
                      <span>{c.industry}</span>
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No cases match" description="Clear a filter or search for a skill." />
          )}
        </div>
        <aside className="space-y-4">
          <Card title="Skills" action={<span className="text-ink-3">{mastered} mastered</span>}>
            {progress.length ? (
              <ul className="space-y-2.5">
                {progress.slice(0, 10).map((p) => (
                  <li key={p.skill}>
                    <div className="mb-1 flex justify-between text-[13px]">
                      <span className="text-ink">{p.skill}</span>
                      <span className={cn("text-[12px]", p.mastered ? "text-success" : "text-ink-3")}>{p.mastered ? "Mastered" : `${p.correct}/${p.attempts}`}</span>
                    </div>
                    <ProgressBar value={p.correct} max={Math.max(1, p.attempts)} size="sm" />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-ink-2">Finish a checkpoint or drill to start tracking skills. A skill counts as mastered after correct, unaided work on two different cases or drills.</p>
            )}
            {weak ? (
              <Button className="mt-3 w-full" variant="secondary" onClick={() => router.push(weakDrill ? `/lab/drills?concept=${weakDrill.id}` : weakCase ? `/lab/${weakCase.id}` : "/lab/drills")}>
                <Target className="h-4 w-4" /> Retry weakest: {weak.skill}
              </Button>
            ) : null}
          </Card>
          <Card title="How it works">
            <ol className="list-decimal space-y-1 pl-4 text-[13px] text-ink-2">
              <li>Brief: one decision, one mandate.</li>
              <li>Deal room: pin evidence, test add-backs, ask management.</li>
              <li>Model: predict, then build and stress the numbers.</li>
              <li>Terms: negotiate and freeze.</li>
              <li>Event: new facts arrive. Revise or hold.</li>
              <li>Committee: defend it. Debrief shows every answer.</li>
            </ol>
          </Card>
        </aside>
      </div>
    </div>
  );
}
