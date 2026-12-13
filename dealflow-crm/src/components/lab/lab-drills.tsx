"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fmt, fromDisplayInput } from "@/lib/lab/format";
import type { Unit } from "@/lib/lab/types";
import { unitHint } from "./runner/shared";

type Concept = { id: string; title: string; skill: string };
type Result = { correct: boolean; feedback: string; answer: number; worked: string; explanation: string };

export function LabDrills({ concepts, concept, seed, drill, stats }: { concepts: Concept[]; concept: string; seed: number; drill: { title: string; prompt: string; givens: { label: string; value: number; unit: Unit }[]; unit: Unit }; stats: Record<string, { done: number; right: number }> }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const go = (c: string) => {
    // The server picks fresh numbers when no seed is given.
    if (c === concept) router.replace(`/lab/drills?concept=${c}&n=${seed}`);
    else router.push(`/lab/drills?concept=${c}`);
  };
  async function check() {
    const v = Number(value.replace(/[,$%x\s]/g, ""));
    if (!value.trim() || !Number.isFinite(v)) return setError("Enter a number.");
    setError(null);
    setBusy(true);
    const r = await fetch("/api/lab/drills", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ concept, seed, value: fromDisplayInput(v, drill.unit) }) });
    setBusy(false);
    const j = (await r.json().catch(() => ({}))) as Result & { error?: string };
    if (!r.ok) return setError(j.error ?? "Couldn't check that.");
    setRes(j);
  }
  return (
    <div className="space-y-6">
      <PageHeader title="Drills" subtitle="Two-minute problems with fresh numbers. Each one is graded on the server and counts toward skill mastery." crumbs={[{ label: "Underwriting Lab", href: "/lab" }, { label: "Drills" }]} sectionTabs={false} />
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <nav aria-label="Concepts" className="space-y-1">
          {concepts.map((c) => (
            <button key={c.id} type="button" onClick={() => go(c.id)} aria-current={c.id === concept ? "page" : undefined} className={cn("flex w-full items-center justify-between rounded-[var(--radius)] px-3 py-2 text-left text-[13px]", c.id === concept ? "bg-accent-tint font-medium text-accent" : "text-ink-2 hover:bg-surface-2")}>
              <span>{c.title}</span>
              {stats[c.id] ? (
                <span className="text-[11px] tabular-nums text-ink-3">
                  {stats[c.id].right}/{stats[c.id].done}
                </span>
              ) : null}
            </button>
          ))}
        </nav>
        <Card title={drill.title}>
          <p className="text-[15px] text-ink">{drill.prompt}</p>
          <table className="mt-3 w-full max-w-md text-[14px]">
            <tbody>
              {drill.givens.map((g) => (
                <tr key={g.label} className="border-t border-divider">
                  <td className="py-1.5 text-ink-2">{g.label}</td>
                  <td className="py-1.5 text-right tabular-nums text-ink">{fmt(g.value, g.unit, g.unit === "pct" ? 2 : undefined)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!res ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input aria-label="Your answer" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && check()} className="h-9 w-40 rounded-[var(--radius)] border border-border-strong bg-surface px-2 text-right text-sm tabular-nums" />
              <span className="text-[12px] text-ink-3">{unitHint(drill.unit)}</span>
              <Button variant="primary" onClick={check} disabled={busy}>
                Check
              </Button>
            </div>
          ) : (
            <div className={cn("mt-4 space-y-2 rounded-[var(--radius)] p-3 text-[14px]", res.correct ? "bg-success-bg" : "bg-surface-2")} aria-live="polite">
              <p className={cn("flex items-center gap-2 font-medium", res.correct ? "text-success" : "text-ink")}>
                {res.correct ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />} {res.correct ? "Correct" : res.feedback}
              </p>
              <p className="text-ink">Answer: {fmt(res.answer, drill.unit, 4)}</p>
              <p className="font-mono text-[13px] text-ink-2">{res.worked}</p>
              <p className="text-ink-2">{res.explanation}</p>
            </div>
          )}
          {error ? (
            <p role="alert" className="mt-2 text-[13px] text-danger">
              {error}
            </p>
          ) : null}
          <Button className="mt-4" variant="secondary" onClick={() => go(concept)}>
            <RefreshCw className="h-4 w-4" /> New numbers
          </Button>
        </Card>
      </div>
    </div>
  );
}
