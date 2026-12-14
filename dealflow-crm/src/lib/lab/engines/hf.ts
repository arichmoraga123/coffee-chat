import { n, pct } from "../format";
import type { CaseData, EngineDef, EngineResult, Inputs } from "../types";
import { get, metric } from "./common";

/**
 * Public markets engine. Position notional = weight × NAV, fixed at entry. Long P&L = notional × (exit ÷ entry − 1);
 * short P&L = −notional × (exit ÷ entry − 1), so a short's loss grows without limit as the price rises.
 * Costs accrue for each scenario's own holding period: borrow on short notional, dividends paid on shorts and
 * received on longs, financing on long notional. A pair adds a hedge leg with its own scenario return.
 * Scenario probabilities must sum to 100%; expected P&L is shown separately from the tail loss.
 */
export type HfScenario = { id: string; label: string; months: number; hedgeReturn?: number };
/** Optional case data: `breakScenario` (1-based) names the scenario whose price is the deal-break price when no `breakPrice` input is set. */

export const SIDE = { none: 0, long: 1, short: -1, pair: 2 } as const;

export function positionPnl(side: number, notional: number, entry: number, exit: number) {
  if (side === 0 || entry <= 0) return 0;
  const r = exit / entry - 1;
  return side === -1 ? -notional * r : notional * r;
}

export function mergerBreakEven(current: number, deal: number, brk: number) {
  return deal - brk !== 0 ? (current - brk) / (deal - brk) : null;
}

export function hfModel(i: Inputs, data?: CaseData) {
  const scen = (data?.scenarios as HfScenario[]) ?? [];
  const nav = get(i, "nav", 100);
  const side = Math.round(get(i, "side"));
  const mainSide = side === 2 ? 1 : side;
  const w = get(i, "weight");
  const notional = w * nav;
  const hedgeW = side === 2 ? get(i, "hedgeWeight") : 0;
  const hedgeNotional = hedgeW * nav;
  const entry = get(i, "entry");
  const rows = scen.map((s, k) => {
    const px = get(i, `px${k + 1}`);
    const prob = get(i, `p${k + 1}`);
    const months = get(i, `m${k + 1}`, s.months);
    const yrs = months / 12;
    const price = positionPnl(mainSide, notional, entry, px);
    const hedge = side === 2 ? -hedgeNotional * get(i, `h${k + 1}`, s.hedgeReturn ?? 0) : 0;
    const borrow = mainSide === -1 ? -get(i, "borrow") * notional * yrs : 0;
    const hedgeBorrow = side === 2 ? -get(i, "borrow") * hedgeNotional * yrs : 0;
    const divs = mainSide === 1 ? get(i, "divYield") * notional * yrs : mainSide === -1 ? -get(i, "divYield") * notional * yrs : 0;
    const financing = mainSide === 1 ? -get(i, "financing") * notional * yrs : 0;
    const total = price + hedge + borrow + hedgeBorrow + divs + financing;
    return { id: s.id, label: s.label, px, prob, months, price, hedge, borrow: borrow + hedgeBorrow, divs, financing, total, bps: nav > 0 ? total / nav : 0 };
  });
  const probSum = rows.reduce((s, r) => s + r.prob, 0);
  const expected = rows.reduce((s, r) => s + r.prob * r.total, 0);
  const worst = rows.reduce((a, r) => (r.total < a.total ? r : a), rows[0] ?? { total: 0, label: "", bps: 0 });
  const best = rows.reduce((a, r) => (r.total > a.total ? r : a), rows[0] ?? { total: 0, label: "", bps: 0 });
  return { rows, nav, side, notional, hedgeNotional, entry, probSum, expected, worst, best };
}

