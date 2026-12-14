"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogIn } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type Seat = { caseId: string; label: string; title: string; taken: boolean };
type RoomInfo = { kind: string; kindLabel: string; blurb: string; caseTitle: string; host: string; members: number; max: number; seats: Seat[]; youWillBe: string | null };

export function JoinPanel({ code, room }: { code: string; room: RoomInfo | null }) {
  const router = useRouter();
  const open = room?.seats.filter((s) => !s.taken) ?? [];
  const [seat, setSeat] = useState<string | undefined>(open[0]?.caseId);
  const [busy, setBusy] = useState(false);
  async function join() {
    setBusy(true);
    const res = await fetch("/api/lab/rooms/join", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, caseId: seat }) });
    const body = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
    setBusy(false);
    if (!res.ok || !body.id) return toast.error(body.error ?? "Couldn't join.");
    router.push(`/lab/room/${body.id}`);
  }
  if (!room)
    return (
      <div className="space-y-6">
        <PageHeader title="Join a deal room" crumbs={[{ label: "Underwriting Lab", href: "/lab" }, { label: "Join" }]} sectionTabs={false} />
        <Card>
          <div className="p-5 text-[14px] text-ink-2">
            No open room with the code <span className="font-mono font-semibold text-ink">{code}</span>. Check the code with whoever invited you. <Link href="/lab" className="text-accent hover:underline">Back to the Lab</Link>
          </div>
        </Card>
      </div>
    );
  const full = room.members >= room.max || (room.kind === "syndicate" && !open.length);
  return (
    <div className="space-y-6">
      <PageHeader title={`Join ${room.host}'s ${room.kindLabel.toLowerCase()}`} subtitle={room.blurb} crumbs={[{ label: "Underwriting Lab", href: "/lab" }, { label: "Join" }]} sectionTabs={false} />
      <Card>
        <div className="space-y-3 p-5 text-[14px]">
          <p className="text-ink">
            <span className="font-medium">{room.caseTitle}</span> · {room.members} of {room.max} joined · code <span className="font-mono">{code}</span>
          </p>
          {room.youWillBe ? <p className="text-ink-2">You&apos;ll play: <span className="font-medium text-ink">{room.youWillBe}</span></p> : null}
          {room.seats.length ? (
            <fieldset className="space-y-2">
              <legend className="mb-1 text-ink-2">Pick your seat</legend>
              {room.seats.map((s) => (
                <label key={s.caseId} className={cn("flex items-center gap-2 rounded border p-2", s.taken ? "cursor-not-allowed border-border opacity-50" : seat === s.caseId ? "border-accent bg-accent-tint/50" : "border-border")}>
                  <input type="radio" name="seat" disabled={s.taken} checked={seat === s.caseId} onChange={() => setSeat(s.caseId)} />
                  <span>
                    <span className="font-medium text-ink">{s.label}</span> <span className="text-ink-3">· {s.title}{s.taken ? " · taken" : ""}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}
          <Button onClick={join} disabled={busy || full}>
            <LogIn className="h-4 w-4" /> {full ? "Room is full" : "Join the room"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
