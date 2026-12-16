import type { CourseDiscipline, GlossaryEntry } from '../types'

export interface DisciplineMeta {
  id: CourseDiscipline
  label: string
  promptHint: string
}

export const COURSE_DISCIPLINES: DisciplineMeta[] = [
  {
    id: 'general',
    label: '通用学术',
    promptHint: 'general academic English/Chinese translation',
  },
  {
    id: 'math',
    label: '数学 / 统计',
    promptHint:
      'pure & applied mathematics, calculus, linear algebra, probability, and statistics. Use standard Chinese mathematical terminology (e.g., field=域, ring=环, group=群, kernel=核, compact=紧致, normal=正态/正规/法向 by context, manifold=流形, injective=单射, surjective=满射, bijective=双射).',
  },
  {
    id: 'physics',
    label: '物理 / 力学',
    promptHint:
      'physics, mechanics, electromagnetism, thermodynamics, and quantum mechanics. Use standard Chinese physics terminology (e.g., field=场, momentum=动量, potential=势/电势, flux=通量, Hamiltonian=哈密顿量, wave function=波函数).',
  },
  {
    id: 'cs',
    label: '计算机 / AI',
    promptHint:
      'computer science, algorithms, operating systems, networks, and machine learning. Use standard Chinese CS terminology (e.g., kernel=内核, thread=线程, process=进程, cache=缓存, heuristic=启发式, gradient descent=梯度下降).',
  },
  {
    id: 'economics',
    label: '经济 / 金融',
    promptHint:
      'economics, finance, and econometrics. Use standard Chinese economic terminology (e.g., utility=效用, marginal=边际, equilibrium=均衡, arbitrage=套利, elasticity=弹性, portfolio=投资组合).',
  },
  {
    id: 'biomed',
    label: '生物 / 医学',
    promptHint:
      'biology, biochemistry, and medicine. Use standard Chinese biomedical terminology (e.g., transcription=转录, translation=翻译/转译, receptor=受体, pathway=通路, expression=表达).',
  },
  {
    id: 'humanities',
    label: '人文 / 社科 / 法学',
    promptHint:
      'humanities, social sciences, philosophy, history, and law. Keep scholarly tone and accurate domain terminology.',
  },
]

export function getDisciplineMeta(discipline?: CourseDiscipline): DisciplineMeta {
  return COURSE_DISCIPLINES.find((d) => d.id === discipline) ?? COURSE_DISCIPLINES[0]
}

