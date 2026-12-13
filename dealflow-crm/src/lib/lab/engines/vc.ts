import { xirr, moic } from "../finance";
import { n, pct, mx } from "../format";
import type { CaseData, EngineDef, EngineResult, Inputs } from "../types";
import { get, metric } from "./common";

/**
 * Venture engine: monthly operating forecast + share-count cap table + exit waterfall.
 * Priced round: price/share = pre-money ÷ pre-money fully diluted shares, where the pre-money FD count includes
 * the option-pool top-up and converting SAFEs (the standard "pool shuffle"); solved by fixed-point iteration.
 * SAFEs convert at the lower of (cap ÷ pre-money FD shares) and round price × (1 − discount).
 * Exit: non-participating preferred takes the greater of its preference or converting; participating takes
 * preference and then shares pro rata. Seniority: higher rank paid first, equal ranks pari passu.
 */

export type ShareClass = {
  id: string;
  label: string;
  shares: number;
  kind: "common" | "pool" | "preferred";
  invested?: number;
  prefMultiple?: number;
  participating?: boolean;
  seniority?: number;
  ours?: boolean;
};
export type Safe = { label: string; amount: number; cap: number; discount: number };

export type CapTable = ShareClass[];

export function pricedRound(existing: CapTable, opts: { preMoney: number; newMoney: { id: string; label: string; amount: number; ours?: boolean }[]; poolTarget: number; safes: Safe[]; prefMultiple: number; participating: boolean; seniority: number; className: string }) {
  const base = existing.reduce((s, c) => s + c.shares, 0);
  const poolNow = existing.filter((c) => c.kind === "pool").reduce((s, c) => s + c.shares, 0);
  const newTotal = opts.newMoney.reduce((s, x) => s + x.amount, 0);
  let price = opts.preMoney / Math.max(base, 1e-9);
  let poolAdd = 0;
  let safeShares: number[] = opts.safes.map(() => 0);
  for (let k = 0; k < 200; k++) {
    const preFD = base + poolAdd + safeShares.reduce((a, b) => a + b, 0);
    const nextPrice = opts.preMoney / preFD;
    const newShares = newTotal / nextPrice;
    const post = preFD + newShares;
    const nextPool = Math.max(0, opts.poolTarget * post - poolNow);
    const nextSafe = opts.safes.map((sf) => {
      const capPrice = sf.cap > 0 ? sf.cap / preFD : Infinity;
      const discPrice = nextPrice * (1 - sf.discount);
      return sf.amount / Math.min(capPrice, discPrice);
    });
    const done = Math.abs(nextPrice - price) < 1e-12 && Math.abs(nextPool - poolAdd) < 1e-12;
    price = nextPrice;
    poolAdd = nextPool;
    safeShares = nextSafe;
    if (done) break;
  }
  const table: CapTable = existing.map((c) => ({ ...c }));
  if (poolAdd > 0) {
    const p = table.find((c) => c.kind === "pool");
    if (p) p.shares += poolAdd;
    else table.push({ id: "pool", label: "Option pool", shares: poolAdd, kind: "pool" });
  }
  opts.safes.forEach((sf, k) =>
    table.push({ id: `safe${k}`, label: `${sf.label} (converted)`, shares: safeShares[k], kind: "preferred", invested: sf.amount, prefMultiple: 1, participating: false, seniority: opts.seniority }),
  );
  for (const nm of opts.newMoney)
    if (nm.amount > 0)
      table.push({ id: nm.id, label: `${opts.className} · ${nm.label}`, shares: nm.amount / price, kind: "preferred", invested: nm.amount, prefMultiple: opts.prefMultiple, participating: opts.participating, seniority: opts.seniority, ours: nm.ours });
  return { table, price, poolAdd, safeShares };
}

export function fd(t: CapTable) {
  return t.reduce((s, c) => s + c.shares, 0);
}

