/**
 * Lightweight, safe LaTeX & math expression parser/evaluator for interactive plotting.
 * Zero eval() / Function() usage — pure recursive-descent parser.
 * Supports:
 *  - Cartesian functions: y = f(x), f(x) = ..., or bare expressions in x
 *  - Multi-curve expressions separated by `;` or newline
 *  - Polar curves: r = f(\theta) / r = f(theta)
 *  - Definite integrals: \int_{a}^{b} f(x)\,dx (auto-plots f(x), shades [a, b], computes numerical integral)
 */

export interface PlottableCurve {
  label: string
  latex: string
  mode: 'cartesian' | 'polar'
  evalFn: (v: number) => number
  integralRange?: { a: number; b: number; area: number }
}

export interface PlotParseResult {
  ok: boolean
  curves: PlottableCurve[]
  error?: string
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' }
  | { type: 'bar' }

const MATH_FUNCS: Record<string, (a: number, b?: number) => number> = {
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  cot: (x) => 1 / Math.tan(x),
  sec: (x) => 1 / Math.cos(x),
  csc: (x) => 1 / Math.sin(x),
  asin: (x) => Math.asin(x),
  acos: (x) => Math.acos(x),
  atan: (x) => Math.atan(x),
  arcsin: (x) => Math.asin(x),
  arccos: (x) => Math.acos(x),
  arctan: (x) => Math.atan(x),
  sinh: (x) => Math.sinh(x),
  cosh: (x) => Math.cosh(x),
  tanh: (x) => Math.tanh(x),
  sqrt: (x) => Math.sqrt(x),
  cbrt: (x) => Math.cbrt(x),
  abs: (x) => Math.abs(x),
  ln: (x) => Math.log(x),
  log: (x) => Math.log10(x),
  log2: (x) => Math.log2(x),
  exp: (x) => Math.exp(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  sign: (x) => Math.sign(x),
  pow: (a, b = 1) => Math.pow(a, b),
  nthroot: (n, x = 0) => (x < 0 && Math.abs(n % 2) === 1 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n)),
}

/** Extract a balanced {...} group starting at index `start` (which points to `{`) */
function readBraceGroup(str: string, start: number): { content: string; end: number } | null {
  if (str[start] !== '{') return null
  let depth = 0
  for (let i = start; i < str.length; i++) {
    if (str[i] === '{') depth++
    else if (str[i] === '}') {
      depth--
      if (depth === 0) {
        return { content: str.slice(start + 1, i), end: i + 1 }
      }
    }
  }
  return null
}

/** Read either a `{...}` group or a single char/token (for LaTeX like \frac12 or \int_0^1) */
function readLatexArg(str: string, start: number): { content: string; end: number } | null {
  let i = start
  while (i < str.length && str[i] === ' ') i++
  if (i >= str.length) return null
  if (str[i] === '{') return readBraceGroup(str, i)
  if (str[i] === '\\') {
    const m = str.slice(i).match(/^\\[a-zA-Z]+/)
    if (m) return { content: m[0], end: i + m[0].length }
  }
  return { content: str[i], end: i + 1 }
}

/** Normalize LaTeX constructs (\frac, \sqrt, \sin^2, \cdot, \left, etc.) into standard math syntax */
export function normalizeLatexToExpr(rawLatex: string): string {
  let s = rawLatex.trim()

  // Strip surrounding $...$ or $$...$$
  s = s.replace(/^\$\$?|\$\$?$/g, '').trim()

  // Remove spacing & display macros
  s = s
    .replace(/\\(?:displaystyle|textstyle|scriptstyle|left|right|big|Big|bigg|Bigg)\b/g, '')
    .replace(/\\[,;:! ]/g, ' ')
    .replace(/\\quad|\\qquad/g, ' ')
    .replace(/\\cdot|\\times/g, '*')
    .replace(/\\div/g, '/')
    .replace(/\\pi\b/g, 'pi')
    .replace(/π/g, 'pi')
    .replace(/\\theta\b/g, 'theta')
    .replace(/θ/g, 'theta')
    .replace(/\\infty\b/g, 'Infinity')
    .replace(/−/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')

  // Iteratively expand \frac{a}{b} and \dfrac{a}{b}
  let guard = 0
  while (/\\[dt]?frac\b/.test(s) && guard++ < 20) {
    const idx = s.search(/\\[dt]?frac\b/)
    const cmdMatch = s.slice(idx).match(/^\\[dt]?frac/)
    if (!cmdMatch) break
    const arg1 = readLatexArg(s, idx + cmdMatch[0].length)
    if (!arg1) break
    const arg2 = readLatexArg(s, arg1.end)
    if (!arg2) break
    s = s.slice(0, idx) + `((${arg1.content})/(${arg2.content}))` + s.slice(arg2.end)
  }

  // Iteratively expand \sqrt[n]{x} and \sqrt{x}
  guard = 0
  while (/\\sqrt\b/.test(s) && guard++ < 20) {
    const idx = s.search(/\\sqrt\b/)
    let pos = idx + 5
    while (pos < s.length && s[pos] === ' ') pos++
    if (s[pos] === '[') {
      const closeBracket = s.indexOf(']', pos)
      if (closeBracket < 0) break
      const rootDeg = s.slice(pos + 1, closeBracket)
      const arg = readLatexArg(s, closeBracket + 1)
      if (!arg) break
      s = s.slice(0, idx) + `nthroot(${rootDeg},${arg.content})` + s.slice(arg.end)
    } else {
      const arg = readLatexArg(s, pos)
      if (!arg) break
      s = s.slice(0, idx) + `sqrt(${arg.content})` + s.slice(arg.end)
    }
  }

  // Handle \operatorname{...} and \mathrm{...}
  s = s.replace(/\\(?:operatorname|mathrm|text)\{([a-zA-Z]+)\}/g, '$1')

  // Handle trig/log powers like \sin^2(x) or \cos^{2} x -> (sin(x))^2
  s = s.replace(
    /\\?(sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|ln|log)\s*\^\s*(\{[^}]+\}|[0-9]+)\s*\(([^()]+)\)/g,
    (_, fn: string, exp: string, arg: string) => `((${fn}(${arg}))^(${exp.replace(/^\{|\}$/g, '')}))`,
  )
  s = s.replace(
    /\\?(sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|ln|log)\s*\^\s*(\{[^}]+\}|[0-9]+)\s*([a-zA-Z]+)/g,
    (_, fn: string, exp: string, arg: string) => `((${fn}(${arg}))^(${exp.replace(/^\{|\}$/g, '')}))`,
  )

