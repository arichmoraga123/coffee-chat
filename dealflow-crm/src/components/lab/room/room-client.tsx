"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Copy, Handshake, Trophy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { fmt } from "@/lib/lab/format";
import type { InputSpec, Inputs } from "@/lib/lab/types";
import type { RoomView } from "@/lib/lab/rooms-server";
import { NumberField } from "../runner/shared";
import { useRoom } from "./use-room";
import { KIND_LABEL, MemberBoard, RoomChat } from "./room-shared";

export type CaseInfo = {
  id: string;
  title: string;
  company: string;
  proposal: string;
  seatLabel: string;
  counterparty: { name: string; role: string; priorities: string[]; walkAway: string };
  termSpecs: InputSpec[];
  proposed: Inputs;
};

const KIND_HELP: Record<string, string> = {
  team: "One shared model. Edits sync every few seconds; if two of you change the same number, the latest edit wins. Anyone can submit for the team, and everyone gets the score.",
  duel: "Same deal, separate models. You'll see the others' terms once you've frozen your own, and their scores once you've submitted.",
  syndicate: "Different seats on one company. Each seat has its own model and mandate; the board shows every seat's decision and terms as they freeze.",
  negotiate: "The underwriter's offers go to the counterparty instead of the scripted negotiator. The counterparty answers within private limits and is scored too.",
};

export function RoomClient({ roomId, info }: { roomId: string; info: CaseInfo }) {
  const { view, messages, error, send, refresh } = useRoom(roomId);
  if (error && !view) return <p className="text-[14px] text-danger">{error}</p>;
  if (!view) return <p className="text-[14px] text-ink-3">Loading the room…</p>;
  const me = view.members.find((m) => m.self)!;
  const invite = typeof window !== "undefined" ? `${window.location.origin}/lab/join/${view.room.code}` : `/lab/join/${view.room.code}`;
  const isCp = view.me.role === "counterparty";
  const others = view.members.filter((m) => !m.self);
  const allSubmitted = view.members.filter((m) => m.role !== "counterparty").every((m) => m.status === "submitted");

  return (
    <div className="space-y-6">
      <PageHeader title={`${KIND_LABEL[view.room.kind]}: ${info.title}`} subtitle={KIND_HELP[view.room.kind]} crumbs={[{ label: "Underwriting Lab", href: "/lab" }, { label: info.title, href: `/lab/${info.id}` }, { label: "Room" }]} sectionTabs={false} />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-center gap-3 p-4">
              <div>
                <p className="text-[12px] text-ink-3">Room code</p>
                <p className="font-mono text-[22px] font-semibold tracking-[0.2em] text-ink" data-testid="room-code">
                  {view.room.code}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(invite).then(
                    () => toast.success("Invite link copied"),
                    () => toast.error("Copy failed. Share the code instead."),
                  );
                }}
              >
                <Copy className="h-3.5 w-3.5" /> Copy invite link
              </Button>
              <span className="text-[13px] text-ink-3">
                {view.members.length} in the room{others.length ? "" : " · waiting for classmates"}
              </span>
              {!isCp && view.me.attemptId ? (
                <Button className="ml-auto" asChild>
                  <Link href={`/lab/a/${view.me.attemptId}`}>
                    {me.status === "submitted" ? "Open the debrief" : view.room.kind === "team" ? "Open the team model" : "Open my model"} <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              ) : null}
            </div>
          </Card>

          {isCp ? <CounterpartyConsole view={view} info={info} roomId={roomId} onDone={refresh} /> : null}

          {view.room.kind === "negotiate" && !isCp ? <SeatNegotiationNote view={view} info={info} /> : null}

          <Card title={view.room.kind === "syndicate" ? "Deal board" : view.room.kind === "duel" ? "Standings" : "Who's here"}>
            <MemberBoard view={view} />
          </Card>

          {view.room.kind === "duel" && allSubmitted && view.members.length > 1 ? <DuelResult view={view} /> : null}
        </div>
        <aside className="lg:sticky lg:top-4 lg:self-start">
          <Card title="Room chat">
            <RoomChat className="h-[460px]" messages={messages} onSend={send} meId={view.me.userId} />
          </Card>
        </aside>
      </div>
    </div>
  );
}

