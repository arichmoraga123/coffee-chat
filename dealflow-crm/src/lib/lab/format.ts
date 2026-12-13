import type { Unit } from "./types";

/** Display-only rounding. Raw values are never rounded in calculations. */
export function fmt(v: number | null | undefined, unit: Unit, digits?: number): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "n/a";
  const neg = v < 0;
  const a = Math.abs(v);
  const num = (n: number, d: number) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  let s: string;
  switch (unit) {
    case "usd_m":
      s = `$${num(a, digits ?? 2)}M`;
      break;
    case "usd":
      s = `$${num(a, digits ?? 2)}`;
      break;
    case "x":
      s = `${num(a, digits ?? 2)}x`;
      break;
    case "pct":
      s = `${num(a * 100, digits ?? 2)}%`;
      break;
    case "bps":
      s = `${num(a * 10000, digits ?? 0)} bps`;
      break;
    case "years":
      s = `${num(a, digits ?? 1)} yrs`;
      break;
    case "months":
      s = `${num(a, digits ?? 1)} mo`;
      break;
    case "cents":
      s = `${num(a * 100, digits ?? 2)}¢`;
      break;
    case "shares_m":
      s = `${num(a, digits ?? 3)}M sh`;
      break;
    case "mwh_k":
      s = `${num(a, digits ?? 1)}k MWh`;
      break;
    case "count":
      s = num(a, digits ?? 0);
      break;
    default:
      s = num(a, digits ?? 2);
  }
  return neg ? `−${s}` : s;
}

/** Compact number for formulas: 4 significant decimals without unit. */
export function n(v: number | null | undefined, d = 2): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "n/a";
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  return v < 0 ? `−${s}` : s;
}

export const pct = (v: number | null | undefined, d = 2) => fmt(v, "pct", d);
export const mx = (v: number | null | undefined, d = 2) => fmt(v, "x", d);

export function unitLabel(u: Unit): string {
  return (
    {
      usd_m: "$M",
      usd: "$",
      x: "x",
      pct: "%",
      bps: "bps",
      years: "years",
      months: "months",
      cents: "¢ per $",
      count: "#",
      shares_m: "M shares",
      mwh_k: "k MWh",
      text: "",
    } as Record<Unit, string>
  )[u];
}

/** Converts a raw stored value to what the student types (percent as 9 not 0.09). */
export function toDisplayInput(v: number, unit: Unit): number {
  if (unit === "pct" || unit === "cents") return round(v * 100, 10);
  if (unit === "bps") return round(v * 10000, 8);
  return v;
}
export function fromDisplayInput(v: number, unit: Unit): number {
  if (unit === "pct" || unit === "cents") return v / 100;
  if (unit === "bps") return v / 10000;
  return v;
}
export function round(v: number, d: number) {
  const f = Math.pow(10, d);
  return Math.round(v * f) / f;
}