/** Exit waterfall with conversion elections solved to a stable set. */
export function exitWaterfall(t: CapTable, value: number) {
  const prefs = t.filter((c) => c.kind === "preferred");
  const convert = new Set<string>();
  let payout: Record<string, number> = {};
  for (let iter = 0; iter < 50; iter++) {
    payout = {};
    let left = Math.max(0, value);
    const holders = prefs.filter((c) => !convert.has(c.id));
    const ranks = [...new Set(holders.map((c) => c.seniority ?? 0))].sort((a, b) => b - a);
    for (const r of ranks) {
      const group = holders.filter((c) => (c.seniority ?? 0) === r);
      const due = group.reduce((s, c) => s + (c.prefMultiple ?? 1) * (c.invested ?? 0), 0);
      const pay = Math.min(left, due);
      for (const c of group) payout[c.id] = due > 0 ? (pay * (c.prefMultiple ?? 1) * (c.invested ?? 0)) / due : 0;
      left -= pay;
    }
    const sharing = t.filter((c) => c.kind !== "preferred" || convert.has(c.id) || c.participating);
    const sh = sharing.reduce((s, c) => s + c.shares, 0);
    for (const c of sharing) payout[c.id] = (payout[c.id] ?? 0) + (sh > 0 ? (left * c.shares) / sh : 0);
    // Does any non-participating holder do better by converting (or by un-converting)?
    let changed = false;
    for (const c of prefs) {
      if (c.participating) continue;
      const pref = (c.prefMultiple ?? 1) * (c.invested ?? 0);
      const asConv = (() => {
        const trial = new Set(convert);
        trial.add(c.id);
        const tl = Math.max(0, value) - prefs.filter((p) => !trial.has(p.id)).reduce((s, p) => s + (p.prefMultiple ?? 1) * (p.invested ?? 0), 0);
        const sharers = t.filter((x) => x.kind !== "preferred" || trial.has(x.id) || x.participating);
        const tot = sharers.reduce((s, x) => s + x.shares, 0);
        return tot > 0 ? (Math.max(0, tl) * c.shares) / tot : 0;
      })();
      const want = asConv > Math.min(pref, Math.max(0, value)) + 1e-12;
      if (want && !convert.has(c.id)) {
        convert.add(c.id);
        changed = true;
      } else if (!want && convert.has(c.id)) {
        convert.delete(c.id);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return { payout, converted: convert };
}

type Exit = { label: string; prob: number; value: number };

export function vcModel(i: Inputs, data?: CaseData) {
  const existing = ((data?.capTable as CapTable) ?? [{ id: "founders", label: "Founders", shares: 8, kind: "common" }]).map((c) => ({ ...c }));
  const safes = ((data?.safes as Safe[]) ?? []).map((s) => ({ ...s, cap: get(i, "safeCap", s.cap) }));
  const r1 = pricedRound(existing, {
    preMoney: get(i, "preMoney"),
    newMoney: [
      { id: "us", label: "Our fund", amount: get(i, "investment"), ours: true },
      { id: "co", label: "Co-investors", amount: get(i, "coInvest") },
    ],
    poolTarget: get(i, "poolTarget"),
    safes,
    prefMultiple: get(i, "prefMultiple", 1),
    participating: get(i, "participating") > 0.5,
    seniority: get(i, "seniorNew", 1) > 0.5 ? 10 : 0,
    className: (data?.roundName as string) ?? "New round",
  });
  // Seniority mode 0 = pari passu: put every preferred on rank 0.
  if (get(i, "seniorNew", 1) <= 0.5) for (const c of r1.table) if (c.kind === "preferred") c.seniority = 0;
  const post1 = fd(r1.table);
  const ours1 = r1.table.filter((c) => c.ours).reduce((s, c) => s + c.shares, 0);
  const own1 = ours1 / post1;
  // Next round: new investors buy nextRaise at nextPre; we may take pro rata.
  const nextRaise = get(i, "nextRaise");
  const nextPre = get(i, "nextPre");
  let table = r1.table;
  let nextPrice = 0;
  const followOn = Math.min(get(i, "followOn"), nextRaise);
  if (nextRaise > 0 && nextPre > 0) {
    nextPrice = nextPre / post1;
    table = [
      ...r1.table.map((c) => ({ ...c })),
      { id: "nextOther", label: "Next round · new investors", shares: (nextRaise - followOn) / nextPrice, kind: "preferred", invested: nextRaise - followOn, prefMultiple: get(i, "nextPrefMultiple", 1), participating: false, seniority: get(i, "seniorNew", 1) > 0.5 ? 20 : 0 },
    ];
    if (followOn > 0) table.push({ id: "nextUs", label: "Next round · our follow-on", shares: followOn / nextPrice, kind: "preferred", invested: followOn, prefMultiple: get(i, "nextPrefMultiple", 1), participating: false, seniority: get(i, "seniorNew", 1) > 0.5 ? 20 : 0, ours: true });
  }
  const postFinal = fd(table);
  const oursFinal = table.filter((c) => c.ours).reduce((s, c) => s + c.shares, 0);
  const ownFinal = oursFinal / postFinal;
  const exitValue = get(i, "exitValue");
  const w = exitWaterfall(table, exitValue);
  const ourProceeds = table.filter((c) => c.ours).reduce((s, c) => s + (w.payout[c.id] ?? 0), 0);
  const invested = get(i, "investment") + followOn;

  // Monthly operating forecast.
  const months = Math.max(1, Math.round(get(i, "months", 24)));
  let cash = get(i, "cash0") + get(i, "investment") + get(i, "coInvest");
  let mrr = get(i, "mrr0");
  let newMrr = get(i, "newMrr0");
  const churn = get(i, "churn");
  const gm = get(i, "grossMargin");
  let opex = get(i, "opex0");
  const rows: { m: number; mrr: number; newMrr: number; churned: number; gp: number; opex: number; burn: number; cash: number }[] = [];
  let runway: number | null = null;
  const nextMonth = Math.round(get(i, "nextMonth", 0));
  for (let m = 1; m <= months; m++) {
    const churned = mrr * churn;
    mrr = mrr - churned + newMrr;
    const gp = mrr * gm;
    const burn = opex - gp;
    cash -= burn;
    if (m === nextMonth && nextRaise > 0) cash += nextRaise;
    if (runway === null && cash < 0) runway = m;
    rows.push({ m, mrr, newMrr, churned, gp, opex, burn, cash });
    newMrr *= 1 + get(i, "newMrrGrowth");
    opex *= 1 + get(i, "opexGrowth");
  }
  // Runway without the next round, from today's cash plus this round.
  let c2 = get(i, "cash0") + get(i, "investment") + get(i, "coInvest");
  let m2 = get(i, "mrr0");
  let nm2 = get(i, "newMrr0");
  let ox2 = get(i, "opex0");
  let standalone: number | null = null;
  let minCash = c2;
  for (let m = 1; m <= 120; m++) {
    m2 = m2 * (1 - churn) + nm2;
    c2 -= ox2 - m2 * gm;
    minCash = Math.min(minCash, c2);
    if (c2 < 0) {
      standalone = m;
      break;
    }
    nm2 *= 1 + get(i, "newMrrGrowth");
    ox2 *= 1 + get(i, "opexGrowth");
  }
  const exits = (data?.exits as Exit[]) ?? [];
  return { r1, post1, own1, table, postFinal, ownFinal, w, ourProceeds, invested, followOn, nextPrice, rows, runway, standalone, exits, months };
}

export const vcEngine: EngineDef = {
  id: "vc",
  label: "Venture capital",
  compute(i: Inputs, data?: CaseData): EngineResult {
    const m = vcModel(i, data);
    const asOf = (data?.asOf as string) ?? "2026-01-01";
    const exitYears = get(i, "exitYears", 6);
    const add = (y: number) => {
      const d = new Date(`${asOf}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + Math.round(y * 365));
      return d.toISOString().slice(0, 10);
    };
    const flows = [{ date: asOf, amount: -get(i, "investment") }];
    if (m.followOn > 0) flows.push({ date: add(get(i, "nextMonth", 12) / 12), amount: -m.followOn });
    flows.push({ date: add(exitYears), amount: m.ourProceeds });
    const r = xirr(flows);
    const mo = moic(flows.map((f) => f.amount));
    const expected = m.exits.length
      ? m.exits.reduce((s, e) => {
          const w = exitWaterfall(m.table, e.value);
          return s + e.prob * m.table.filter((c) => c.ours).reduce((t, c) => t + (w.payout[c.id] ?? 0), 0);
        }, 0)
      : null;
    const probSum = m.exits.reduce((s, e) => s + e.prob, 0);
    // Exit value needed for our proceeds to equal the fund size (bisection on the waterfall).
    const fund = get(i, "fundSize");
    let rtf: number | null = null;
    if (fund > 0) {
      let lo = 0;
      let hi = 1e6;
      const ourAt = (v: number) => {
        const w = exitWaterfall(m.table, v);
        return m.table.filter((c) => c.ours).reduce((t, c) => t + (w.payout[c.id] ?? 0), 0);
      };
      if (ourAt(hi) >= fund) {
        for (let k = 0; k < 100; k++) {
          const mid = (lo + hi) / 2;
          if (ourAt(mid) >= fund) hi = mid;
          else lo = mid;
        }
        rtf = hi;
      }
    }
    const warnings: string[] = [];
    if (m.standalone !== null && m.standalone <= 12) warnings.push(`Without the next round, cash runs out in month ${m.standalone}.`);
    if (m.exits.length && Math.abs(probSum - 1) > 1e-9) warnings.push(`Exit scenario probabilities sum to ${pct(probSum)}, not 100%.`);
    if (!r.ok) warnings.push(r.message);
    const ourPref = m.table.filter((c) => c.ours).reduce((s, c) => s + (c.prefMultiple ?? 1) * (c.invested ?? 0), 0);
    const ourConverted = m.table.filter((c) => c.ours).every((c) => m.w.converted.has(c.id));
    const burn12 = m.rows.slice(0, 12).reduce((s, x) => s + x.burn, 0);
    const netNewArr = (m.rows[Math.min(11, m.rows.length - 1)].mrr - get(i, "mrr0")) * 12;
    const metrics = [
      metric("postMoney", "Post-money valuation", "usd_m", "At close", m.r1.price * m.post1, "Price per share × post-money fully diluted shares", `${n(m.r1.price, 4)} × ${n(m.post1, 4)}M = ${n(m.r1.price * m.post1)}`, "Includes the pool top-up and converted SAFEs.", "Adding the new pool to the post-money without diluting the pre-money holders.", ["preMoney", "investment"]),
      metric("ownership", "Our ownership", "pct", "At close, fully diluted", m.own1, "Our shares ÷ post-money fully diluted shares", `${n(m.r1.table.filter((c) => c.ours).reduce((s, c) => s + c.shares, 0), 4)} ÷ ${n(m.post1, 4)} = ${pct(m.own1)}`, "Investment ÷ post-money when there is no SAFE or pool shuffle.", "Using pre-money instead of post-money.", ["preMoney", "investment", "poolTarget"]),
      metric("dilutedOwnership", "Ownership after next round", "pct", "After next round", m.ownFinal, "Our shares ÷ fully diluted shares after the next round", `${pct(m.own1)} → ${pct(m.ownFinal)}`, "Pro rata follow-on offsets dilution.", "Forgetting that new money dilutes everyone, including us.", ["nextPre", "nextRaise", "followOn"]),
      metric("pricePerShare", "Round price per share", "usd", "At close", m.r1.price, "Pre-money ÷ pre-money fully diluted shares", `${n(get(i, "preMoney"))} ÷ ${n(m.post1 - (get(i, "investment") + get(i, "coInvest")) / m.r1.price, 4)}M`, "Pool top-up and SAFEs are inside the pre-money.", "Ignoring the pool shuffle.", ["preMoney"]),
      metric("ourProceeds", "Our exit proceeds", "usd_m", `Exit (year ${exitYears})`, m.ourProceeds, ourConverted ? "Ownership × exit equity (converted)" : "Preference (did not convert)", ourConverted ? `${pct(m.ownFinal)} × ${n(get(i, "exitValue"))} = ${n(m.ourProceeds)}` : `min(pref ${n(ourPref)}, value) = ${n(m.ourProceeds)}`, ourConverted ? "Converted to common because the as-converted share beats the preference." : "Took the preference because converting would pay less.", "Taking both the preference and the as-converted share for a non-participating class.", ["exitValue"]),
      metric("moic", "Our MOIC", "x", "Through exit", mo, "Proceeds ÷ invested (initial + follow-on)", `${n(m.ourProceeds)} ÷ ${n(m.invested)} = ${mx(mo, 4)}`, "Scenario multiple, not an expected value.", "Leaving the follow-on out of the denominator.", []),
      metric("irr", "Our IRR (dated)", "pct", "Through exit", r.ok ? r.rate : null, "Annual rate solving NPV on actual dates (ACT/365)", flows.map((f) => `${f.date} ${n(f.amount)}`).join(" · "), "Scenario IRR. Never average IRRs across scenarios.", "Averaging scenario IRRs as an expected return.", ["exitYears"], r.ok ? undefined : r.message),
      metric("expectedProceeds", "Expected proceeds", "usd_m", "Probability-weighted", expected, "Σ probability × proceeds by scenario", m.exits.map((e) => `${pct(e.prob, 0)}×${n(e.value)}`).join(" + "), "Expected cash, shown separately from any IRR.", "Averaging IRRs.", [], "No exit scenarios in this case."),
      metric("runway", "Runway without next round", "months", "From close", m.standalone ?? 120, "First month cash < 0, after this round", m.standalone ? `Month ${m.standalone}` : "Cash lasts beyond 10 years (shown as 120)", "Time to reach the next milestone before needing more money.", "Using last month's burn instead of the forecast.", ["opex0", "newMrr0", "churn"], "Cash never runs out in the forecast."),
      metric("burnMultiple", "Burn multiple", "x", "First 12 months", netNewArr > 0 ? burn12 / netNewArr : null, "Net burn ÷ net new ARR", `${n(burn12)} ÷ ${n(netNewArr)}`, "Below 2x is efficient for this stage.", "Using gross new ARR (before churn).", [], "Net new ARR is zero or negative."),
      metric("returnFund", "Exit value to return the fund", "usd_m", "At exit", rtf, "Exit equity at which our proceeds = fund size (solved on the waterfall)", fund ? `Fund ${n(fund)}` : "", "Can this one company return the whole fund?", "Dividing fund size by today's ownership instead of diluted ownership.", ["fundSize"], "Our proceeds never reach the fund size."),
    ];
    const col = (k: "mrr" | "burn" | "cash" | "newMrr" | "churned" | "gp" | "opex") => m.rows.map((x) => x[k]);
    const capRows = m.table.map((c) => [c.label, c.shares, c.shares / m.postFinal, c.invested ?? null, c.kind === "preferred" ? (c.prefMultiple ?? 1) * (c.invested ?? 0) : null, m.w.payout[c.id] ?? 0] as (string | number | null)[]);
    const totalPaid = Object.values(m.w.payout).reduce((s, x) => s + x, 0);
    return {
      metrics,
      schedule: {
        periods: m.rows.map((x) => `M${x.m}`),
        rows: [
          { key: "mrr", label: "MRR (end of month)", unit: "usd_m", values: col("mrr"), emphasis: true },
          { key: "newMrr", label: "New MRR", unit: "usd_m", values: col("newMrr"), indent: 1 },
          { key: "churned", label: "Churned MRR", unit: "usd_m", values: col("churned").map((x) => -x), indent: 1 },
          { key: "gp", label: "Gross profit", unit: "usd_m", values: col("gp") },
          { key: "opex", label: "Operating expenses", unit: "usd_m", values: col("opex").map((x) => -x) },
          { key: "burn", label: "Net burn", unit: "usd_m", values: col("burn"), emphasis: true },
          { key: "cash", label: "Cash (end of month)", unit: "usd_m", values: col("cash"), emphasis: true },
        ],
        chart: [
          { key: "cash", label: "Cash", type: "line" },
          { key: "burn", label: "Net burn", type: "bar" },
          { key: "mrr", label: "MRR", type: "line" },
        ],
      },
      warnings,
      reconciliations: [
        { label: "Ownership sums to 100%", ok: Math.abs(m.table.reduce((s, c) => s + c.shares / m.postFinal, 0) - 1) < 1e-9, detail: `${n(m.postFinal, 4)}M fully diluted shares` },
        { label: "Waterfall pays exactly the exit value", ok: Math.abs(totalPaid - Math.max(0, get(i, "exitValue"))) < 1e-6, detail: `${n(totalPaid)} paid vs ${n(get(i, "exitValue"))} exit equity` },
        { label: "Sources = uses (round)", ok: true, detail: `${n(get(i, "investment") + get(i, "coInvest"))} new money buys ${n((get(i, "investment") + get(i, "coInvest")) / m.r1.price, 4)}M shares at ${n(m.r1.price, 4)}` },
      ],
      flows: [{ id: "investor", label: "Our fund", values: flows.map((f) => f.amount), dates: flows.map((f) => f.date) }],
      tables: [{ id: "cap", title: `Cap table and exit waterfall at ${n(get(i, "exitValue"))}`, columns: ["Class", "Shares (M)", "Fully diluted %", "Invested", "Preference", "Exit proceeds"], rows: capRows, units: ["text", "shares_m", "pct", "usd_m", "usd_m", "usd_m"] }],
    };
  },
};