/** Curated built-in discipline glossaries (ONLY active when a course selects that discipline) */
export const BUILTIN_DISCIPLINE_GLOSSARY: Record<CourseDiscipline, Array<[string, string]>> = {
  general: [],
  math: [
    ['field', '域'],
    ['ring', '环'],
    ['group', '群'],
    ['subgroup', '子群'],
    ['normal subgroup', '正规子群'],
    ['abelian', '阿贝尔 / 交换'],
    ['kernel', '核'],
    ['image', '像'],
    ['domain', '定义域'],
    ['codomain', '陪域 / 到达域'],
    ['range', '值域'],
    ['compact', '紧致'],
    ['compactness', '紧致性'],
    ['connected', '连通'],
    ['open set', '开集'],
    ['closed set', '闭集'],
    ['closure', '闭包'],
    ['interior', '内部'],
    ['boundary', '边界'],
    ['neighborhood', '邻域'],
    ['neighbourhood', '邻域'],
    ['metric space', '度量空间'],
    ['topological space', '拓扑空间'],
    ['vector space', '向量空间'],
    ['inner product', '内积'],
    ['norm', '范数'],
    ['eigenvalue', '特征值'],
    ['eigenvector', '特征向量'],
    ['determinant', '行列式'],
    ['transpose', '转置'],
    ['orthogonal', '正交'],
    ['orthonormal', '标准正交'],
    ['linearly independent', '线性无关'],
    ['linearly dependent', '线性相关'],
    ['span', '张成 / 生成空间'],
    ['basis', '基'],
    ['rank', '秩'],
    ['null space', '零空间'],
    ['injective', '单射'],
    ['surjective', '满射'],
    ['bijective', '双射'],
    ['isomorphism', '同构'],
    ['homomorphism', '同态'],
    ['homeomorphism', '同胚'],
    ['manifold', '流形'],
    ['converge', '收敛'],
    ['convergence', '收敛'],
    ['diverge', '发散'],
    ['divergence', '发散 / 散度'],
    ['Cauchy sequence', '柯西列'],
    ['subsequence', '子列'],
    ['supremum', '上确界'],
    ['infimum', '下确界'],
    ['upper bound', '上界'],
    ['lower bound', '下界'],
    ['monotonic', '单调'],
    ['continuous', '连续'],
    ['uniformly continuous', '一致连续'],
    ['differentiable', '可微 / 可导'],
    ['derivative', '导数'],
    ['partial derivative', '偏导数'],
    ['integral', '积分'],
    ['antiderivative', '原函数'],
    ['Riemann sum', '黎曼和'],
    ['mean value theorem', '中值定理'],
    ['intermediate value theorem', '介值定理'],
    ['Taylor series', '泰勒级数'],
    ['power series', '幂级数'],
    ['gradient', '梯度'],
    ['curl', '旋度'],
    ['Laplacian', '拉普拉斯算子'],
    ['differential equation', '微分方程'],
    ['normal distribution', '正态分布'],
    ['random variable', '随机变量'],
    ['expectation', '期望'],
    ['variance', '方差'],
    ['covariance', '协方差'],
    ['lemma', '引理'],
    ['corollary', '推论'],
    ['proposition', '命题'],
    ['theorem', '定理'],
    ['proof', '证明'],
    ['contradiction', '反证 / 矛盾'],
    ['induction', '数学归纳法'],
    ['iff', '当且仅当'],
    ['if and only if', '当且仅当'],
    ['such that', '使得'],
    ['without loss of generality', '不失一般性'],
  ],
  physics: [
    ['field', '场'],
    ['electric field', '电场'],
    ['magnetic field', '磁场'],
    ['potential', '势 / 电势'],
    ['momentum', '动量'],
    ['angular momentum', '角动量'],
    ['torque', '力矩'],
    ['inertia', '惯性 / 转动惯量'],
    ['flux', '通量'],
    ['entropy', '熵'],
    ['enthalpy', '焓'],
    ['Hamiltonian', '哈密顿量'],
    ['Lagrangian', '拉格朗日量'],
    ['wave function', '波函数'],
    ['eigenstate', '本征态'],
    ['superposition', '叠加态'],
    ['resonance', '共振 / 共鸣'],
    ['diffraction', '衍射'],
    ['interference', '干涉'],
    ['polarization', '偏振 / 极化'],
    ['capacitor', '电容器'],
    ['inductor', '电感器'],
    ['impedance', '阻抗'],
    ['normal force', '法向力 / 支持力'],
    ['equilibrium', '平衡'],
  ],
  cs: [
    ['kernel', '内核'],
    ['thread', '线程'],
    ['process', '进程'],
    ['deadlock', '死锁'],
    ['concurrency', '并发'],
    ['parallelism', '并行'],
    ['cache', '缓存'],
    ['latency', '延迟'],
    ['throughput', '吞吐量'],
    ['hash table', '哈希表'],
    ['binary tree', '二叉树'],
    ['recursion', '递归'],
    ['dynamic programming', '动态规划'],
    ['greedy algorithm', '贪心算法'],
    ['heuristic', '启发式'],
    ['complexity', '复杂度'],
    ['asymptotic', '渐近'],
    ['overhead', '开销'],
    ['overfitting', '过拟合'],
    ['underfitting', '欠拟合'],
    ['regularization', '正则化'],
    ['gradient descent', '梯度下降'],
    ['backpropagation', '反向传播'],
    ['embedding', '嵌入 / 词向量'],
    ['attention', '注意力机制'],
  ],
  economics: [
    ['utility', '效用'],
    ['marginal', '边际'],
    ['equilibrium', '均衡'],
    ['elasticity', '弹性'],
    ['opportunity cost', '机会成本'],
    ['arbitrage', '套利'],
    ['portfolio', '投资组合'],
    ['hedging', '对冲'],
    ['volatility', '波动率'],
    ['liquidity', '流动性'],
    ['inflation', '通货膨胀'],
    ['monetary policy', '货币政策'],
    ['fiscal policy', '财政政策'],
    ['externality', '外部性'],
    ['moral hazard', '道德风险'],
    ['adverse selection', '逆向选择'],
    ['regression', '回归'],
    ['endogeneity', '内生性'],
  ],
  biomed: [
    ['transcription', '转录'],
    ['translation', '翻译 / 转译'],
    ['replication', '复制'],
    ['mutation', '突变'],
    ['expression', '表达'],
    ['receptor', '受体'],
    ['ligand', '配体'],
    ['pathway', '通路'],
    ['enzyme', '酶'],
    ['substrate', '底物'],
    ['metabolism', '代谢'],
    ['homeostasis', '稳态'],
    ['apoptosis', '细胞凋亡'],
    ['mitosis', '有丝分裂'],
    ['meiosis', '减数分裂'],
    ['antibody', '抗体'],
    ['antigen', '抗原'],
  ],
  humanities: [
    ['discourse', '话语'],
    ['hegemony', '霸权 / 文化领导权'],
    ['epistemology', '认识论'],
    ['ontology', '本体论'],
    ['paradigm', '范式'],
    ['agency', '能动性'],
    ['jurisdiction', '管辖权'],
    ['precedent', '先例 / 判例'],
    ['statute', '成文法 / 法令'],
    ['tort', '侵权行为'],
  ],
}

