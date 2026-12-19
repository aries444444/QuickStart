type Matrix = number[][]
type MatrixOp = 'det' | 'trace' | 'rank' | 'rref' | 'inverse' | 'solve' | 'multiply' | 'eigenvalues' | 'check_eigenpair'

export interface MathVerifyInput {
  operation: 'evaluate' | 'derivative' | 'integral' | 'equivalence' | 'matrix'
  expression?: string
  expression2?: string
  vars?: Record<string, number>
  variable?: 'x' | 't' | 'n'
  at?: number
  order?: 1 | 2
  lower?: number
  upper?: number
  matrixOp?: MatrixOp
  matrix?: Matrix
  matrixB?: Matrix
  vector?: number[]
  lambda?: number
}

export interface MathVerifyResult {
  ok: boolean
  value?: number | boolean | Matrix | (number | string)[]
  solutionType?: 'unique' | 'infinite' | 'inconsistent'
  residual?: number
  message?: string
  error?: string
}

function finite(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('需要有限实数，请检查参数、定义域和数值范围。')
  }
  return value
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) throw new Error('阶乘参数须为 0 至 170 的整数。')
  let product = 1
  for (let i = 2; i <= n; i++) product *= i
  return product
}

type RealFunction = (x: number) => number
const functions: Record<string, RealFunction> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  exp: Math.exp, ln: Math.log, log: Math.log, log10: Math.log10,
  sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round,
  fact: factorial,
}