export const hfEngine: EngineDef = {
  id: "hf",
  label: "Hedge funds",
  compute(i: Inputs, data?: CaseData): EngineResult {
    const m = hfModel(i, data);
    const nav = m.nav;
    const gross = nav > 0 ? (Math.abs(m.notional) * (m.side === 0 ? 0 : 1) + m.hedgeNotional) / nav : null;
    const mainSigned = m.side === -1 ? -m.notional : m.side === 0 ? 0 : m.notional;
    const net = nav > 0 ? (mainSigned - m.hedgeNotional) / nav : null;
    const limit = get(i, "riskLimit");
    const stressLoss = m.worst ? Math.min(0, m.worst.total) : 0;
    const stressRet = m.notional > 0 && m.worst ? m.worst.total / m.notional : 0;
    const maxWeight = stressRet < 0 ? limit / -stressRet : null;
    const deal = get(i, "dealPrice");
    const bk = (data as { breakScenario?: number } | undefined)?.breakScenario;
    const brk = get(i, "breakPrice") || (typeof bk === "number" ? get(i, `px${bk}`) : 0);
    const implied = deal > 0 ? mergerBreakEven(m.entry, deal, brk) : null;
    const stop = get(i, "stopPrice");
    const stopLoss = stop > 0 ? positionPnl(m.side === 2 ? 1 : m.side, m.notional, m.entry, stop) : null;
    const realizedPx = get(i, "realizedPrice");
    const realized = realizedPx > 0 ? positionPnl(m.side === 2 ? 1 : m.side, m.notional, m.entry, realizedPx) : null;
    const warnings: string[] = [];
    if (m.rows.length && Math.abs(m.probSum - 1) > 1e-9) warnings.push(`Scenario probabilities sum to ${pct(m.probSum)}, not 100%. Expected P&L is not meaningful until they do.`);
    if (limit > 0 && -stressLoss / nav > limit + 1e-12) warnings.push(`Stress loss ${pct(-stressLoss / nav)} of NAV exceeds the ${pct(limit)} risk limit.`);
    if (m.side === -1) warnings.push("Short losses are unbounded if the price keeps rising; borrow can be recalled.");
    const metrics = [
      metric("expectedPnl", "Probability-weighted P&L", "usd_m", "Across scenarios", Math.abs(m.probSum - 1) < 1e-9 ? m.expected : null, "Σ probability × scenario P&L (after costs)", m.rows.map((r) => `${pct(r.prob, 0)}×${n(r.total)}`).join(" + "), "Expected value; tail shown separately.", "Using probabilities that don't sum to 100%.", ["p1", "p2", "p3"], "Probabilities must sum to 100%."),
      metric("expectedBps", "Expected NAV contribution", "bps", "Across scenarios", Math.abs(m.probSum - 1) < 1e-9 && nav > 0 ? m.expected / nav : null, "Expected P&L ÷ NAV", `${n(m.expected)} ÷ ${n(nav)}`, "What the position adds to the fund on average.", "Quoting the stock's return instead of NAV contribution.", [], "Probabilities must sum to 100%."),
      metric("upside", "Upside P&L", "usd_m", m.best?.label ?? "", m.best?.total ?? null, "Best scenario P&L after costs", `${n(m.best?.total)}`, "", "", []),
      metric("downside", "Downside P&L", "usd_m", m.worst?.label ?? "", m.worst?.total ?? null, "Worst scenario P&L after costs", `${n(m.worst?.total)}`, "Loss at the stated stress.", "Ignoring borrow and dividends on a short.", []),
      metric("stressBps", "Loss at stress", "bps", m.worst?.label ?? "", nav > 0 ? -stressLoss / nav : null, "−Worst P&L ÷ NAV", `${n(-stressLoss)} ÷ ${n(nav)}`, `Risk limit ${pct(limit)} of NAV.`, "", ["riskLimit"]),
      metric("gross", "Gross exposure", "pct", "At entry", gross, "(|long notional| + |short notional|) ÷ NAV", `${pct(gross)}`, "", "Netting longs against shorts.", ["weight", "hedgeWeight"]),
      metric("net", "Net exposure", "pct", "At entry", net, "(Long notional − short notional) ÷ NAV", `${pct(net)}`, "", "Ignoring the sign of a short.", ["weight", "hedgeWeight"]),
      metric("maxWeight", "Max weight inside risk limit", "pct", "At entry", maxWeight, "Risk limit ÷ |stress return on notional|", maxWeight !== null ? `${pct(limit)} ÷ ${pct(-stressRet)}` : "", "Size so the stress loss fits the limit.", "Sizing on conviction instead of the stress loss.", ["riskLimit"], "No loss in any scenario."),
      metric("impliedProb", "Market-implied close probability", "pct", "Today", implied, "(Current − break) ÷ (deal − break)", deal > 0 ? `(${n(m.entry)} − ${n(brk)}) ÷ (${n(deal)} − ${n(brk)})` : "", "Break-even probability before carry and costs.", "Ignoring the downside to the break price.", ["dealPrice", "breakPrice"], "Not a merger position."),
      metric("stopLoss", "Loss at stop", "usd_m", "If stop is hit", stopLoss, "Position P&L at the stop price", stop > 0 ? `exit at ${n(stop)}` : "", "Falsifiable exit rule in dollars.", "", ["stopPrice"], "No stop set."),
      metric("realized", "Realized P&L (after event)", "usd_m", "After the reveal", realized, "Position P&L at the realized price (graded separately from the process)", realizedPx ? `at ${n(realizedPx)}` : "", "Outcome is recorded separately from the ex ante decision.", "Judging the decision only by outcome.", [], "Not revealed yet."),
    ];
    return {
      metrics,
      schedule: {
        periods: m.rows.map((r) => r.label),
        rows: [
          { key: "prob", label: "Probability", unit: "pct", values: m.rows.map((r) => r.prob) },
          { key: "px", label: "Exit price", unit: "usd", values: m.rows.map((r) => r.px) },
          { key: "months", label: "Holding period (months)", unit: "months", values: m.rows.map((r) => r.months) },
          { key: "price", label: "Price P&L", unit: "usd_m", values: m.rows.map((r) => r.price), indent: 1 },
          { key: "hedge", label: "Hedge leg P&L", unit: "usd_m", values: m.rows.map((r) => r.hedge), indent: 1 },
          { key: "borrow", label: "Borrow cost", unit: "usd_m", values: m.rows.map((r) => r.borrow), indent: 1 },
          { key: "divs", label: "Dividends", unit: "usd_m", values: m.rows.map((r) => r.divs), indent: 1 },
          { key: "financing", label: "Financing", unit: "usd_m", values: m.rows.map((r) => r.financing), indent: 1 },
          { key: "total", label: "Total P&L", unit: "usd_m", values: m.rows.map((r) => r.total), emphasis: true },
          { key: "bps", label: "NAV contribution", unit: "bps", values: m.rows.map((r) => r.bps), emphasis: true },
        ],
        chart: [{ key: "total", label: "Total P&L", type: "bar" }],
      },
      warnings,
      reconciliations: [
        { label: "Scenario weights total 100%", ok: Math.abs(m.probSum - 1) < 1e-9, detail: `${pct(m.probSum)}` },
        { label: "P&L components sum to total", ok: m.rows.every((r) => Math.abs(r.price + r.hedge + r.borrow + r.divs + r.financing - r.total) < 1e-12), detail: "Price + hedge + borrow + dividends + financing" },
      ],
      flows: [],
    };
  },
};