  // Strip remaining leading backslashes before known function names
  s = s.replace(
    /\\(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|cot|sec|csc|asin|acos|atan|ln|log|exp|abs|sqrt|cbrt|floor|ceil)\b/g,
    '$1',
  )

  // Handle \lvert ... \rvert -> abs(...)
  s = s.replace(/\\lvert/g, '|').replace(/\\rvert/g, '|')

  // Convert remaining curly braces `{...}` into parentheses `(...)`
  s = s.replace(/\{/g, '(').replace(/\}/g, ')')

  return s.trim()
}

function tokenize(expr: string): Token[] | null {
  const tokens: Token[] = []
  let i = 0
  while (i < expr.length) {
    const ch = expr[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (/[0-9.]/.test(ch)) {
      const m = expr.slice(i).match(/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/)
      if (!m) return null
      tokens.push({ type: 'num', value: Number(m[0]) })
      i += m[0].length
      continue
    }
    if (/[a-zA-Z]/.test(ch)) {
      const m = expr.slice(i).match(/^[a-zA-Z]+/)
      if (!m) return null
      const word = m[0]
      if (word in MATH_FUNCS || word === 'pi' || word === 'theta' || word === 'Infinity') {
        tokens.push({ type: 'ident', value: word })
      } else {
        // Split implicit single-letter products like `xe` -> `x`, `e` or `ex` -> `e`, `x`
        for (const c of word) {
          tokens.push({ type: 'ident', value: c })
        }
      }
      i += word.length
      continue
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'op', value: ch })
      i++
      continue
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' })
      i++
      continue
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' })
      i++
      continue
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' })
      i++
      continue
    }
    if (ch === '|') {
      tokens.push({ type: 'bar' })
      i++
      continue
    }
    // Unsupported character (e.g., logical quantifiers, backslashes, matrices)
    return null
  }

  // Insert implicit `*` tokens where mathematically expected (e.g. 2x, x(x+1), 2sin(x), (a)(b))
  const out: Token[] = []
  for (let k = 0; k < tokens.length; k++) {
    const cur = tokens[k]
    const prev = out[out.length - 1]
    if (prev) {
      const prevIsVal =
        prev.type === 'num' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && !(prev.value in MATH_FUNCS))
      const curStartsVal =
        cur.type === 'num' || cur.type === 'ident' || cur.type === 'lparen'
      if (prevIsVal && curStartsVal) {
        out.push({ type: 'op', value: '*' })
      }
    }
    out.push(cur)
  }
  return out
}