// Parse once. Only the chosen variable changes between quadrature or difference samples.
function parseExpression(source: string | undefined, input: MathVerifyInput): RealFunction {
  if (typeof source !== 'string' || !source.trim()) throw new Error('缺少表达式。')
  if (source.length > 4096) throw new Error('表达式过长。')
  const tokens = source.match(/(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[a-zA-Z]\w*|\S/g) ?? []
  if (tokens.length > 1024) throw new Error('表达式过于复杂。')
  const variable = input.variable ?? 'x'
  const vars = input.vars ?? {}
  let pos = 0
  let depth = 0

  function take(token: string) {
    if (tokens[pos] !== token) return false
    pos++
    return true
  }

  function group(): RealFunction {
    if (!take('(')) throw new Error('缺少左括号。')
    const inner = sum()
    if (!take(')')) throw new Error('缺少右括号。')
    return inner
  }

  function atom(): RealFunction {
    if (tokens[pos] === '(') return group()
    const token = tokens[pos++]
    if (!token) throw new Error('表达式不完整。')
    if (/^[.\d]/.test(token)) {
      const n = finite(Number(token))
      return () => n
    }
    if (token === 'pi') return () => Math.PI
    if (token === 'e') return () => Math.E
    if (Object.hasOwn(functions, token)) {
      const fn = functions[token]
      const arg = group()
      return (x) => finite(fn(arg(x)))
    }
    if (/^[xtn]$/.test(token)) {
      if (token === variable && input.operation !== 'evaluate') return (x) => x
      if (!Object.hasOwn(vars, token)) throw new Error(`变量 ${token} 未赋值。`)
      const value = finite(vars[token])
      return () => value
    }
    throw new Error(`无法识别“${token}”。`)
  }

  // Power binds more tightly than a leading sign and associates to the right.
  function unary(): RealFunction {
    if (++depth > 100) throw new Error('表达式嵌套过深。')
    let result: RealFunction
    if (take('+')) result = unary()
    else if (take('-')) {
      const inner = unary()
      result = (x) => -inner(x)
    } else {
      result = atom()
      if (take('^')) {
        const base = result
        const exponent = unary()
        result = (x) => finite(base(x) ** exponent(x))
      }
    }
    depth--
    return result
  }

  function product(): RealFunction {
    let result = unary()
    while (tokens[pos] === '*' || tokens[pos] === '/') {
      const multiply = tokens[pos++] === '*'
      const left = result
      const right = unary()
      result = (x) => finite(multiply ? left(x) * right(x) : left(x) / right(x))
    }
    return result
  }

  function sum(): RealFunction {
    let result = product()
    while (tokens[pos] === '+' || tokens[pos] === '-') {
      const add = tokens[pos++] === '+'
      const left = result
      const right = product()
      result = (x) => finite(add ? left(x) + right(x) : left(x) - right(x))
    }
    return result
  }

  const result = sum()
  if (pos !== tokens.length) throw new Error(`多余的符号“${tokens[pos]}”。`)
  return result
}

function derivative(f: RealFunction, x: number, order: number) {
  if (order !== 1 && order !== 2) throw new Error('仅支持一阶或二阶导数。')
  const center = f(x)
  let h = 4 * Number.EPSILON ** (1 / (4 + order)) * Math.max(1, Math.min(Math.abs(x), 10))
  const sample = (step: number) => {
    const right = f(x + step) - center
    const left = f(x - step) - center
    const estimate = order === 1 ? (right - left) / (2 * step) : (right + left) / (step * step)
    return { right, left, estimate }
  }
  // Halve the step near domain boundaries and compare successive Richardson estimates.
  for (let i = 0; i < 20 && x + h / 4 !== x && x - h / 4 !== x; i++, h /= 2) {
    let a, b, c
    try {
      a = sample(h)
      b = sample(h / 2)
      c = sample(h / 4)
    } catch {
      continue
    }
    const coarse = (4 * b.estimate - a.estimate) / 3
    const fine = (4 * c.estimate - b.estimate) / 3
    const scale = Math.max(1, Math.abs(fine))
    if (Math.abs(fine - coarse) > 1e-8 * scale) continue

    // A central difference alone would report zero at the corner of abs(x).
    const gap = Math.abs(4 * (c.right + c.left) - (b.right + b.left)) / (h / 2)
    if (gap > 1e-5 * Math.max(1, Math.abs(c.right / h), Math.abs(c.left / h))) continue
    if (order === 2) {
      const curvature = (side: 'right' | 'left') =>
        (8 * (b[side] - 2 * c[side]) - (a[side] - 2 * b[side])) / (h / 2) ** 2
      if (Math.abs(curvature('left') - curvature('right')) > 1e-4 * scale) continue
    }
    return finite(fine)
  }
  throw new Error('差分未收敛，请检查该点是否可导。')
}

function integral(f: RealFunction, lower: number, upper: number) {
  if (lower === upper) return 0
  let budget = 50000
  function sample(x: number) {
    if (--budget < 0) throw new Error('积分未收敛，请缩小区间。')
    return f(finite(x))
  }
  function simpson(a: number, b: number, fa: number, fm: number, fb: number) {
    return finite((b - a) * (fa + 4 * fm + fb) / 6)
  }
  function refine(a: number, b: number, fa: number, fm: number, fb: number,
    whole: number, tolerance: number, depth: number): number {
    const m = (a + b) / 2
    const fl = sample((a + m) / 2)
    const fr = sample((m + b) / 2)
    const left = simpson(a, m, fa, fl, fm)
    const right = simpson(m, b, fm, fr, fb)
    const delta = left + right - whole
    // Stop shrinking the local budget below roundoff near endpoints such as sqrt(0).
    if (depth >= 3 && Math.abs(delta) <= 15 * Math.max(tolerance, roundoff)) {
      return left + right + delta / 15
    }
    if (depth >= 40 || m === a || m === b) throw new Error('积分未收敛，请检查区间内的奇点。')
    return refine(a, m, fa, fl, fm, left, tolerance / 2, depth + 1)
      + refine(m, b, fm, fr, fb, right, tolerance / 2, depth + 1)
  }
  const fa = sample(lower)
  const fb = sample(upper)
  const fm = sample((lower + upper) / 2)
  const whole = simpson(lower, upper, fa, fm, fb)
  const roundoff = 16 * Number.EPSILON * Math.max(1, Math.abs(whole))
  return finite(refine(lower, upper, fa, fm, fb, whole, 1e-9 * Math.max(1, Math.abs(whole)), 0))
}

function equivalence(f: RealFunction, g: RealFunction, variable: string): MathVerifyResult {
  let count = 0
  for (const x of [-7, -Math.PI, -2, -1.32, -1, -0.6, -0.125, 0, 0.07, 0.5, 0.875, 1, Math.SQRT2, 2, 3, 5.17, 10]) {
    let a: number
    let b: number
    try {
      a = f(x)
      b = g(x)
    } catch {
      continue // Compare only where both expressions have finite real values.
    }
    count++
    if (Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))) {
      return { ok: true, value: false, message: `反例 ${variable}=${fmt(x)}，两式分别为 ${fmt(a)} 和 ${fmt(b)}。` }
    }
  }
  if (count < 4) throw new Error('共同定义域内的有效采样点不足。')
  return { ok: true, value: true, message: `在 ${count} 个共同有效点数值一致，未证明恒等或定义域相同。` }
}

