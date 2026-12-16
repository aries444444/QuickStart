export type MathSymbolCategory =
  | '常用结构'
  | '希腊字母'
  | '逻辑与关系'
  | '微积分与集合'
  | '线代与向量'

export interface MathSymbolItem {
  id: string
  category: MathSymbolCategory
  label: string
  /** Pure LaTeX body (without surrounding $...$) */
  latex: string
  /** Whether to default to display block $$...$$ when inserted outside math */
  display?: boolean
  /** Optional quick `;code` + Space trigger */
  shorthand?: string
  /** Search keywords (Chinese, Pinyin, English, LaTeX) */
  keywords: string[]
}

export const MATH_SYMBOL_CATEGORIES: MathSymbolCategory[] = [
  '常用结构',
  '希腊字母',
  '逻辑与关系',
  '微积分与集合',
  '线代与向量',
]

export const MATH_SYMBOLS: MathSymbolItem[] = [
  // 常用结构
  {
    id: 'frac',
    category: '常用结构',
    label: '分数',
    latex: '\\frac{a}{b}',
    shorthand: ';frac',
    keywords: ['分数', 'fenshu', 'frac', 'divide', 'division', 'a/b'],
  },
  {
    id: 'sqrt',
    category: '常用结构',
    label: '平方根',
    latex: '\\sqrt{x}',
    shorthand: ';sqrt',
    keywords: ['根号', '平方根', 'genhao', 'sqrt', 'root'],
  },
  {
    id: 'nthroot',
    category: '常用结构',
    label: 'n 次方根',
    latex: '\\sqrt[n]{x}',
    keywords: ['n次根号', '方根', 'root', 'sqrt'],
  },
  {
    id: 'power',
    category: '常用结构',
    label: '上标 / 幂次',
    latex: 'x^{n}',
    keywords: ['上标', '幂', '次方', 'shangbiao', 'pow', 'sup'],
  },
  {
    id: 'subscript',
    category: '常用结构',
    label: '下标',
    latex: 'x_{i}',
    keywords: ['下标', 'xiabiao', 'sub'],
  },
  {
    id: 'int-def',
    category: '常用结构',
    label: '定积分',
    latex: '\\int_{a}^{b} f(x)\\,dx',
    keywords: ['定积分', '积分', 'dingjifen', 'jifen', 'int', 'integral'],
  },
  {
    id: 'sum-lim',
    category: '常用结构',
    label: '求和（带上下限）',
    latex: '\\sum_{i=1}^{n} a_i',
    keywords: ['求和', '累加', 'qiuhe', 'sum', 'sigma'],
  },
  {
    id: 'prod-lim',
    category: '常用结构',
    label: '连乘',
    latex: '\\prod_{i=1}^{n} a_i',
    keywords: ['连乘', '累乘', 'liancheng', 'prod', 'product'],
  },
  {
    id: 'lim',
    category: '常用结构',
    label: '极限',
    latex: '\\lim_{x \\to \\infty} f(x)',
    shorthand: ';lim',
    keywords: ['极限', 'jixian', 'lim', 'limit'],
  },
  {
    id: 'deriv',
    category: '常用结构',
    label: '导数 / 微分',
    latex: '\\frac{dy}{dx}',
    keywords: ['导数', '微分', 'daoshu', 'weifen', 'dy/dx', 'derivative'],
  },
  {
    id: 'pderiv',
    category: '常用结构',
    label: '偏导数',
    latex: '\\frac{\\partial f}{\\partial x}',
    keywords: ['偏导', '偏导数', 'piandao', 'partial'],
  },
  {
    id: 'cases',
    category: '常用结构',
    label: '分段函数',
    latex: 'f(x) = \\begin{cases} a, & x \\ge 0 \\\\ b, & x < 0 \\end{cases}',
    display: true,
    keywords: ['分段函数', '大括号', 'fenduan', 'cases', 'piecewise'],
  },
  {
    id: 'align',
    category: '常用结构',
    label: '多行对齐公式',
    latex: '\\begin{aligned}\ny &= ax + b \\\\\n  &= c\n\\end{aligned}',
    display: true,
    keywords: ['多行', '对齐', '推导', 'aligned', 'align', 'duohang'],
  },

  // 希腊字母
  {
    id: 'alpha',
    category: '希腊字母',
    label: 'Alpha (α)',
    latex: '\\alpha',
    shorthand: ';a',
    keywords: ['alpha', '阿尔法', 'aerfa', 'a', '希腊'],
  },
  {
    id: 'beta',
    category: '希腊字母',
    label: 'Beta (β)',
    latex: '\\beta',
    shorthand: ';b',
    keywords: ['beta', '贝塔', 'beita', 'b', '希腊'],
  },
  {
    id: 'gamma',
    category: '希腊字母',
    label: 'Gamma (γ)',
    latex: '\\gamma',
    shorthand: ';g',
    keywords: ['gamma', '伽马', 'gama', 'g', '希腊'],
  },
  {
    id: 'delta',
    category: '希腊字母',
    label: 'delta (δ)',
    latex: '\\delta',
    shorthand: ';d',
    keywords: ['delta', '德尔塔', 'deerta', 'd', '希腊'],
  },
  {
    id: 'Delta',
    category: '希腊字母',
    label: 'Delta (Δ)',
    latex: '\\Delta',
    shorthand: ';D',
    keywords: ['Delta', '大德尔塔', '增量', '变化量', 'deerta', 'D'],
  },
  {
    id: 'varepsilon',
    category: '希腊字母',
    label: 'epsilon (ε)',
    latex: '\\varepsilon',
    shorthand: ';e',
    keywords: ['epsilon', 'varepsilon', '艾普西隆', 'eps', 'e', '希腊'],
  },
  {
    id: 'theta',
    category: '希腊字母',
    label: 'theta (θ)',
    latex: '\\theta',
    shorthand: ';t',
    keywords: ['theta', '西塔', '角度', 'xita', 't', '希腊'],
  },
  {
    id: 'lambda',
    category: '希腊字母',
    label: 'lambda (λ)',
    latex: '\\lambda',
    shorthand: ';l',
    keywords: ['lambda', '兰姆达', '特征值', 'lanmuda', 'l', '希腊'],
  },
  {
    id: 'mu',
    category: '希腊字母',
    label: 'mu (μ)',
    latex: '\\mu',
    shorthand: ';u',
    keywords: ['mu', '缪', '均值', 'm', '希腊'],
  },
  {
    id: 'pi',
    category: '希腊字母',
    label: 'pi (π)',
    latex: '\\pi',
    shorthand: ';p',
    keywords: ['pi', '派', '圆周率', 'pai', 'p', '希腊'],
  },
  {
    id: 'sigma',
    category: '希腊字母',
    label: 'sigma (σ)',
    latex: '\\sigma',
    shorthand: ';s',
    keywords: ['sigma', '西格玛', '标准差', 'xigema', 's', '希腊'],
  },
  {
    id: 'Sigma',
    category: '希腊字母',
    label: 'Sigma (Σ)',
    latex: '\\Sigma',
    shorthand: ';S',
    keywords: ['Sigma', '大西格玛', 'xigema', 'S'],
  },
  {
    id: 'phi',
    category: '希腊字母',
    label: 'phi (φ)',
    latex: '\\varphi',
    shorthand: ';phi',
    keywords: ['phi', 'varphi', '斐', 'fai', '希腊'],
  },
  {
    id: 'omega',
    category: '希腊字母',
    label: 'omega (ω)',
    latex: '\\omega',
    shorthand: ';w',
    keywords: ['omega', '欧米伽', '角频率', 'oumiga', 'w', '希腊'],
  },
  {
    id: 'Omega',
    category: '希腊字母',
    label: 'Omega (Ω)',
    latex: '\\Omega',
    shorthand: ';W',
    keywords: ['Omega', '大欧米伽', '欧姆', 'W'],
  },

  // 逻辑与关系
  {
    id: 'le',
    category: '逻辑与关系',
    label: '小于等于 (≤)',
    latex: '\\le',
    shorthand: ';le',
    keywords: ['小于等于', 'xiaoyudengyu', 'le', 'leq', '<='],
  },
  {
    id: 'ge',
    category: '逻辑与关系',
    label: '大于等于 (≥)',
    latex: '\\ge',
    shorthand: ';ge',
    keywords: ['大于等于', 'dayudengyu', 'ge', 'geq', '>='],
  },
  {
    id: 'neq',
    category: '逻辑与关系',
    label: '不等于 (≠)',
    latex: '\\neq',
    shorthand: ';ne',
    keywords: ['不等于', 'budengyu', 'ne', 'neq', '!='],
  },
  {
    id: 'approx',
    category: '逻辑与关系',
    label: '约等于 (≈)',
    latex: '\\approx',
    shorthand: ';ap',
    keywords: ['约等于', '近似', 'yuedengyu', 'approx', '~='],
  },
  {
    id: 'equiv',
    category: '逻辑与关系',
    label: '恒等于 / 同余 (≡)',
    latex: '\\equiv',
    shorthand: ';eq',
    keywords: ['恒等于', '同余', '等价', 'hengdengyu', 'equiv'],
  },
  {
    id: 'pm',
    category: '逻辑与关系',
    label: '正负号 (±)',
    latex: '\\pm',
    shorthand: ';pm',
    keywords: ['正负', '加减', 'zhengfu', 'pm', '+-'],
  },
  {
    id: 'to',
    category: '逻辑与关系',
    label: '趋近 / 映射箭头 (→)',
    latex: '\\to',
    shorthand: ';->',
    keywords: ['箭头', '趋近', '映射', 'jiantou', 'to', 'rightarrow', '->'],
  },
  {
    id: 'Rightarrow',
    category: '逻辑与关系',
    label: '推出 (⇒)',
    latex: '\\Rightarrow',
    shorthand: ';=>',
    keywords: ['推出', '蕴含', 'tuichu', 'implies', 'Rightarrow', '=>'],
  },
  {
    id: 'Leftrightarrow',
    category: '逻辑与关系',
    label: '当且仅当 / 等价 (⇔)',
    latex: '\\Leftrightarrow',
    shorthand: ';<=>',
    keywords: ['当且仅当', '充要', '等价', 'iff', 'Leftrightarrow', '<=>'],
  },
  {
    id: 'forall',
    category: '逻辑与关系',
    label: '任意 (∀)',
    latex: '\\forall',
    shorthand: ';all',
    keywords: ['任意', '全称', 'renyi', 'forall', 'all'],
  },
  {
    id: 'exists',
    category: '逻辑与关系',
    label: '存在 (∃)',
    latex: '\\exists',
    shorthand: ';ex',
    keywords: ['存在', 'cunzai', 'exists', 'ex'],
  },
  {
    id: 'therefore',
    category: '逻辑与关系',
    label: '所以 (∴)',
    latex: '\\therefore',
    shorthand: ';tf',
    keywords: ['所以', 'suoyi', 'therefore'],
  },
  {
    id: 'because',
    category: '逻辑与关系',
    label: '因为 (∵)',
    latex: '\\because',
    shorthand: ';bc',
    keywords: ['因为', 'yinwei', 'because'],
  },

  // 微积分与集合
  {
    id: 'infty',
    category: '微积分与集合',
    label: '无穷大 (∞)',
    latex: '\\infty',
    shorthand: ';inf',
    keywords: ['无穷', '无穷大', 'wuqiong', 'inf', 'infty', 'oo'],
  },
  {
    id: 'int',
    category: '微积分与集合',
    label: '积分号 (∫)',
    latex: '\\int',
    shorthand: ';int',
    keywords: ['积分', 'jifen', 'int', 'integral'],
  },
  {
    id: 'sum',
    category: '微积分与集合',
    label: '求和号 (∑)',
    latex: '\\sum',
    shorthand: ';sum',
    keywords: ['求和', 'qiuhe', 'sum'],
  },
  {
    id: 'partial',
    category: '微积分与集合',
    label: '偏导符号 (∂)',
    latex: '\\partial',
    shorthand: ';part',
    keywords: ['偏导', 'piandao', 'partial'],
  },
  {
    id: 'nabla',
    category: '微积分与集合',
    label: '梯度 / Nabla (∇)',
    latex: '\\nabla',
    shorthand: ';grad',
    keywords: ['梯度', '散度', '旋度', 'tidu', 'nabla', 'grad'],
  },
  {
    id: 'in',
    category: '微积分与集合',
    label: '属于 (∈)',
    latex: '\\in',
    shorthand: ';in',
    keywords: ['属于', 'shuyu', 'in', 'element'],
  },
  {
    id: 'notin',
    category: '微积分与集合',
    label: '不属于 (∉)',
    latex: '\\notin',
    shorthand: ';notin',
    keywords: ['不属于', 'bushuyu', 'notin'],
  },
  {
    id: 'subseteq',
    category: '微积分与集合',
    label: '子集 / 包含于 (⊆)',
    latex: '\\subseteq',
    shorthand: ';sub',
    keywords: ['子集', '包含于', 'ziji', 'subset', 'subseteq'],
  },
  {
    id: 'cup',
    category: '微积分与集合',
    label: '并集 (∪)',
    latex: '\\cup',
    shorthand: ';cup',
    keywords: ['并集', 'bingji', 'cup', 'union'],
  },
  {
    id: 'cap',
    category: '微积分与集合',
    label: '交集 (∩)',
    latex: '\\cap',
    shorthand: ';cap',
    keywords: ['交集', 'jiaoji', 'cap', 'intersect'],
  },
  {
    id: 'emptyset',
    category: '微积分与集合',
    label: '空集 (∅)',
    latex: '\\emptyset',
    shorthand: ';empty',
    keywords: ['空集', 'kongji', 'empty', 'emptyset', 'varnothing'],
  },
  {
    id: 'mathbbR',
    category: '微积分与集合',
    label: '实数集 (ℝ)',
    latex: '\\mathbb{R}',
    shorthand: ';R',
    keywords: ['实数集', 'shishuji', 'R', 'real', 'mathbb'],
  },
  {
    id: 'mathbbN',
    category: '微积分与集合',
    label: '自然数集 (ℕ)',
    latex: '\\mathbb{N}',
    shorthand: ';N',
    keywords: ['自然数集', 'ziranshu', 'N', 'natural'],
  },
  {
    id: 'mathbbZ',
    category: '微积分与集合',
    label: '整数集 (ℤ)',
    latex: '\\mathbb{Z}',
    shorthand: ';Z',
    keywords: ['整数集', 'zhengshu', 'Z', 'integer'],
  },

  // 线代与向量
  {
    id: 'pmatrix2',
    category: '线代与向量',
    label: '2×2 括号矩阵',
    latex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}',
    display: true,
    keywords: ['矩阵', '2x2', 'juzhen', 'matrix', 'pmatrix'],
  },
  {
    id: 'bmatrix3',
    category: '线代与向量',
    label: '3×3 方括号矩阵',
    latex: '\\begin{bmatrix} 1 & 0 & 0 \\\\ 0 & 1 & 0 \\\\ 0 & 0 & 1 \\end{bmatrix}',
    display: true,
    keywords: ['矩阵', '3x3', '单位阵', 'juzhen', 'bmatrix', 'matrix'],
  },
  {
    id: 'det',
    category: '线代与向量',
    label: '行列式',
    latex: '\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}',
    keywords: ['行列式', 'hanglieshi', 'det', 'vmatrix'],
  },
  {
    id: 'vec',
    category: '线代与向量',
    label: '向量箭头',
    latex: '\\vec{v}',
    shorthand: ';vec',
    keywords: ['向量', 'xiangliang', 'vec', 'vector'],
  },
  {
    id: 'norm',
    category: '线代与向量',
    label: '范数 / 模长',
    latex: '\\|x\\|_2',
    keywords: ['范数', '模长', 'fanshu', 'norm'],
  },
  {
    id: 'cdot',
    category: '线代与向量',
    label: '点乘 (·)',
    latex: '\\cdot',
    shorthand: ';.',
    keywords: ['点乘', '内积', 'diancheng', 'cdot', 'dot'],
  },
  {
    id: 'times',
    category: '线代与向量',
    label: '叉乘 (×)',
    latex: '\\times',
    shorthand: ';x',
    keywords: ['叉乘', '外积', '乘号', 'chacheng', 'times', 'cross'],
  },
  {
    id: 'perp',
    category: '线代与向量',
    label: '垂直 / 正交 (⊥)',
    latex: '\\perp',
    shorthand: ';perp',
    keywords: ['垂直', '正交', 'chuizhi', 'zhengjiao', 'perp'],
  },
]

