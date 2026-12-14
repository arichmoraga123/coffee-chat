"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogIn, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ROOM_KINDS, type RoomKind, type RoomMode } from "@/lib/lab/rooms";

/** "Play with classmates" on a case page: open a deal room and get a code to share. */
export function StartRoom({ caseId, seatLabel, counterpartyName, hasGroup, groupLabel }: { caseId: string; seatLabel: string; counterpartyName: string; hasGroup: boolean; groupLabel: string | null }) {
  const router = useRouter();
  const kinds = ROOM_KINDS.filter((k) => k.id !== "syndicate" || hasGroup);
  const [kind, setKind] = useState<RoomKind>("team");
  const [mode, setMode] = useState<RoomMode>("independent");
  const [role, setRole] = useState<"seat" | "counterparty">("seat");
  const [busy, setBusy] = useState(false);
  async function open() {
    setBusy(true);
    const res = await fetch("/api/lab/rooms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ caseId, kind, mode, role: kind === "negotiate" ? role : undefined }) });
    const body = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
    setBusy(false);
    if (!res.ok || !body.id) return toast.error(body.error ?? "Couldn't open a room.");
    router.push(`/lab/room/${body.id}`);
  }
  return (
    <Card title="Play with classmates">
      <fieldset className="space-y-2">
        <legend className="sr-only">Room type</legend>
        {kinds.map((k) => (
          <label key={k.id} className={cn("flex cursor-pointer gap-2 rounded-[var(--radius)] border p-2.5 text-[13px]", kind === k.id ? "border-accent bg-accent-tint/50" : "border-border hover:border-border-strong")}>
            <input type="radio" name="roomKind" value={k.id} checked={kind === k.id} onChange={() => setKind(k.id)} className="mt-0.5" />
            <span>
              <span className="block font-medium text-ink">
                {k.label} <span className="font-normal text-ink-3">· up to {k.max}</span>
              </span>
              <span className="text-ink-2">{k.id === "syndicate" && groupLabel ? `${k.blurb} ${groupLabel}.` : k.blurb}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {kind === "negotiate" ? (
        <div className="mt-3 space-y-1 text-[13px]">
          <p className="font-medium text-ink">Your side</p>
          <label className="flex items-center gap-2">
            <input type="radio" name="roomRole" checked={role === "seat"} onChange={() => setRole("seat")} /> {seatLabel}
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="roomRole" checked={role === "counterparty"} onChange={() => setRole("counterparty")} /> {counterpartyName} (counterparty)
          </label>
        </div>
      ) : null}
      {kind !== "negotiate" || role === "seat" ? (
        <label className="mt-3 flex items-center justify-between gap-2 text-[13px]">
          <span className="text-ink-2">Mode</span>
          <select aria-label="Room mode" value={mode} onChange={(e) => setMode(e.target.value as RoomMode)} className="h-8 rounded-[var(--radius)] border border-border-strong bg-surface px-2 text-sm">
            <option value="independent">Independent</option>
            <option value="guided">Guided</option>
          </select>
        </label>
      ) : null}
      <Button className="mt-3 w-full" onClick={open} disabled={busy}>
        <Users className="h-4 w-4" /> Open a room
      </Button>
      <p className="mt-2 text-[12px] text-ink-3">You&apos;ll get a code and a link to share. Classmates join from the Lab page.</p>
    </Card>
  );
}

/** Join a deal room by code, from the library. */
export function JoinRoom() {
  const router = useRouter();
  const [code, setCode] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const c = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (c.length >= 4) router.push(`/lab/join/${c}`);
      }}
    >
      <input aria-label="Room code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={8} placeholder="Room code" className="h-9 w-32 rounded-[var(--radius)] border border-border-strong bg-surface px-2 text-sm uppercase tracking-widest" />
      <Button type="submit" variant="secondary" disabled={code.replace(/[^A-Za-z0-9]/g, "").length < 4}>
        <LogIn className="h-4 w-4" /> Join
      </Button>
    </form>
  );
}