function DuelResult({ view }: { view: RoomView }) {
  const ranked = [...view.members].filter((m) => m.score !== null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  if (!ranked.length) return null;
  return (
    <Card title="Result">
      <ol className="space-y-2">
        {ranked.map((m, i) => (
          <li key={m.userId} className={cn("flex items-center justify-between rounded border p-2 text-[14px]", i === 0 ? "border-accent bg-accent-tint/40" : "border-border")}>
            <span className="flex items-center gap-2">
              {i === 0 ? <Trophy className="h-4 w-4 text-accent" /> : <span className="w-4 text-center text-ink-3">{i + 1}</span>}
              <span className="font-medium text-ink">{m.name}</span>
              {m.frozen && !("hidden" in m.frozen) ? <span className="text-[12px] text-ink-3">{m.frozen.decisionLabel}</span> : null}
            </span>
            <span className="tabular-nums font-semibold text-ink">{m.score?.toFixed(0)}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[12px] text-ink-3">Compare decisions in each debrief: the same facts often lead to different, defensible terms.</p>
    </Card>
  );
}

function OfferList({ view, showLimits }: { view: RoomView; showLimits: boolean }) {
  const offers = view.negotiation?.offers ?? [];
  if (!offers.length) return <p className="text-[13px] text-ink-3">No offers yet.</p>;
  return (
    <ol className="space-y-2">
      {offers.map((o, i) => (
        <li key={o.at} className="rounded border border-border p-2 text-[13px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-ink-3">Round {i + 1}</span>
            <Badge tone={o.outcome === "accept" ? "success" : o.outcome === "counter" ? "warn" : o.outcome === "pending" ? "info" : "danger"}>{o.outcome === "pending" ? "Waiting for reply" : o.outcome === "accept" ? "Accepted" : o.outcome === "counter" ? "Countered" : "Rejected"}</Badge>
            {showLimits && o.limit ? <Badge tone={o.limit.outcome === "accept" ? "success" : "danger"}>{o.limit.outcome === "accept" ? "Within your limits" : "Outside your limits"}</Badge> : null}
          </div>
          <p className="mt-1 text-ink">Offer: {o.text || "No change to terms"}</p>
          {showLimits && o.limit && o.limit.outcome !== "accept" ? <p className="text-[12px] text-danger">{o.limit.why}</p> : null}
          {o.outcome !== "pending" ? (
            <p className="text-ink-2">
              Reply: “{o.message}”{o.counterText ? ` · Counter: ${o.counterText}` : ""}
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function SeatNegotiationNote({ view, info }: { view: RoomView; info: CaseInfo }) {
  const cp = view.members.find((m) => m.role === "counterparty");
  return (
    <Card title="Negotiation">
      <p className="mb-3 text-[13px] text-ink-2">
        {cp ? `${cp.name} is playing ${info.counterparty.name}. Propose terms from the Terms step of your model; replies show up there and here.` : `Nobody is playing ${info.counterparty.name} yet, so offers get the scripted reply until a classmate joins as the counterparty.`}
      </p>
      <OfferList view={view} showLimits={false} />
    </Card>
  );
}

function CounterpartyConsole({ view, info, roomId, onDone }: { view: RoomView; info: CaseInfo; roomId: string; onDone: () => Promise<void> }) {
  const neg = view.negotiation;
  const pending = neg?.offers.at(-1)?.outcome === "pending" ? neg.offers.at(-1)! : null;
  const seat = view.members.find((m) => m.role === "seat");
  const [outcome, setOutcome] = useState<"accept" | "counter" | "reject">("counter");
  const [message, setMessage] = useState("");
  const [counter, setCounter] = useState<Inputs>({});
  const [busy, setBusy] = useState(false);
  const base = pending ? { ...info.proposed, ...pending.terms } : info.proposed;
  async function reply() {
    setBusy(true);
    const res = await fetch(`/api/lab/rooms/${roomId}/reply`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ outcome, message, counter: outcome === "counter" ? { ...base, ...counter } : undefined }) });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res.ok) return toast.error(body.error ?? "Couldn't send the reply.");
    setMessage("");
    setCounter({});
    toast.success("Reply sent.");
    await onDone();
  }
  return (
    <>
      <Card title={`Your role: ${info.counterparty.name}`}>
        <div className="space-y-2 text-[13px]">
          <p className="text-ink-2">{info.counterparty.role}. You&apos;re across the table from {seat ? seat.name : "the underwriter"} ({info.seatLabel}).</p>
          <p className="text-ink">{info.proposal}</p>
          <div>
            <p className="font-medium text-ink">What you want</p>
            <ul className="list-disc pl-5 text-ink-2">
              {info.counterparty.priorities.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
          <p className="rounded bg-warn-bg/60 p-2 text-ink">
            <span className="font-medium">Private limits (don&apos;t share):</span> {info.counterparty.walkAway}
          </p>
          <p className="text-ink-3">
            Your opening terms: {info.termSpecs.map((s) => `${s.label} ${fmt(info.proposed[s.key], s.unit)}`).join(" · ")}
          </p>
        </div>
      </Card>
      <Card title="Offers">
        <OfferList view={view} showLimits />
        {pending ? (
          <div className="mt-4 space-y-3 rounded border border-accent/40 p-3">
            <p className="flex items-center gap-2 text-[14px] font-medium text-ink">
              <Handshake className="h-4 w-4 text-accent" /> Reply to the offer
            </p>
            <div role="radiogroup" aria-label="Your answer" className="flex flex-wrap gap-2">
              {(["accept", "counter", "reject"] as const).map((o) => (
                <label key={o} className={cn("flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[13px]", outcome === o ? "border-accent bg-accent-tint" : "border-border")}>
                  <input type="radio" name="cpOutcome" checked={outcome === o} onChange={() => setOutcome(o)} /> {o === "accept" ? "Accept" : o === "counter" ? "Counter" : "Reject"}
                </label>
              ))}
            </div>
            {outcome === "counter" ? (
              <div className="grid gap-2 md:grid-cols-2">
                {info.termSpecs.map((spec) => (
                  <NumberField key={spec.key} spec={spec} value={counter[spec.key] ?? base[spec.key]} onChange={(v) => setCounter((c) => ({ ...c, [spec.key]: v }))} />
                ))}
              </div>
            ) : null}
            <Textarea aria-label="Message to the underwriter" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={600} placeholder={outcome === "accept" ? "Agreed. Let's paper it." : outcome === "counter" ? "Explain your counter." : "Why not?"} className="min-h-20" />
            <Button onClick={reply} disabled={busy}>
              Send reply
            </Button>
          </div>
        ) : neg?.offers.length ? null : (
          <p className="mt-2 text-[13px] text-ink-3">When the underwriter proposes terms, they&apos;ll appear here for your reply.</p>
        )}
      </Card>
      {neg?.counterpartyScore ? (
        <Card title={`Your score: ${neg.counterpartyScore.total.toFixed(0)} / 100`}>
          <ul className="space-y-1.5 text-[13px]">
            {neg.counterpartyScore.items.map((it) => (
              <li key={it.id} className="flex justify-between gap-3">
                <span>
                  <span className="font-medium text-ink">{it.label}</span>
                  <span className="block text-ink-3">{it.note}</span>
                </span>
                <span className="tabular-nums text-ink">
                  {it.earned}/{it.possible}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
