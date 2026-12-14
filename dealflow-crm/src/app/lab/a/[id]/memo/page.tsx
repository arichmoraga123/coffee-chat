import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { getCase } from "@/lib/lab/cases";
import { labAccess } from "@/lib/lab/server";
import { loadAccessibleAttempt } from "@/lib/lab/rooms-server";
import { scenarioResults } from "@/lib/lab/attempt-logic";
import { findMetric, runTests } from "@/lib/lab/runtime";
import { fmt } from "@/lib/lab/format";
import { PrintButton } from "@/components/lab/print-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Investment memo" };

export default async function LabMemoPage({ params }: { params: Promise<{ id: string }> }) {
  const userId = await requireUserId();
  if (!(await labAccess(userId))) notFound();
  const a = await loadAccessibleAttempt(userId, (await params).id);
  if (!a) notFound();
  const c = getCase(a.caseId);
  if (!c) notFound();
  const s = a.state;
  const r = scenarioResults(c, s, a.grading);
  const label = (id?: string) => c.seat.actions.find((x) => x.id === id)?.label ?? "Not decided";
  const decision = a.grading.frozen?.decision ?? s.decision;
  const evidence = s.memo.evidence.map((e) => {
    const [ex, row] = e.split(":");
    const exh = c.exhibits.find((x) => x.id === ex);
    if (!exh) return e;
    if (/^fn\d+$/.test(row)) return `${exh.title}, footnote ${Number(row.slice(2)) + 1}: ${exh.footnotes?.[Number(row.slice(2))] ?? ""}`;
    const rr = exh.rows.find((x) => x.id === row);
    return `${exh.title}: ${rr ? rr.cells.map((v) => (v === null ? "—" : String(v))).join(" · ") : row}`;
  });
  const tests = runTests(c, r.base);
  const field = (t: string, v: string) => (
    <div className="break-inside-avoid">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">{t}</p>
      <p className="whitespace-pre-line text-[14px] text-ink">{v.trim() || "—"}</p>
    </div>
  );
  return (
    <article className="mx-auto max-w-3xl space-y-5 rounded-[var(--radius-lg)] border border-border bg-surface p-6 print:border-0 print:p-0">
      <header className="flex items-start justify-between gap-4 border-b border-divider pb-3">
        <div>
          <p className="text-[12px] text-ink-3">
            Investment committee memo · {c.seat.label} · as of {c.asOf} · fictional training case
          </p>
          <h1 className="text-xl font-semibold text-ink">{c.company}</h1>
          <p className="text-[14px] text-ink-2">
            Recommendation: <span className="font-semibold text-ink">{label(decision)}</span>
            {s.revisedDecision ? ` · revised after the event: ${label(s.revisedDecision)}` : ""}
          </p>
        </div>
        <PrintButton />
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        {field("Action", s.memo.action)}
        {field("Size and price", s.memo.amount)}
      </div>
      {field("Thesis", s.memo.thesis)}
      <div className="grid gap-4 sm:grid-cols-2">
        {field("Downside", s.memo.downside)}
        {field("Mitigation", s.memo.mitigation)}
        {field("Walk-away", s.memo.walkAway)}
        {field("What would change my mind", s.memo.changeMind)}
      </div>
      <section className="break-inside-avoid">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">Key numbers (Base, at the terms on file)</p>
        <table className="mt-1 w-full text-[13px]">
          <tbody>
            {c.headline.map((id) => {
              const m = findMetric(r.base, id);
              return m ? (
                <tr key={id} className="border-t border-divider">
                  <td className="py-1">{m.label}</td>
                  <td className="py-1 text-right tabular-nums">{m.text ?? fmt(m.value, m.unit)}</td>
                </tr>
              ) : null;
            })}
            {tests.map((t) => (
              <tr key={t.id} className="border-t border-divider">
                <td className="py-1">{t.label}</td>
                <td className={`py-1 text-right ${t.pass ? "text-success" : "text-danger"}`}>{t.pass ? "Pass" : "Fail"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="break-inside-avoid">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">Evidence</p>
        {evidence.length ? (
          <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] text-ink">
            {evidence.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-ink-3">No evidence cited.</p>
        )}
      </section>
    </article>
  );
}