type AstNode = (varVal: number) => number

const MAX_EXPR_LENGTH = 500
const MAX_TOKENS = 256
const MAX_AST_DEPTH = 32
const MAX_CURVES_PER_PLOT = 8
const MAX_COORD_MAGNITUDE = 1e6

function stripTrailingDifferential(body: string): string {
  // Linear-time removal of trailing `\, dx` / `dx` / `dt` / `du` (avoids quadratic regex backtracking)
  const trimmed = body.trimEnd()
  const match = trimmed.match(/d\s*[xtu]$/i)
  if (!match || match.index === undefined) return trimmed
  let cut = match.index
  while (cut > 0) {
    if (/\s/.test(trimmed[cut - 1])) {
      cut--
    } else if (cut >= 2 && trimmed[cut - 2] === '\\' && /[,;:]/.test(trimmed[cut - 1])) {
      cut -= 2
    } else {
      break
    }
  }
  return trimmed.slice(0, cut).trim()
}

function compileExpression(expr: string, varName: 'x' | 'theta'): AstNode | null {
  if (!expr || expr.length > MAX_EXPR_LENGTH) return null
  const tokens = tokenize(expr)
  if (!tokens || tokens.length === 0 || tokens.length > MAX_TOKENS) return null

  let pos = 0
  let depth = 0
  const peek = () => tokens[pos]
  const consume = () => tokens[pos++]

  function enter(): boolean {
    depth++
    return depth <= MAX_AST_DEPTH
  }
  function leave() {
    depth--
  }

  function parseAdd(): AstNode | null {
    if (!enter()) return null
    try {
      const first: AstNode | null = parseMul()
      if (!first) return null
      const terms: Array<{ sign: 1 | -1; fn: AstNode }> = [{ sign: 1, fn: first }]
      while (peek()?.type === 'op' && (peek() as { value: string }).value.match(/^[+-]$/)) {
        const op = (consume() as { type: 'op'; value: '+' | '-' }).value
        const right: AstNode | null = parseMul()
        if (!right) return null
        terms.push({ sign: op === '+' ? 1 : -1, fn: right })
      }
      if (terms.length === 1) return first
      // Iterative evaluation avoids JS call-stack overflow on long sums
      return (v: number) => {
        let acc = 0
        for (let i = 0; i < terms.length; i++) {
          acc += terms[i].sign * terms[i].fn(v)
        }
        return acc
      }
    } finally {
      leave()
    }
  }

  function parseMul(): AstNode | null {
    if (!enter()) return null
    try {
      const first: AstNode | null = parseUnary()
      if (!first) return null
      const factors: Array<{ op: '*' | '/'; fn: AstNode }> = []
      while (peek()?.type === 'op' && (peek() as { value: string }).value.match(/^[*/]$/)) {
        const op = (consume() as { type: 'op'; value: '*' | '/' }).value
        const right: AstNode | null = parseUnary()
        if (!right) return null
        factors.push({ op, fn: right })
      }
      if (factors.length === 0) return first
      return (v: number) => {
        let acc = first(v)
        for (let i = 0; i < factors.length; i++) {
          acc = factors[i].op === '*' ? acc * factors[i].fn(v) : acc / factors[i].fn(v)
        }
        return acc
      }
    } finally {
      leave()
    }
  }

  function parseUnary(): AstNode | null {
    if (!enter()) return null
    try {
      const tok = peek()
      if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        consume()
        const inner = parseUnary()
        if (!inner) return null
        return tok.value === '-' ? (v) => -inner(v) : inner
      }
      return parsePow()
    } finally {
      leave()
    }
  }

  function parsePow(): AstNode | null {
    if (!enter()) return null
    try {
      const base = parsePrimary()
      if (!base) return null
      if (peek()?.type === 'op' && (peek() as { value: string }).value === '^') {
        consume()
        const exp = parseUnary()
        if (!exp) return null
        return (v) => Math.pow(base(v), exp(v))
      }
      return base
    } finally {
      leave()
    }
  }

  function parsePrimary(): AstNode | null {
    if (!enter()) return null
    try {
      const tok = peek()
      if (!tok) return null

      if (tok.type === 'num') {
        consume()
        const val = tok.value
        return () => val
      }

      if (tok.type === 'lparen') {
        consume()
        const inner = parseAdd()
        if (!inner || peek()?.type !== 'rparen') return null
        consume()
        return inner
      }

      if (tok.type === 'bar') {
        consume()
        const inner = parseAdd()
        if (!inner || peek()?.type !== 'bar') return null
        consume()
        return (v) => Math.abs(inner(v))
      }

      if (tok.type === 'ident') {
        consume()
        const name = tok.value
        if (name === 'pi') return () => Math.PI
        if (name === 'e') return () => Math.E
        if (name === 'Infinity') return () => Infinity
        if (name === varName || (varName === 'x' && (name === 't' || name === 'u'))) {
          return (v) => v
        }
        if (name in MATH_FUNCS) {
          const fn = MATH_FUNCS[name]
          if (peek()?.type === 'lparen') {
            consume()
            const arg1 = parseAdd()
            if (!arg1) return null
            let arg2: AstNode | null = null
            if (peek()?.type === 'comma') {
              consume()
              arg2 = parseAdd()
              if (!arg2) return null
            }
            if (peek()?.type !== 'rparen') return null
            consume()
            return arg2 ? (v) => fn(arg1(v), arg2(v)) : (v) => fn(arg1(v))
          }
          // Allow shorthand like `sin x` or `cos 2x`
          const arg = parsePow()
          if (!arg) return null
          return (v) => fn(arg(v))
        }
        // Unknown variable (e.g. arbitrary parameter a, b, c) — cannot plot directly without value
        return null
      }

      return null
    } finally {
      leave()
    }
  }

  const ast = parseAdd()
  if (!ast || pos !== tokens.length) return null
  return ast
}

