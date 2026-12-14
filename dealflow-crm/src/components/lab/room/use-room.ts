"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RoomView } from "@/lib/lab/rooms-server";

export type RoomMessage = RoomView["messages"][number];

/**
 * Polls a deal room every few seconds while the tab is visible (no websockets needed on serverless hosting).
 * Messages accumulate across polls; everything else is replaced with the latest view.
 */
export function useRoom(roomId: string, opts: { intervalMs?: number; onUpdate?: (v: RoomView, fresh: RoomMessage[]) => void } = {}) {
  const [view, setView] = useState<RoomView | null>(null);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const after = useRef<string | null>(null);
  const seen = useRef(new Set<string>());
  const onUpdate = useRef(opts.onUpdate);
  useEffect(() => {
    onUpdate.current = opts.onUpdate;
  });
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const res = await fetch(`/api/lab/rooms/${roomId}${after.current ? `?after=${encodeURIComponent(after.current)}` : ""}`, { cache: "no-store" });
      if (!res.ok) {
        setError(res.status === 404 ? "This room isn't available." : "Couldn't reach the room.");
        return;
      }
      const v = (await res.json()) as RoomView;
      const fresh = v.messages.filter((m) => !seen.current.has(m.id));
      for (const m of fresh) seen.current.add(m.id);
      if (v.messages.length) after.current = v.messages[v.messages.length - 1].at;
      setView(v);
      if (fresh.length) setMessages((ms) => [...ms, ...fresh].slice(-400));
      setError(null);
      onUpdate.current?.(v, fresh);
    } catch {
      setError("Couldn't reach the room.");
    } finally {
      busy.current = false;
    }
  }, [roomId]);

  useEffect(() => {
    void refresh();
    const ms = opts.intervalMs ?? 3000;
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, ms);
    const onVis = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refresh, opts.intervalMs]);

  const send = useCallback(
    async (text: string) => {
      const res = await fetch(`/api/lab/rooms/${roomId}/messages`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
      if (res.ok) await refresh();
      return res.ok;
    },
    [roomId, refresh],
  );

  return { view, messages, error, refresh, send };
}
