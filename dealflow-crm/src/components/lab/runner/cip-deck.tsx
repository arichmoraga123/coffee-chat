"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Flag, FolderOpen, Highlighter, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { area, MAX_FLAG_AREA, MAX_FLAGS, type Box, type CipElement, type CipLayout, type DeckFlag, type DeckResult } from "@/lib/lab/cip";
import { useLab } from "./shared";

type PdfDoc = { numPages: number; getPage: (n: number) => Promise<PdfPage> };
type PdfPage = {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  render: (o: { canvasContext: CanvasRenderingContext2D; canvas: HTMLCanvasElement; viewport: unknown }) => { promise: Promise<void>; cancel: () => void };
};

// One download per deck per tab, shared by every open of the viewer.
const docs = new Map<string, Promise<PdfDoc>>();
const layouts = new Map<string, Promise<CipLayout | null>>();

function loadDoc(caseId: string) {
  let p = docs.get(caseId);
  if (!p) {
    p = (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      return (await pdfjs.getDocument({ url: `/api/lab/cip/${caseId}/pdf` }).promise) as unknown as PdfDoc;
    })();
    p.catch(() => docs.delete(caseId));
    docs.set(caseId, p);
  }
  return p;
}

function loadLayout(caseId: string) {
  let p = layouts.get(caseId);
  if (!p) {
    p = fetch(`/api/lab/cip/${caseId}`).then((r) => (r.ok ? (r.json() as Promise<CipLayout>) : null));
    p.catch(() => layouts.delete(caseId));
    layouts.set(caseId, p);
  }
  return p;
}

const TYPE_LABEL: Record<string, string> = {
  kpi_tile: "Headline KPI",
  highlight: "Investment highlight",
  footnote: "Footnote",
  fact: "Fact",
  person: "Management",
  table_row: "Table row",
  note: "Note",
  consideration: "Key consideration",
  next_step: "Next step",
  data_room_doc: "Data room index",
  toc_entry: "Contents",
  definition: "KPI definition",
};

const pct = (v: number) => `${(v * 100).toFixed(3)}%`;
const boxStyle = (b: Box) => ({ left: pct(b[0]), top: pct(b[1]), width: pct(b[2] - b[0]), height: pct(b[3] - b[1]) });
const elementFlagId = (page: number, e: CipElement) => `e${page}:${e.anchor.slice(0, 60)}`;

/**
 * The seller's deck (CIM/CIP) as the seller wrote it. Press any tile, row, footnote or definition to read it,
 * flag it, or request the data-room document behind it; draw a box to flag any other passage. Flags are scored
 * against where the deck contradicts itself only after submission (`reveal`).
 */