/** Evaluate a constant expression (like integral bounds `0`, `\pi`, `-\pi/2`, `2`) */
function evalConstant(raw: string): number | null {
  const norm = normalizeLatexToExpr(raw)
  const fn = compileExpression(norm, 'x')
  if (!fn) return null
  const val = fn(0)
  return Number.isFinite(val) ? val : null
}

/** Composite Simpson's rule numerical integration for definite integral visualization */
function integrateSimpson(fn: (x: number) => number, a: number, b: number, steps = 200): number {
  const n = steps % 2 === 0 ? steps : steps + 1
  const h = (b - a) / n
  let sum = 0
  for (let i = 0; i <= n; i++) {
    const x = a + i * h
    const y = fn(x)
    if (!Number.isFinite(y)) continue
    const w = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2
    sum += w * y
  }
  return (sum * h) / 3
}

/** Parse a single LaTeX/math line into a PlottableCurve */
function parseSingleCurve(rawLine: string): PlottableCurve | null {
  const trimmed = rawLine.trim().replace(/^\$\$?|\$\$?$/g, '').trim()
  if (!trimmed || trimmed.length > MAX_EXPR_LENGTH) return null

  // Reject pure logic/set/matrix expressions immediately
  if (/\\(?:forall|exists|in|notin|subseteq|begin|Rightarrow|Leftrightarrow|implies|equiv|approx)\b/.test(trimmed)) {
    return null
  }

  // 1. Definite integral detection: \int_{a}^{b} f(x) \, dx
  const intMatch = trimmed.match(/^\\int\s*_/)
  if (intMatch) {
    const afterUnder = trimmed.slice(intMatch[0].length)
    const lower = readLatexArg(afterUnder, 0)
    if (lower) {
      const rest = afterUnder.slice(lower.end).trim()
      if (rest.startsWith('^')) {
        const upper = readLatexArg(rest, 1)
        if (upper) {
          const body = stripTrailingDifferential(rest.slice(upper.end).trim())
          const a = evalConstant(lower.content)
          const b = evalConstant(upper.content)
          const normBody = normalizeLatexToExpr(body)
          const fn = compileExpression(normBody, 'x')
          if (
            fn &&
            a !== null &&
            b !== null &&
            Math.abs(a) <= MAX_COORD_MAGNITUDE &&
            Math.abs(b) <= MAX_COORD_MAGNITUDE &&
            Math.abs(b - a) < 1000
          ) {
            const area = integrateSimpson(fn, a, b)
            return {
              label: `∫ f(x) dx`,
              latex: trimmed,
              mode: 'cartesian',
              evalFn: fn,
              integralRange: { a, b, area },
            }
          }
        }
      }
    }
  }

  // 2. Polar curve detection: r = f(\theta) or r(\theta) = ...
  const polarMatch = trimmed.match(/^r(?:\s*\(\s*(?:\\theta|theta|θ)\s*\))?\s*=\s*(.+)$/i)
  if (polarMatch) {
    const rhs = normalizeLatexToExpr(polarMatch[1])
    const fn = compileExpression(rhs, 'theta')
    if (fn) {
      return {
        label: trimmed,
        latex: trimmed,
        mode: 'polar',
        evalFn: fn,
      }
    }
  }

  // 3. Standard Cartesian y = f(x) or f(x) = ... or bare expression in x
  let rhsRaw = trimmed
  const lhsMatch = trimmed.match(/^(?:y|[fgh]\s*\(\s*[xtu]\s*\))\s*=\s*(.+)$/i)
  if (lhsMatch) {
    rhsRaw = lhsMatch[1]
  } else if (trimmed.includes('=')) {
    // Equations like `a + b = c` without y=/f(x)= on LHS aren't explicit y=f(x) functions
    return null
  }

  const norm = normalizeLatexToExpr(rhsRaw)
  // Must actually reference x/t/u or be a non-trivial numeric function (avoid plotting bare numbers like "42" or single constants like "\pi")
  if (!/\b[xtu]\b/.test(norm) && !/[+\-*/^]/.test(norm)) {
    return null
  }
  const fn = compileExpression(norm, 'x')
  if (!fn) return null

  // Smoke-test at least one finite point in [-10, 10]
  let finiteHits = 0
  for (let x = -8; x <= 8; x += 0.5) {
    if (Number.isFinite(fn(x))) finiteHits++
  }
  if (finiteHits === 0) return null

  return {
    label: trimmed,
    latex: trimmed,
    mode: 'cartesian',
    evalFn: fn,
  }
}

