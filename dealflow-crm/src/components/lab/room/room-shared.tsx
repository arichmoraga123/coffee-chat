"use client";

import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { RoomView } from "@/lib/lab/rooms-server";
import type { RoomMessage } from "./use-room";

export const STAGE_LABEL: Record<string, string> = { brief: "Brief", diligence: "Deal room", model: "Model", terms: "Terms", event: "Event", committee: "Committee", debrief: "Debrief" };
export const KIND_LABEL: Record<string, string> = { team: "Deal team", duel: "Head-to-head", syndicate: "Syndicate", negotiate: "Negotiation" };

export function MemberBoard({ view }: { view: RoomView }) {
  return (
    <ul className="divide-y divide-border">
      {view.members.map((m) => (
        <li key={m.userId} className="flex flex-wrap items-start gap-3 py-3">
          <span className="relative">
            <Avatar name={m.name} size={34} />
            <span className={cn("absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface", m.online ? "bg-success" : "bg-ink-3/40")} aria-label={m.online ? "Online" : "Away"} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-medium text-ink">
              {m.name}
              {m.self ? <span className="text-ink-3"> (you)</span> : null}
            </p>
            <p className="text-[12px] text-ink-3">
              {m.seatLabel}
              {view.room.kind === "syndicate" ? ` · ${m.caseTitle}` : ""}
            </p>
            {m.frozen && "hidden" in m.frozen ? (
              <p className="mt-1 text-[12px] text-ink-3">Terms frozen. You&apos;ll see them once you freeze yours.</p>
            ) : m.frozen ? (
              <p className="mt-1 text-[13px] text-ink-2">
                <span className="font-medium text-ink">{m.frozen.decisionLabel}</span>
                {m.frozen.text ? ` · ${m.frozen.text}` : ""}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {m.role === "counterparty" ? <Badge tone="warn">Counterparty</Badge> : null}
            {m.status === "submitted" ? <Badge tone="success">Submitted</Badge> : m.stage ? <Badge tone="neutral">{STAGE_LABEL[m.stage] ?? m.stage}</Badge> : null}
            {m.score !== null && m.score !== undefined ? <Badge tone="accent">{m.score.toFixed(0)} / 100</Badge> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function RoomChat({ messages, onSend, meId, className }: { messages: RoomMessage[]; onSend: (t: string) => Promise<boolean>; meId: string; className?: string }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);
  async function submit() {
    const t = text.trim();
    if (!t) return;
    setBusy(true);
    const ok = await onSend(t);
    setBusy(false);
    if (ok) setText("");
  }
  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <ol className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1" aria-label="Room messages" aria-live="polite">
        {messages.length ? null : <li className="text-[13px] text-ink-3">No messages yet. Say hi and split up the work.</li>}
        {messages.map((m) =>
          m.kind === "chat" ? (
            <li key={m.id} className={cn("max-w-[90%] rounded-[var(--radius)] px-3 py-2 text-[13px]", m.userId === meId ? "ml-auto bg-accent-tint text-ink" : "bg-surface-2 text-ink")}>
              <p className="text-[11px] font-semibold text-ink-3">{m.userId === meId ? "You" : m.name}</p>
              <p className="whitespace-pre-wrap break-words">{m.text}</p>
            </li>
          ) : (
            <li key={m.id} className="text-center text-[12px] text-ink-3">
              <span className="font-medium text-ink-2">{m.userId === meId ? "You" : m.name}</span> {m.kind === "reply" ? `replied: “${m.text}”` : m.text}
            </li>
          ),
        )}
        <div ref={end} />
      </ol>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Message the room" className="h-9 min-w-0 flex-1 rounded-[var(--radius)] border border-border-strong bg-surface px-3 text-sm" />
        <Button type="submit" size="sm" disabled={busy || !text.trim()} aria-label="Send">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
