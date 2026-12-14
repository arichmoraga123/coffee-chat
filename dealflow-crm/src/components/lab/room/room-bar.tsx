"use client";

import { useState } from "react";
import Link from "next/link";
import { MessageSquare, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { AttemptApi } from "../runner/use-attempt";
import { useRoom } from "./use-room";
import { KIND_LABEL, RoomChat, STAGE_LABEL } from "./room-shared";

export type RoomRef = { id: string; kind: string; code: string };

/**
 * Shown in the case runner when the attempt belongs to a deal room: who's here and where they are, the room chat,
 * and live sync (a teammate's save or a counterparty's reply pulls the newer attempt).
 */
export function RoomBar({ room, api }: { room: RoomRef; api: AttemptApi }) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const { view, messages, send } = useRoom(room.id, {
    onUpdate: (v, fresh) => {
      if (v.teamRev !== null && v.teamRev > api.getRev()) void api.pull();
      if (fresh.some((m) => m.kind === "reply")) void api.pull();
      const others = fresh.filter((m) => m.kind !== "activity" && m.userId !== v.me.userId).length;
      if (others) setUnread((n) => n + others);
    },
  });
  const others = view?.members.filter((m) => !m.self) ?? [];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius)] border border-accent/30 bg-accent-tint/40 px-3 py-2 text-[13px] print:hidden">
        <Users className="h-4 w-4 text-accent" />
        <span className="font-medium text-ink">{KIND_LABEL[room.kind] ?? "Room"}</span>
        <span className="text-ink-3">code {room.code}</span>
        <span className="flex flex-wrap items-center gap-2">
          {others.map((m) => (
            <span key={m.userId} className="flex items-center gap-1 rounded-full bg-surface px-2 py-0.5" title={`${m.name} · ${m.seatLabel}`}>
              <span className={cn("h-2 w-2 rounded-full", m.online ? "bg-success" : "bg-ink-3/40")} />
              <Avatar name={m.name} size={18} />
              <span className="text-ink-2">{m.name.split(" ")[0]}</span>
              <span className="text-ink-3">{m.status === "submitted" ? "submitted" : m.role === "counterparty" ? "counterparty" : m.stage ? (STAGE_LABEL[m.stage] ?? m.stage) : ""}</span>
            </span>
          ))}
          {view && !others.length ? <span className="text-ink-3">Waiting for classmates to join. Share the code.</span> : null}
        </span>
        <span className="ml-auto flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setOpen(true);
              setUnread(0);
            }}
          >
            <MessageSquare className="h-3.5 w-3.5" /> Chat{unread ? ` (${unread})` : ""}
          </Button>
          <Link href={`/lab/room/${room.id}`} className="text-accent hover:underline">
            Room board →
          </Link>
        </span>
      </div>
      {open ? (
        <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-border bg-surface p-4 shadow-xl" aria-label="Room chat">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-semibold text-ink">Room chat</p>
            <button type="button" aria-label="Close chat" onClick={() => setOpen(false)} className="rounded p-1 hover:bg-surface-2">
              <X className="h-4 w-4" />
            </button>
          </div>
          <RoomChat className="flex-1" messages={messages} onSend={send} meId={view?.me.userId ?? ""} />
        </aside>
      ) : null}
    </>
  );
}