/** Parse one or more formulas (separated by `;` or newline) into plottable curves */
export function parsePlotInput(input: string): PlotParseResult {
  try {
    if (!input || input.length > MAX_EXPR_LENGTH * MAX_CURVES_PER_PLOT) {
      return { ok: false, curves: [], error: '公式过长，暂不支持直接绘图' }
    }
    const lines = input
      .split(/[\n;]+/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, MAX_CURVES_PER_PLOT)

    if (lines.length === 0) {
      return { ok: false, curves: [], error: '请输入可绘制的表达式（如 y = sin(x)）' }
    }

    const curves: PlottableCurve[] = []
    for (const line of lines) {
      const parsed = parseSingleCurve(line)
      if (parsed) curves.push(parsed)
    }

    if (curves.length === 0) {
      return {
        ok: false,
        curves: [],
        error: '当前公式暂不支持直接绘图（支持 y = f(x)、极坐标 r = f(θ) 与定积分）',
      }
    }

    return { ok: true, curves }
  } catch {
    return { ok: false, curves: [], error: '当前公式暂不支持直接绘图' }
  }
}

export function canPlotLatex(latex: string): boolean {
  try {
    return parsePlotInput(latex).ok
  } catch {
    return false
  }
}

/** Extract all unique plottable `$...$` / `$$...$$` formulas from a Markdown document */
export function extractPlottableFormulasFromMarkdown(markdown: string): string[] {
  if (!markdown) return []
  // Ignore both fenced code blocks AND inline `...` code spans
  const stripped = markdown.replace(/```[\s\S]*?```|`[^`\n]+`/g, '')
  const regex = /\$\$([\s\S]+?)\$\$|(?<!\\)\$([^$\n]+?)(?<!\\)\$/g
  const checked = new Set<string>()
  const out: string[] = []
  let match: RegExpExecArray | null
  let scanned = 0
  while ((match = regex.exec(stripped)) !== null) {
    if (scanned++ >= 60) break
    const expr = (match[1] ?? match[2] ?? '').trim()
    if (!expr || expr.length > MAX_EXPR_LENGTH || checked.has(expr)) continue
    checked.add(expr)
    if (canPlotLatex(expr)) {
      out.push(expr)
      if (out.length >= 12) break
    }
  }
  return out
}
