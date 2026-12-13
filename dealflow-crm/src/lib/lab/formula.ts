/**
 * Restricted expression parser for the formula builder. Recursive descent over numbers, named line items
 * ([Name] or bare identifiers), + − × ÷ ^, parentheses and unary minus. Never evaluates user code.
 */
export type Expr =
  | { t: "num"; v: number }
  | { t: "var"; name: string }
  | { t: "neg"; e: Expr }
  | { t: "bin"; op: "+" | "-" | "*" | "/" | "^"; a: Expr; b: Expr };

type Tok = { k: "num"; v: number } | { k: "id"; v: string } | { k: "op"; v: string };

export function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const s = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.,]/.test(s[j])) j++;
      const raw = s.slice(i, j).replace(/,/g, "");
      let v = Number(raw);
      if (s[j] === "%") {
        v /= 100;
        j++;
      }
      if (!Number.isFinite(v)) throw new Error(`Bad number "${raw}"`);
      out.push({ k: "num", v });
      i = j;
      continue;
    }
    if (c === "[") {
      const j = s.indexOf("]", i);
      if (j < 0) throw new Error("Missing ]");
      out.push({ k: "id", v: s.slice(i + 1, j).trim() });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++;
      out.push({ k: "id", v: s.slice(i, j) });
      i = j;
      continue;
    }
    if ("+-*/^()".includes(c)) {
      out.push({ k: "op", v: c });
      i++;
      continue;
    }
    throw new Error(`Unexpected "${c}"`);
  }
  return out;
}

export function parse(src: string): Expr {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const take = () => toks[p++];
  function primary(): Expr {
    const t = take();
    if (!t) throw new Error("Expression ends too early");
    if (t.k === "num") return { t: "num", v: t.v };
    if (t.k === "id") return { t: "var", name: t.v };
    if (t.v === "(") {
      const e = add();
      const c = take();
      if (!c || c.v !== ")") throw new Error("Missing )");
      return e;
    }
    if (t.v === "-") return { t: "neg", e: unary() };
    if (t.v === "+") return unary();
    throw new Error(`Unexpected "${t.v}"`);
  }
  function unary(): Expr {
    return primary();
  }
  function pow(): Expr {
    const a = unary();
    const t = peek();
    if (t && t.k === "op" && t.v === "^") {
      take();
      return { t: "bin", op: "^", a, b: pow() };
    }
    return a;
  }
  function mul(): Expr {
    let a = pow();
    for (;;) {
      const t = peek();
      if (t && t.k === "op" && (t.v === "*" || t.v === "/")) {
        take();
        a = { t: "bin", op: t.v as "*" | "/", a, b: pow() };
      } else return a;
    }
  }
  function add(): Expr {
    let a = mul();
    for (;;) {
      const t = peek();
      if (t && t.k === "op" && (t.v === "+" || t.v === "-")) {
        take();
        a = { t: "bin", op: t.v as "+" | "-", a, b: mul() };
      } else return a;
    }
  }
  const e = add();
  if (p < toks.length) throw new Error(`Unexpected "${(toks[p] as Tok).v}"`);
  return e;
}

export function evaluate(e: Expr, vars: Record<string, number>): number {
  switch (e.t) {
    case "num":
      return e.v;
    case "var": {
      const key = Object.keys(vars).find((k) => k.toLowerCase() === e.name.toLowerCase());
      if (key === undefined) throw new Error(`Unknown line item "${e.name}"`);
      return vars[key];
    }
    case "neg":
      return -evaluate(e.e, vars);
    case "bin": {
      const a = evaluate(e.a, vars);
      const b = evaluate(e.b, vars);
      if (e.op === "+") return a + b;
      if (e.op === "-") return a - b;
      if (e.op === "*") return a * b;
      if (e.op === "/") {
        if (b === 0) throw new Error("Division by zero");
        return a / b;
      }
      return Math.pow(a, b);
    }
  }
}

/** Parse + evaluate; returns an error message instead of throwing. */
export function evalFormula(src: string, vars: Record<string, number>): { ok: true; value: number } | { ok: false; error: string } {
  try {
    if (!src.trim()) return { ok: false, error: "Empty formula" };
    const v = evaluate(parse(src), vars);
    if (!Number.isFinite(v)) return { ok: false, error: "Result is not a finite number" };
    return { ok: true, value: v };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Invalid formula" };
  }
}