export const SHORTHAND_MAP: Record<string, string> = (() => {
  const map: Record<string, string> = {
    ';<=': '\\le',
    ';>=': '\\ge',
    ';!=': '\\neq',
    ';~=': '\\approx',
    ';+-': '\\pm',
    ';oo': '\\infty',
  }
  for (const item of MATH_SYMBOLS) {
    if (item.shorthand) {
      map[item.shorthand] = item.latex
    }
  }
  return map
})()

const RECENT_KEY = 'quickstart:math-recent:v1'

export function loadRecentSymbolIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    const parsed = raw ? (JSON.parse(raw) as string[]) : []
    return Array.isArray(parsed) ? parsed.slice(0, 8) : []
  } catch {
    return []
  }
}

export function recordRecentSymbolId(id: string): void {
  try {
    const prev = loadRecentSymbolIds().filter((x) => x !== id)
    const next = [id, ...prev].slice(0, 8)
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage quota
  }
}

export function searchMathSymbols(query: string): MathSymbolItem[] {
  const q = query.trim().toLowerCase()
  if (!q) return MATH_SYMBOLS
  return MATH_SYMBOLS.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.latex.toLowerCase().includes(q) ||
      (item.shorthand && item.shorthand.toLowerCase().includes(q)) ||
      item.keywords.some((k) => k.toLowerCase().includes(q)),
  )
}