export function CipDeck({ initialPage = 1, reveal }: { initialPage?: number; reveal?: DeckResult | null }) {
  const { c, api, mode } = useLab();
  const [layout, setLayout] = useState<CipLayout | null | undefined>(undefined);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [page, setPage] = useState(initialPage);
  const [sel, setSel] = useState<CipElement | null>(null);
  const [draw, setDraw] = useState(false);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [rendering, setRendering] = useState(true);
  const [width, setWidth] = useState(0);
  const [asking, setAsking] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const flags = useMemo(() => api.state.deckFlags ?? [], [api.state.deckFlags]);
  const ro = api.readonly;

  useEffect(() => {
    let live = true;
    loadLayout(c.id).then((l) => live && setLayout(l), () => live && setLayout(null));
    loadDoc(c.id).then(
      (d) => live && setDoc(d),
      () => live && setLayout(null),
    );
    return () => {
      live = false;
    };
  }, [c.id]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [layout]);

  useEffect(() => {
    if (!doc || !width || !canvas.current) return;
    let task: { promise: Promise<void>; cancel: () => void } | null = null;
    let live = true;
    setRendering(true);
    doc.getPage(page).then((p) => {
      if (!live || !canvas.current) return;
      const base = p.getViewport({ scale: 1 });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vp = p.getViewport({ scale: (width / base.width) * dpr });
      const cv = canvas.current;
      cv.width = vp.width;
      cv.height = vp.height;
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      task = p.render({ canvasContext: ctx, canvas: cv, viewport: vp });
      task.promise.then(
        () => live && setRendering(false),
        () => undefined,
      );
    });
    return () => {
      live = false;
      task?.cancel();
    };
  }, [doc, page, width]);

  const count = layout?.pageCount ?? doc?.numPages ?? 0;
  const go = useCallback(
    (n: number) => {
      if (!count) return;
      setPage(Math.min(count, Math.max(1, n)));
      setSel(null);
    },
    [count],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
      if (e.key === "ArrowRight") go(page + 1);
      if (e.key === "ArrowLeft") go(page - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, page]);

  const setFlags = (f: (prev: DeckFlag[]) => DeckFlag[]) => api.setState((st) => ({ ...st, deckFlags: f(st.deckFlags ?? []) }));
  function addFlag(f: DeckFlag) {
    if (ro) return;
    if (flags.length >= MAX_FLAGS) return toast.error(`You can flag up to ${MAX_FLAGS} passages. Remove one first.`);
    if (area(f.bbox) > MAX_FLAG_AREA) return toast.error("That box is too big. Flag the passage, not the page.");
    setFlags((prev) => (prev.some((x) => x.id === f.id) ? prev : [...prev, f]));
  }
  const removeFlag = (id: string) => !ro && setFlags((prev) => prev.filter((x) => x.id !== id));

  const pg = layout?.pages.find((p) => p.page === page) ?? null;
  const pageSize = layout?.pageSize ?? [960, 540];
  const pageFlags = flags.filter((f) => f.page === page);
  const asked = api.grading.diligence;

  async function requestDoc(requestId: string) {
    setAsking(true);
    const r = await api.act({ type: "diligence", requestId });
    setAsking(false);
    if (r.error) toast.error(r.error);
  }

  function frac(e: React.PointerEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  }
  function endDraw() {
    if (!drag) return;
    const b: Box = [Math.min(drag.x0, drag.x1), Math.min(drag.y0, drag.y1), Math.max(drag.x0, drag.x1), Math.max(drag.y0, drag.y1)].map((v) => Math.round(v * 10000) / 10000) as Box;
    setDrag(null);
    if (area(b) < 0.0004) return;
    addFlag({ id: `d${Date.now().toString(36)}`, page, bbox: b });
  }

  if (layout === null) return <p className="p-4 text-[14px] text-ink-3">The seller&apos;s deck isn&apos;t available for this case.</p>;

  const selFlagId = sel ? elementFlagId(page, sel) : null;
  const selFlagged = selFlagId ? flags.some((f) => f.id === selFlagId) : false;
  const selDoc = sel?.requestId ? api.unlocked.diligence[sel.requestId]?.doc ?? null : null;
  const revealHere = reveal ? reveal.evidence.filter((e) => e.page === page) : [];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]" data-testid="cip-deck">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] text-ink-3">
            {layout ? `${layout.codename} · ${layout.deckType} · prepared by ${layout.author}` : "Loading the deck…"}
          </p>
          <div className="flex items-center gap-1">
            {!ro ? (
              <Button size="sm" variant={draw ? "primary" : "secondary"} onClick={() => setDraw((d) => !d)} aria-pressed={draw}>
                <Highlighter className="h-3.5 w-3.5" /> {draw ? "Drawing: drag a box" : "Flag a passage"}
              </Button>
            ) : null}
          </div>
        </div>
        <div ref={wrap} className="relative w-full overflow-hidden rounded-[var(--radius)] border border-border bg-white" style={{ aspectRatio: `${pageSize[0]} / ${pageSize[1]}` }}>
          <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-label={pg ? `Page ${page}: ${pg.title}. ${pg.summary}` : `Page ${page}`} role="img" />
          {rendering ? (
            <div className="absolute inset-0 flex items-center justify-center text-ink-3">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : null}
          <div
            className={cn("absolute inset-0", draw && "cursor-crosshair")}
            onPointerDown={(e) => {
              if (!draw) return;
              e.preventDefault();
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              const p = frac(e);
              setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
            }}
            onPointerMove={(e) => {
              if (!drag) return;
              const p = frac(e);
              setDrag((d) => (d ? { ...d, x1: p.x, y1: p.y } : d));
            }}
            onPointerUp={endDraw}
            onPointerCancel={() => setDrag(null)}
            data-testid="deck-overlay"
          >
            {!draw && pg
              ? pg.elements.map((el, i) => (
                  <button
                    key={i}
                    type="button"
                    title={el.anchor}
                    aria-label={`${TYPE_LABEL[el.type] ?? el.type}: ${el.anchor}`}
                    onClick={() => (el.type === "toc_entry" && el.go_to_page ? go(el.go_to_page) : setSel(el))}
                    className={cn("absolute rounded-sm outline-none transition-colors hover:bg-accent/10 hover:ring-1 hover:ring-accent focus-visible:ring-2 focus-visible:ring-accent", sel === el && "bg-accent/15 ring-2 ring-accent")}
                    style={boxStyle(el.bbox)}
                  />
                ))
              : null}
            {pageFlags.map((f) => (
              <div key={f.id} className="pointer-events-none absolute rounded-sm border-2 border-warn bg-yellow-300/40 mix-blend-multiply" style={boxStyle(f.bbox)} />
            ))}
            {revealHere.map((e, i) => (
              <div key={`r${i}`} className={cn("pointer-events-none absolute rounded-sm border-2 border-dashed", e.found ? "border-success" : "border-danger")} style={boxStyle(e.bbox)} title={e.anchor} />
            ))}
            {drag ? (
              <div className="pointer-events-none absolute border-2 border-accent bg-accent/10" style={boxStyle([Math.min(drag.x0, drag.x1), Math.min(drag.y0, drag.y1), Math.max(drag.x0, drag.x1), Math.max(drag.y0, drag.y1)])} />
            ) : null}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button size="sm" variant="secondary" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="Previous page">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <select aria-label="Go to page" value={page} onChange={(e) => go(Number(e.target.value))} className="h-8 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2 text-[13px]">
            {(layout?.pages ?? []).map((p) => (
              <option key={p.page} value={p.page}>
                {p.page}. {p.title}
              </option>
            ))}
          </select>
          <span className="text-[12px] tabular-nums text-ink-3">
            {page} / {count || "…"}
          </span>
          <Button size="sm" variant="secondary" onClick={() => go(page + 1)} disabled={!count || page >= count} aria-label="Next page">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <aside className="space-y-3">
        {sel ? (
          <div className="space-y-2 rounded-[var(--radius)] border border-border p-3" data-testid="deck-selection">
            <p className="text-[11px] uppercase tracking-wide text-ink-3">{TYPE_LABEL[sel.type] ?? sel.type}</p>
            <p className="text-[14px] font-medium text-ink">{sel.label ?? sel.anchor}</p>
            {sel.values ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[12px]">
                {Object.entries(sel.values).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-ink-3">{k}</dt>
                    <dd className="text-right tabular-nums text-ink">{String(v)}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {sel.requestId ? (
              selDoc ? (
                <div className="rounded bg-surface-2 p-2 text-[12px]" data-testid="data-room-doc">
                  <p className="font-medium text-ink">
                    Data room {selDoc.ref}: {selDoc.title}
                  </p>
                  <p className="mt-1 text-ink-2">{selDoc.content}</p>
                </div>
              ) : asked.includes(sel.requestId) ? (
                <p className="text-[12px] text-ink-3">Requested. The seller has not posted this document.</p>
              ) : (
                <Button size="sm" variant="secondary" disabled={ro || asking} onClick={() => requestDoc(sel.requestId!)}>
                  <FolderOpen className="h-3.5 w-3.5" /> Request this document
                </Button>
              )
            ) : null}
            {sel.requestId && !selDoc && !ro ? <p className="text-[11px] text-ink-3">Requesting counts as a question to management{mode === "interview" ? " (3 in interview mode)" : ""}.</p> : null}
            {!ro ? (
              <Button size="sm" variant={selFlagged ? "secondary" : "primary"} onClick={() => (selFlagged ? removeFlag(selFlagId!) : addFlag({ id: selFlagId!, page, bbox: sel.bbox, anchor: sel.anchor.slice(0, 200) }))}>
                <Flag className="h-3.5 w-3.5" /> {selFlagged ? "Remove flag" : "Flag this"}
              </Button>
            ) : null}
          </div>
        ) : (
          <p className="rounded-[var(--radius)] border border-dashed border-border p-3 text-[13px] text-ink-2">
            This is the seller&apos;s pitch. Press any number, row, footnote or definition to inspect it. Flag the places where the deck contradicts its own story; draw a box to flag any other passage.
          </p>
        )}

        <div className="rounded-[var(--radius)] border border-border p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[13px] font-medium text-ink">Your flags</p>
            <Badge tone={flags.length >= MAX_FLAGS ? "warn" : "neutral"}>
              {flags.length}/{MAX_FLAGS}
            </Badge>
          </div>
          {flags.length ? (
            <ul className="space-y-1.5" aria-label="Your flags">
              {[...flags]
                .sort((a, b) => a.page - b.page)
                .map((f) => (
                  <li key={f.id} className="rounded border border-border p-1.5 text-[12px]">
                    <div className="flex items-start justify-between gap-1">
                      <button type="button" onClick={() => go(f.page)} className="text-left text-ink hover:text-accent">
                        <span className="tabular-nums text-ink-3">p.{f.page}</span> {f.anchor ? f.anchor.slice(0, 70) : "Drawn passage"}
                      </button>
                      {!ro ? (
                        <button type="button" aria-label="Remove flag" onClick={() => removeFlag(f.id)} className="rounded p-0.5 text-ink-3 hover:text-danger">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <input
                      aria-label={`Why page ${f.page} matters`}
                      disabled={ro}
                      maxLength={200}
                      value={f.note ?? ""}
                      onChange={(e) => {
                        const note = e.target.value;
                        setFlags((prev) => prev.map((x) => (x.id === f.id ? { ...x, note } : x)));
                      }}
                      placeholder="Why it matters (optional)"
                      className="mt-1 h-7 w-full rounded border border-border bg-surface px-1.5 text-[12px]"
                    />
                  </li>
                ))}
            </ul>
          ) : (
            <p className="text-[12px] text-ink-3">No flags yet. You&apos;ll see how your reading compares in the debrief.</p>
          )}
        </div>
        {reveal ? (
          <p className="text-[12px] text-ink-3">
            <span className="text-success">Green</span> boxes are evidence you flagged; <span className="text-danger">red</span> boxes are evidence you missed.
          </p>
        ) : null}
      </aside>
    </div>
  );
}