export interface MatchedGlossaryTerm {
  term: string
  translation: string
  isCustom: boolean
}

/**
 * Clean PDF copy/selection artifacts before translating:
 * - Rejoin hyphenated line breaks (`conver-\ngence` -> `convergence`)
 * - Collapse stray mid-sentence newlines while keeping paragraph breaks
 */
export function preprocessPdfSelectionForTranslation(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    // Rejoin hyphenated word wraps across PDF line breaks
    .replace(/([A-Za-z])-\s*\n\s*([a-z])/g, '$1$2')
    // Preserve intentional paragraph breaks (double newlines), collapse single line wraps
    .replace(/(?<!\n)\n(?!\n)/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

/**
 * Protect inline/display LaTeX expressions (`$$...$$`, `$...$`) with stable tokens
 * so general machine translators (Google / MyMemory) never mangle formulas.
 */
export function protectMathForMT(text: string): {
  masked: string
  restore: (translated: string) => string
} {
  const slots: string[] = []
  const masked = text.replace(/\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/g, (match) => {
    const idx = slots.push(match) - 1
    return `[[QSM${idx}]]`
  })

  const restore = (translated: string) =>
    translated.replace(/\[\[\s*QSM\s*(\d+)\s*\]\]/gi, (_, idxStr: string) => {
      return slots[Number(idxStr)] ?? ''
    })

  return { masked, restore }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Match domain & course-custom glossary terms present in `sourceText`.
 * Custom course terms take priority over built-in discipline terms.
 */
export function matchGlossaryTerms(
  sourceText: string,
  discipline: CourseDiscipline = 'general',
  customGlossary: GlossaryEntry[] = [],
): MatchedGlossaryTerm[] {
  const seen = new Set<string>()
  const combined: MatchedGlossaryTerm[] = []

  // Custom terms first (higher priority)
  for (const g of customGlossary) {
    const t = g.term.trim()
    const tr = g.translation.trim()
    if (!t || !tr) continue
    const key = t.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    combined.push({ term: t, translation: tr, isCustom: true })
  }

  // Built-in discipline terms second (only for selected discipline)
  for (const [term, translation] of BUILTIN_DISCIPLINE_GLOSSARY[discipline] ?? []) {
    const key = term.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    combined.push({ term, translation, isCustom: false })
  }

  // Sort longest phrase first so "normal subgroup" matches before "normal"
  combined.sort((a, b) => b.term.length - a.term.length)

  const hits: MatchedGlossaryTerm[] = []
  for (const entry of combined) {
    const isAscii = /^[A-Za-z0-9\s-]+$/.test(entry.term)
    const pattern = isAscii
      ? new RegExp(`\\b${escapeRegExp(entry.term)}\\b`, 'i')
      : new RegExp(escapeRegExp(entry.term), 'i')
    if (pattern.test(sourceText)) {
      hits.push(entry)
      if (hits.length >= 10) break
    }
  }
  return hits
}