function matrix(value: Matrix | undefined): Matrix {
  if (!Array.isArray(value) || !value.length || !Array.isArray(value[0]) || !value[0].length) {
    throw new Error('需要非空矩阵。')
  }
  if (value.length > 256 || value[0].length > 256) throw new Error('矩阵行列数均须在 256 以内。')
  for (const row of value) {
    if (!Array.isArray(row) || row.length !== value[0].length) throw new Error('矩阵各行长度须相同。')
    for (const item of row) finite(item)
  }
  return value
}

function vector(value: number[] | undefined, length: number) {
  if (!Array.isArray(value) || value.length !== length) throw new Error(`需要 ${length} 维向量。`)
  return Array.from(value, finite)
}

function dot(row: number[], v: number[]) {
  return finite(row.reduce((sum, a, i) => sum + a * v[i], 0))
}

function trace(a: Matrix) {
  return finite(a.reduce((sum, row, i) => sum + row[i], 0))
}

// Only the coefficient columns can be pivots. Carry the RHS through the same row operations.
function eliminate(a: Matrix, rhs?: Matrix) {
  const n = a[0].length
  const rows = a.map((row, i) => [...row, ...(rhs?.[i] ?? [])])
  const pivots: number[] = []
  const tolerance = Number.EPSILON * Math.max(a.length, n) * 8
  let det = 1
  for (let col = 0; col < n && pivots.length < rows.length; col++) {
    const k = pivots.length
    let pivot = k
    for (let i = k + 1; i < rows.length; i++) {
      if (Math.abs(rows[i][col]) > Math.abs(rows[pivot][col])) pivot = i
    }
    const scale = Math.max(...a.map((row) => Math.abs(row[col])))
    if (Math.abs(rows[pivot][col]) <= tolerance * scale) {
      for (let i = k; i < rows.length; i++) rows[i][col] = 0
      continue
    }
    if (pivot !== k) {
      const tmp = rows[k]
      rows[k] = rows[pivot]
      rows[pivot] = tmp
      det = -det
    }
    const base = rows[k]
    const divisor = base[col]
    det *= divisor
    for (let j = col; j < base.length; j++) base[j] = finite(base[j] / divisor)
    for (let i = 0; i < rows.length; i++) {
      if (i === k) continue
      const row = rows[i]
      const factor = row[col]
      if (!factor) continue
      row[col] = 0
      for (let j = col + 1; j < row.length; j++) row[j] = finite(row[j] - factor * base[j])
    }
    pivots.push(col)
  }
  return { rows, pivots, rank: pivots.length, det: pivots.length === n ? det : 0, tolerance }
}