/**
 * Detect whether a cursor index in markdown text is currently inside an inline `$...$`
 * or display `$$...$$` math span, returning the exact span range and inner LaTeX if so.
 */
export function findEnclosingMathSpan(
  text: string,
  cursor: number,
): { start: number; end: number; latex: string; display: boolean } | null {
  const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(text)) !== null) {
    const start = match.index
    const end = start + match[0].length
    if (cursor >= start && cursor <= end) {
      const isDisplay = match[0].startsWith('$$')
      return {
        start,
        end,
        latex: (isDisplay ? match[1] : match[2]).trim(),
        display: isDisplay,
      }
    }
  }
  return null
}

/** Check if cursor is right inside an unclosed `$...$` or `$$...$$` expression */
export function isCursorInsideMath(text: string, cursor: number): boolean {
  if (findEnclosingMathSpan(text, cursor)) return true
  const before = text.slice(0, cursor)
  // Strip escaped \$
  const cleaned = before.replace(/\\\$/g, '')
  // Count unescaped $$ first, then single $
  const doubleCount = (cleaned.match(/\$\$/g) || []).length
  if (doubleCount % 2 === 1) return true
  const withoutDouble = cleaned.replace(/\$\$/g, '')
  const singleCount = (withoutDouble.match(/\$/g) || []).length
  return singleCount % 2 === 1
}
