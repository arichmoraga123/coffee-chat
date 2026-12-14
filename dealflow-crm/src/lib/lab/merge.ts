/**
 * Three-way merge for a shared team attempt. `base` is the state this client last synced from the server,
 * `mine` is this client's current state and `theirs` is the newer server state a teammate saved.
 * Per key, recursively: whoever changed a value since `base` wins; if both changed it, plain objects merge key by
 * key and anything else takes this client's value (the most recent edit). Arrays are values, except pins and deck flags (sets),
 * which union both sides' additions and drop either side's removals.
 */
type J = unknown;

const isObj = (v: J): v is Record<string, J> => typeof v === "object" && v !== null && !Array.isArray(v);

export function same(a: J, b: J): boolean {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number") return Number.isNaN(a) && Number.isNaN(b);
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isObj(a) && isObj(b)) {
    const ka = Object.keys(a).filter((k) => a[k] !== undefined);
    const kb = Object.keys(b).filter((k) => b[k] !== undefined);
    return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
  }
  return false;
}

/** Set members compare by value, or by `id` for objects (deck flags). */
const ident = (x: J): J => (isObj(x) && typeof x.id === "string" ? `#${x.id}` : x);

function mergeSet(base: J, mine: J, theirs: J): J {
  const b = new Set((Array.isArray(base) ? base : []).map(ident));
  const m = (Array.isArray(mine) ? mine : []).map(ident);
  const t = (Array.isArray(theirs) ? theirs : []).map(ident);
  const removed = new Set([...b].filter((x) => !m.includes(x) || !t.includes(x)));
  const all = [...(Array.isArray(theirs) ? theirs : []), ...(Array.isArray(mine) ? mine : [])];
  const seen = new Set<J>();
  const out: J[] = [];
  for (const x of all) {
    const k = ident(x);
    if (seen.has(k) || (b.has(k) && removed.has(k))) continue;
    seen.add(k);
    out.push(x);
  }
  return out;
}

const SET_KEYS = new Set(["pins", "deckFlags"]);

export function mergeValue(base: J, mine: J, theirs: J, key = ""): J {
  if (same(mine, base)) return theirs;
  if (same(theirs, base) || same(mine, theirs)) return mine;
  if (SET_KEYS.has(key)) return mergeSet(base, mine, theirs);
  if (isObj(mine) && isObj(theirs)) {
    const b = isObj(base) ? base : {};
    const out: Record<string, J> = {};
    for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs), ...Object.keys(b)])) {
      const v = mergeValue(b[k], mine[k], theirs[k], k);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  return mine;
}

export function mergeState<T>(base: T, mine: T, theirs: T): T {
  return mergeValue(base, mine, theirs) as T;
}