function solve(a: Matrix, b: number[]): MathVerifyResult {
  const { rows, pivots, rank, tolerance } = eliminate(a, b.map((x) => [x]))
  const n = a[0].length
  const value = Array<number>(n).fill(0)
  pivots.forEach((col, i) => { value[col] = rows[i][n] })
  // Check dependent equations on their own scale. A large unrelated RHS can hide 0 = 1.
  if (rank < a.length && a.some((row, i) => {
    const scale = row.reduce((sum, x, j) => sum + Math.abs(x * value[j]), Math.abs(b[i]))
    return Math.abs(dot(row, value) - b[i]) > tolerance * finite(scale)
  })) {
    return { ok: true, solutionType: 'inconsistent', message: '无解，增广矩阵的秩大于系数矩阵的秩。' }
  }
  return rank === n
    ? { ok: true, solutionType: 'unique', value, message: '唯一解' }
    : { ok: true, solutionType: 'infinite', value, message: `无穷多解，${n - rank} 个自由变量均取零时的特解` }
}

function complexPair(real: number, imag: number) {
  return [`${fmt(real)} + ${fmt(imag)}i`, `${fmt(real)} - ${fmt(imag)}i`]
}

function eigenvalues(a: Matrix): (number | string)[] {
  if (a.length !== 2 && a.length !== 3) throw new Error('仅支持二阶或三阶方阵的特征值。')
  if (a.every((row, i) => row.slice(0, i).every((v) => v === 0))
    || a.every((row, i) => row.slice(i + 1).every((v) => v === 0))) {
    return a.map((row, i) => row[i])
  }
  // Power-of-two scaling avoids introducing extra rounding into repeated roots.
  const maxEntry = Math.max(...a.flat().map(Math.abs))
  const scale = 2 ** Math.min(1023, Math.floor(Math.log2(maxEntry)))
  const normalized = a.map((row) => row.map((v) => v / scale))
  const mean = trace(normalized) / a.length
  const [[d, b, c], [e, f, g], last] = normalized.map((row, i) =>
    row.map((v, j) => i === j ? v - mean : v))
  const restore = (v: number) => {
    const sum = mean + v
    return Math.abs(sum) <= 8 * Number.EPSILON * Math.abs(mean) ? 0 : finite(sum * scale)
  }
  if (a.length === 2) {
    const halfDiff = (normalized[0][0] - normalized[1][1]) / 2
    const discriminant = halfDiff ** 2 + b * e
    if (Math.abs(discriminant) <= 8 * Number.EPSILON * (halfDiff ** 2 + Math.abs(b * e))) {
      return [restore(0), restore(0)]
    }
    if (discriminant < 0) return complexPair(restore(0), Math.sqrt(-discriminant) * scale)
    const root = Math.sqrt(discriminant)
    const larger = mean < 0 ? mean - root : mean + root
    // Recover the smaller root from the product to avoid subtractive cancellation.
    const det = normalized[0][0] * normalized[1][1] - b * e
    return [finite(larger * scale), larger === 0 ? 0 : finite(det / larger * scale)]
  }

  // Centering B = A - tr(A)I/3 gives the depressed cubic z³ + pz + q.
  const [h, i, j] = last
  const p = d * f + d * j + f * j - b * e - c * h - g * i
  const q = -(d * (f * j - g * i) - b * (e * j - g * h) + c * (e * i - f * h))
  const u = (q / 2) ** 2
  const v = (p / 3) ** 3
  const delta = u + v
  const roundoff = 64 * Number.EPSILON * (u + Math.abs(v))
  if (Math.abs(delta) <= roundoff) {
    const r = Math.cbrt(-q / 2)
    return [restore(2 * r), restore(-r), restore(-r)]
  }
  if (delta < 0) {
    const angle = Math.acos(Math.max(-1, Math.min(1, -q / (2 * Math.sqrt(-v))))) / 3
    return [0, 1, 2].map((k) => restore(2 * Math.sqrt(-p / 3) * Math.cos(angle - 2 * k * Math.PI / 3)))
  }
  const s = Math.cbrt(-q / 2 + (q > 0 ? -1 : 1) * Math.sqrt(delta))
  const t = -p / (3 * s)
  return [restore(s + t), ...complexPair(restore(-(s + t) / 2), Math.abs(s - t) * Math.sqrt(3) / 2 * scale)]
}

