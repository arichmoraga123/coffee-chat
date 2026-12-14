"use client";

import { useRef, useState } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import type { WorkbookPatch } from "@/lib/lab/workbook";
import { useLab } from "./shared";

type Parsed = { patch: WorkbookPatch; changes: string[]; warnings: string[]; sourceAttempt: string | null };

/**
 * Excel round trip: download the model as a banking-style workbook, edit it anywhere (Excel, OneDrive, shared with
 * the team), then upload it to sync the assumptions back. Uploading shows the changes before anything is applied.
 */
export function ExcelSync() {
  const { api, attemptId } = useLab();
  const [busy, setBusy] = useState<"down" | "up" | null>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function download() {
    setBusy("down");
    await api.flush();
    const a = document.createElement("a");
    a.href = `/api/lab/attempts/${attemptId}/workbook`;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => setBusy(null), 1200);
  }

  async function upload(file: File) {
    setBusy("up");
    await api.flush();
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/lab/attempts/${attemptId}/workbook`, { method: "POST", body: fd }).catch(() => null);
    setBusy(null);
    if (input.current) input.current.value = "";
    const body = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) return toast.error(body.error ?? "Couldn't read that workbook.");
    setParsed(body as Parsed);
  }

  function apply() {
    if (!parsed) return;
    const p = parsed.patch;
    api.setState((st) => ({ ...st, terms: p.terms, overrides: p.overrides, customLinked: p.customLinked, adjustments: p.adjustments, adjustmentNotes: p.adjustmentNotes }));
    toast.success(parsed.changes.length ? `Synced ${parsed.changes.length} change${parsed.changes.length === 1 ? "" : "s"} from the workbook.` : "Already in sync.");
    setParsed(null);
  }

  return (
    <div className="flex items-center gap-1">
      <Button size="sm" variant="secondary" onClick={download} disabled={busy !== null}>
        <FileSpreadsheet className="h-3.5 w-3.5" /> Download Excel
      </Button>
      {!api.readonly ? (
        <>
          <Button size="sm" variant="secondary" onClick={() => input.current?.click()} disabled={busy !== null}>
            <Upload className="h-3.5 w-3.5" /> {busy === "up" ? "Reading…" : "Upload Excel"}
          </Button>
          <input
            ref={input}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            aria-label="Upload Excel model"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
            }}
          />
        </>
      ) : null}
      <Modal open={parsed !== null} title="Sync from workbook" onClose={() => setParsed(null)} className="max-w-2xl">
        {parsed ? (
          <div className="space-y-3 text-[14px]">
            {parsed.sourceAttempt && parsed.sourceAttempt !== attemptId ? <p className="rounded bg-info-bg p-2 text-[13px] text-info">This file was exported from another attempt on the same case. Its assumptions will replace yours.</p> : null}
            {parsed.changes.length ? (
              <>
                <p className="text-ink-2">The workbook changes {parsed.changes.length} assumption{parsed.changes.length === 1 ? "" : "s"}:</p>
                <ul className="max-h-[45vh] space-y-1 overflow-y-auto rounded border border-border p-2 text-[13px] tabular-nums" aria-label="Workbook changes">
                  {parsed.changes.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-ink-2">The workbook matches your current assumptions.</p>
            )}
            {parsed.warnings.length ? (
              <ul className="space-y-1 rounded bg-warn-bg p-2 text-[13px] text-warn">
                {parsed.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setParsed(null)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={apply} disabled={!parsed.changes.length}>
                Apply changes
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
