"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Action } from "@/lib/lab/attempt-logic";
import type { AttemptGrading, AttemptState, DiligenceResponse } from "@/lib/lab/types";
import type { PublicAttempt } from "@/lib/lab/server";

export type SaveStatus = "saved" | "dirty" | "saving" | "error" | "conflict" | "expired" | "readonly";

/** Server-released content the student has already unlocked (hint text, worked answers, diligence replies). */
export type Unlocked = { hints: Record<string, string[]>; worked: Record<string, string>; diligence: Record<string, DiligenceResponse>; drills: Record<string, string> };

type ActionResponse = Record<string, unknown> & { error?: string; grading?: AttemptGrading; rev?: number; state?: Partial<AttemptState> | null };

function newWriter() {
  try {
    return crypto.randomUUID().slice(0, 12);
  } catch {
    return Math.random().toString(36).slice(2, 14);
  }
}

/**
 * Attempt state on the client: debounced autosave with optimistic concurrency (rev), and a single queue so a
 * graded action never races a save. A stale tab gets a conflict prompt instead of overwriting newer work.
 */
export function useAttempt(initial: PublicAttempt, initialUnlocked: Unlocked) {
  const [state, setStateRaw] = useState<AttemptState>(initial.state);
  const [grading, setGrading] = useState<AttemptGrading>(initial.grading);
  const [status, setStatus] = useState(initial.status);
  const [unlocked, setUnlocked] = useState<Unlocked>(initialUnlocked);
  const [save, setSave] = useState<SaveStatus>(initial.status === "submitted" ? "readonly" : "saved");
  const [conflict, setConflict] = useState<{ attempt: PublicAttempt; sameTab: boolean } | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const rev = useRef(initial.rev);
  const writer = useRef<string>("");
  const latest = useRef(state);
  const dirty = useRef(false);
  const timer = useRef<number | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const readonly = status === "submitted";
  // Read synchronously by callbacks created before a submit re-render.
  const readonlyRef = useRef(readonly);

  useEffect(() => {
    if (!writer.current) writer.current = newWriter();
  }, []);

  const doSave = useCallback(
    async (force = false): Promise<boolean> => {
      if (!dirty.current || readonlyRef.current) return true;
      dirty.current = false;
      setSave("saving");
      try {
        const res = await fetch(`/api/lab/attempts/${initial.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ rev: rev.current, state: latest.current, writer: writer.current || "tab", force }),
        });
        const body = (await res.json().catch(() => ({}))) as { rev?: number; attempt?: PublicAttempt; sameTab?: boolean; expired?: boolean };
        if (res.ok && typeof body.rev === "number") {
          rev.current = body.rev;
          setSave(dirty.current ? "dirty" : "saved");
          setSavedAt(new Date().toISOString());
          return true;
        }
        if (res.status === 409 && !body.attempt) {
          // The attempt was submitted (here or elsewhere): it is now read-only.
          readonlyRef.current = true;
          dirty.current = false;
          setStatus("submitted");
          setSave("readonly");
          return false;
        }
        if (res.status === 409 && body.attempt) {
          dirty.current = true;
          if (body.attempt.status === "submitted") {
            setStatus("submitted");
            setSave("readonly");
            return false;
          }
          setConflict({ attempt: body.attempt, sameTab: Boolean(body.sameTab) });
          setSave("conflict");
          return false;
        }
        if (res.status === 410) {
          setSave("expired");
          return false;
        }
        dirty.current = true;
        setSave("error");
        return false;
      } catch {
        dirty.current = true;
        setSave("error");
        return false;
      }
    },
    [initial.id],
  );

  const enqueue = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const next = queue.current.then(fn, fn);
    queue.current = next.catch(() => undefined);
    return next;
  }, []);

  const scheduleSave = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      void enqueue(() => doSave());
    }, 900);
  }, [doSave, enqueue]);

  const setState = useCallback(
    (fn: (s: AttemptState) => AttemptState) => {
      if (readonlyRef.current) return;
      setStateRaw((prev) => {
        const next = fn(prev);
        latest.current = next;
        return next;
      });
      dirty.current = true;
      setSave((s) => (s === "conflict" || s === "expired" ? s : "dirty"));
      scheduleSave();
    },
    [scheduleSave],
  );

  const flush = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    return enqueue(() => doSave());
  }, [doSave, enqueue]);

  // Save on tab hide / unload so nothing typed is lost.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && dirty.current) void flush();
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current && !readonlyRef.current) {
        void flush();
        e.preventDefault();
      }
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [flush]);

  const act = useCallback(
    (action: Action): Promise<ActionResponse> =>
      enqueue(async () => {
        if (timer.current) window.clearTimeout(timer.current);
        await doSave();
        const res = await fetch(`/api/lab/attempts/${initial.id}/action`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(action) });
        const body = (await res.json().catch(() => ({ error: "Network error" }))) as ActionResponse;
        if (!res.ok) {
          if (res.status === 410) setSave("expired");
          return { ...body, error: body.error ?? "Something went wrong" };
        }
        if (typeof body.rev === "number") rev.current = body.rev;
        if (body.grading) setGrading(body.grading);
        if (body.state) {
          const patch = body.state;
          setStateRaw((prev) => {
            const next = { ...prev, ...patch };
            latest.current = next;
            return next;
          });
        }
        if (action.type === "submit") {
          readonlyRef.current = true;
          dirty.current = false;
          if (timer.current) window.clearTimeout(timer.current);
          setStatus("submitted");
          setSave("readonly");
        }
        // Cache unlocked server content so it survives re-renders.
        setUnlocked((u) => {
          const n = { ...u };
          if (action.type === "hint" && Array.isArray(body.hints)) n.hints = { ...u.hints, [action.checkpointId]: body.hints as string[] };
          if ((action.type === "check" || action.type === "reveal") && typeof body.worked === "string") n.worked = { ...u.worked, [action.checkpointId]: body.worked };
          if ((action.type === "check" || action.type === "reveal") && typeof body.drill === "string") n.drills = { ...u.drills, [action.checkpointId]: body.drill };
          if (action.type === "diligence" && body.response) n.diligence = { ...u.diligence, [action.requestId]: body.response as DiligenceResponse };
          return n;
        });
        return body;
      }),
    [doSave, enqueue, initial.id],
  );

  const resolveConflict = useCallback(
    async (choice: "mine" | "theirs") => {
      if (!conflict) return;
      if (choice === "theirs") {
        rev.current = conflict.attempt.rev;
        latest.current = conflict.attempt.state;
        dirty.current = false;
        setStateRaw(conflict.attempt.state);
        setGrading(conflict.attempt.grading);
        setConflict(null);
        setSave("saved");
        return;
      }
      // Keep this tab's work: adopt the newer rev (and its server-owned fields), then save over it.
      rev.current = conflict.attempt.rev;
      latest.current = { ...latest.current, event: conflict.attempt.state.event, linkedFrom: conflict.attempt.state.linkedFrom };
      setGrading(conflict.attempt.grading);
      setConflict(null);
      dirty.current = true;
      await enqueue(() => doSave());
    },
    [conflict, doSave, enqueue],
  );

  return { state, setState, grading, status, readonly, unlocked, save, savedAt, flush, act, conflict, resolveConflict, retrySave: flush };
}

export type AttemptApi = ReturnType<typeof useAttempt>;