function verifyMatrix(input: MathVerifyInput): MathVerifyResult {
  const a = matrix(input.matrix)
  const n = a[0].length
  const op = input.matrixOp
  if (op === 'multiply') {
    const b = matrix(input.matrixB)
    if (b.length !== n) throw new Error('左矩阵列数须等于右矩阵行数。')
    const columns = b[0].map((_, j) => b.map((row) => row[j]))
    return { ok: true, value: a.map((row) => columns.map((col) => dot(row, col))) }
  }
  if (op === 'solve') return solve(a, vector(input.vector, a.length))
  if (op === 'rank') return { ok: true, value: eliminate(a).rank }
  if (op === 'rref') return { ok: true, value: eliminate(a).rows }
  if (a.length !== n) throw new Error('该运算需要方阵。')
  switch (op) {
    case 'trace': return { ok: true, value: trace(a) }
    case 'det': return { ok: true, value: finite(eliminate(a).det) }
    case 'inverse': {
      const identity = a.map((row, i) => row.map((_, j) => Number(i === j)))
      const { rows, rank } = eliminate(a, identity)
      if (rank !== n) throw new Error('矩阵不可逆。')
      return { ok: true, value: rows.map((row) => row.slice(n)) }
    }
    case 'eigenvalues': return { ok: true, value: eigenvalues(a), message: '特征值' }
    case 'check_eigenpair': {
      const v = vector(input.vector, n)
      const lambda = finite(input.lambda)
      const norm = finite(Math.hypot(...v))
      if (!norm) throw new Error('特征向量不能为零向量。')
      const residual = finite(Math.hypot(...a.map((row, i) => dot(row, v) - lambda * v[i])))
      const scale = Math.max(Math.abs(lambda), ...a.map((row) => Math.hypot(...row)))
      const value = residual / norm <= 1e-9 * finite(scale)
      return { ok: true, value, residual, message: `${value ? '符合' : '不符合'}特征对条件，‖Av − λv‖₂ = ${fmt(residual)}` }
    }
    default: throw new Error('未知矩阵运算。')
  }
}

export function verifyMathOperation(input: MathVerifyInput): MathVerifyResult {
  try {
    if (input.operation === 'matrix') return verifyMatrix(input)
    const f = parseExpression(input.expression, input)
    switch (input.operation) {
      case 'evaluate': return { ok: true, value: finite(f(0)) }
      case 'derivative': {
        const order = input.order ?? 1
        return { ok: true, value: derivative(f, finite(input.at), order), message: `${order} 阶导数近似值` }
      }
      case 'integral':
        return { ok: true, value: integral(f, finite(input.lower), finite(input.upper)), message: '定积分近似值' }
      case 'equivalence':
        return equivalence(f, parseExpression(input.expression2, input), input.variable ?? 'x')
      default: throw new Error('未知验算操作。')
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : '参数有误。' }
  }
}

function fmt(n: number) {
  return String(Number(finite(n).toPrecision(12)))
}

export function formatMathVerifyResult(res: MathVerifyResult): string {
  if (!res.ok) return `无法验算，${res.error || '请检查输入。'}`
  const { value, message } = res
  if (value === undefined || typeof value === 'boolean') return message ?? (value ? '成立' : '不成立')
  if (typeof value === 'number') return `${message ?? '结果'} = ${fmt(value)}`
  if (Array.isArray(value[0])) return (value as Matrix).map((row) => `[${row.map(fmt).join(', ')}]`).join('\n')
  const items = value.map((v) => typeof v === 'number' ? fmt(v) : v)
  return `${message ?? '结果'} [${items.join(', ')}]`
}
