/**
 * Academic & Math-Aware Pronunciation Engine for QuickStart.
 *
 * Converts English/Chinese text, LaTeX expressions, and Unicode mathematical
 * notation into authentic spoken academic phrasing (both English & Chinese),
 * with neural TTS playback (via local ScholarFlow backend /api/tts) and
 * automatic 100% offline Web Speech API fallback.
 */

import { loadAgentBaseUrl } from '../api/agentClient'

export type SpeechLang = 'en' | 'zh'
export type EnglishAccent = 'en-us' | 'en-gb'
export type SpeechAccent = EnglishAccent | 'zh'

const ACCENT_STORAGE_KEY = 'qs_speech_en_accent'

export function loadPreferredEnglishAccent(): EnglishAccent {
  try {
    const saved = localStorage.getItem(ACCENT_STORAGE_KEY)
    return saved === 'en-gb' ? 'en-gb' : 'en-us'
  } catch {
    return 'en-us'
  }
}

export function savePreferredEnglishAccent(accent: EnglishAccent): void {
  try {
    localStorage.setItem(ACCENT_STORAGE_KEY, accent)
  } catch {
    // Ignore storage errors
  }
}

export interface SymbolPronunciationNote {
  symbol: string
  en: string
  zh: string
  ipa?: string
  note?: string
}

export interface PreparedSpeech {
  /** Human-readable spoken wording displayed to the student */
  displayText: string
  /** TTS-optimized string (handles tricky Greek letters like xi/chi cleanly) */
  speakText: string
  /** Whether mathematical / Greek symbols or tricky academic terms were detected */
  hasMath: boolean
  /** Compact symbol-by-symbol & term pronunciation cues for self-study */
  symbolNotes: SymbolPronunciationNote[]
  /** Resolved reading language ('en' or 'zh') */
  lang: SpeechLang
  /** Resolved voice accent ('en-us' | 'en-gb' | 'zh') */
  accent: SpeechAccent
}

interface AcademicTermSpec {
  pattern: RegExp
  term: string
  ipaUs: string
  ipaUk: string
  note: string
}

/** Frequently mispronounced math/STEM terms in self-study (especially German/French roots) */
const ACADEMIC_TERM_CATALOG: AcademicTermSpec[] = [
  {
    pattern: /\beigenvalues?\b/i,
    term: 'eigenvalue',
    ipaUs: '/ˈaɪɡənˌvæljuː/',
    ipaUk: '/ˈaɪɡənˌvæljuː/',
    note: '德语词根 eigen 读 /ˈaɪɡən/',
  },
  {
    pattern: /\beigenvectors?\b/i,
    term: 'eigenvector',
    ipaUs: '/ˈaɪɡənˌvektər/',
    ipaUk: '/ˈaɪɡənˌvektə/',
    note: '德语词根 eigen 读 /ˈaɪɡən/',
  },
  {
    pattern: /\beigenspaces?\b/i,
    term: 'eigenspace',
    ipaUs: '/ˈaɪɡənˌspeɪs/',
    ipaUk: '/ˈaɪɡənˌspeɪs/',
    note: '德语词根 eigen 读 /ˈaɪɡən/',
  },
  {
    pattern: /\bCauchy\b/i,
    term: 'Cauchy',
    ipaUs: '/koʊˈʃiː/',
    ipaUk: '/kəʊˈʃiː/',
    note: '法语人名，读作“柯西”',
  },
  {
    pattern: /\bEuler\b/i,
    term: 'Euler',
    ipaUs: '/ˈɔɪlər/',
    ipaUk: '/ˈɔɪlə/',
    note: '德语人名，读作 OY-ler',
  },
  {
    pattern: /\bFourier\b/i,
    term: 'Fourier',
    ipaUs: '/ˈfʊrieɪ/',
    ipaUk: '/ˈfʊərɪeɪ/',
    note: '法语人名，结尾 r 不发音',
  },
  {
    pattern: /\bPoisson\b/i,
    term: 'Poisson',
    ipaUs: '/pwɑːˈsɒn/',
    ipaUk: '/pwɑːˈsɒn/',
    note: '法语人名，读作 pwah-SON',
  },
  {
    pattern: /\bLagrange\b/i,
    term: 'Lagrange',
    ipaUs: '/ləˈɡrɑːndʒ/',
    ipaUk: '/ləˈɡrɑːndʒ/',
    note: '重音在第二音节',
  },
  {
    pattern: /\bLaplace\b/i,
    term: 'Laplace',
    ipaUs: '/ləˈplɑːs/',
    ipaUk: '/ləˈplɑːs/',
    note: '重音在第二音节',
  },
  {
    pattern: /\bGaussian\b/i,
    term: 'Gaussian',
    ipaUs: '/ˈɡaʊsiən/',
    ipaUk: '/ˈɡaʊsiən/',
    note: '首音节读 /ɡaʊ/',
  },
  {
    pattern: /\bJacobian\b/i,
    term: 'Jacobian',
    ipaUs: '/dʒəˈkoʊbiən/',
    ipaUk: '/dʒəˈkəʊbiən/',
    note: '重音在第二音节',
  },
  {
    pattern: /\bHessian\b/i,
    term: 'Hessian',
    ipaUs: '/ˈheʃən/',
    ipaUk: '/ˈheʃən/',
    note: '读作 HESH-ən',
  },
  {
    pattern: /\bHermitian\b/i,
    term: 'Hermitian',
    ipaUs: '/hɜːrˈmɪʃən/',
    ipaUk: '/hɜːˈmɪʃən/',
    note: '读作 her-MISH-ən',
  },
  {
    pattern: /\borthogonal\b/i,
    term: 'orthogonal',
    ipaUs: '/ɔːrˈθɑːɡənl/',
    ipaUk: '/ɔːˈθɒɡənl/',
    note: '重音在第二音节',
  },
  {
    pattern: /\basymptotic\b/i,
    term: 'asymptotic',
    ipaUs: '/ˌæsɪmpˈtɑːtɪk/',
    ipaUk: '/ˌæsɪmpˈtɒtɪk/',
    note: '重音在第三音节',
  },
]

interface SymbolSpec {
  symbol: string
  latex?: string[]
  en: string
  enSpeak?: string
  zh: string
  ipa?: string
}

const SYMBOL_CATALOG: SymbolSpec[] = [
  // Lowercase Greek letters (with phonetic cues for frequently mispronounced symbols)
  { symbol: 'α', latex: ['\\alpha'], en: 'alpha', zh: '阿尔法', ipa: '/ˈælfə/' },
  { symbol: 'β', latex: ['\\beta'], en: 'beta', zh: '贝塔', ipa: '/ˈbeɪtə/' },
  { symbol: 'γ', latex: ['\\gamma'], en: 'gamma', zh: '伽马', ipa: '/ˈɡæmə/' },
  { symbol: 'δ', latex: ['\\delta'], en: 'delta', zh: '德尔塔', ipa: '/ˈdeltə/' },
  { symbol: 'ε', latex: ['\\epsilon', '\\varepsilon'], en: 'epsilon', zh: '艾普西隆', ipa: '/ˈepsɪlɒn/' },
  { symbol: 'ϵ', en: 'epsilon', zh: '艾普西隆', ipa: '/ˈepsɪlɒn/' },
  { symbol: 'ζ', latex: ['\\zeta'], en: 'zeta', zh: '泽塔', ipa: '/ˈzeɪtə/' },
  { symbol: 'η', latex: ['\\eta'], en: 'eta', enSpeak: 'ayta', zh: '艾塔', ipa: '/ˈeɪtə/' },
  { symbol: 'θ', latex: ['\\theta', '\\vartheta'], en: 'theta', zh: '西塔', ipa: '/ˈθeɪtə/' },
  { symbol: 'ι', latex: ['\\iota'], en: 'iota', zh: '约塔', ipa: '/aɪˈoʊtə/' },
  { symbol: 'κ', latex: ['\\kappa'], en: 'kappa', zh: '卡帕', ipa: '/ˈkæpə/' },
  { symbol: 'λ', latex: ['\\lambda'], en: 'lambda', zh: '拉姆达', ipa: '/ˈlæmdə/' },
  { symbol: 'μ', latex: ['\\mu'], en: 'mu', enSpeak: 'myoo', zh: '缪', ipa: '/mjuː/' },
  { symbol: 'ν', latex: ['\\nu'], en: 'nu', enSpeak: 'new', zh: '纽', ipa: '/njuː/' },
  { symbol: 'ξ', latex: ['\\xi'], en: 'xi', enSpeak: 'zai', zh: '克西', ipa: '/ksaɪ/ 或 /zaɪ/' },
  { symbol: 'π', latex: ['\\pi'], en: 'pi', enSpeak: 'pie', zh: '派', ipa: '/paɪ/' },
  { symbol: 'ρ', latex: ['\\rho', '\\varrho'], en: 'rho', enSpeak: 'row', zh: '柔', ipa: '/roʊ/' },
  { symbol: 'σ', latex: ['\\sigma', '\\varsigma'], en: 'sigma', zh: '西格玛', ipa: '/ˈsɪɡmə/' },
  { symbol: 'τ', latex: ['\\tau'], en: 'tau', enSpeak: 'tow', zh: '陶', ipa: '/taʊ/' },
  { symbol: 'υ', latex: ['\\upsilon'], en: 'upsilon', zh: '宇普西隆', ipa: '/ˈʌpsɪlɒn/' },
  { symbol: 'φ', latex: ['\\phi', '\\varphi'], en: 'phi', enSpeak: 'figh', zh: '斐', ipa: '/faɪ/' },
  { symbol: 'ϕ', en: 'phi', enSpeak: 'figh', zh: '斐', ipa: '/faɪ/' },
  { symbol: 'χ', latex: ['\\chi'], en: 'chi', enSpeak: 'kai', zh: '卡方 / 凯', ipa: '/kaɪ/' },
  { symbol: 'ψ', latex: ['\\psi'], en: 'psi', enSpeak: 'sigh', zh: '普西', ipa: '/saɪ/ 或 /psaɪ/' },
  { symbol: 'ω', latex: ['\\omega'], en: 'omega', zh: '欧米伽', ipa: '/oʊˈmeɪɡə/' },

  // Uppercase Greek letters
  { symbol: 'Γ', latex: ['\\Gamma'], en: 'capital gamma', zh: '大写伽马', ipa: '/ˈɡæmə/' },
  { symbol: 'Δ', latex: ['\\Delta'], en: 'delta', zh: '德尔塔 / 变化量', ipa: '/ˈdeltə/' },
  { symbol: 'Θ', latex: ['\\Theta'], en: 'capital theta', zh: '大写西塔', ipa: '/ˈθeɪtə/' },
  { symbol: 'Λ', latex: ['\\Lambda'], en: 'capital lambda', zh: '大写拉姆达', ipa: '/ˈlæmdə/' },
  { symbol: 'Ξ', latex: ['\\Xi'], en: 'capital xi', enSpeak: 'capital zai', zh: '大写克西', ipa: '/ksaɪ/' },
  { symbol: 'Π', latex: ['\\Pi'], en: 'capital pi', enSpeak: 'capital pie', zh: '连乘 / 大写派' },
  { symbol: 'Σ', latex: ['\\Sigma'], en: 'capital sigma', zh: '求和 / 大写西格玛' },
  { symbol: 'Φ', latex: ['\\Phi'], en: 'capital phi', enSpeak: 'capital figh', zh: '大写斐', ipa: '/faɪ/' },
  { symbol: 'Ψ', latex: ['\\Psi'], en: 'capital psi', enSpeak: 'capital sigh', zh: '大写普西', ipa: '/saɪ/' },
  { symbol: 'Ω', latex: ['\\Omega'], en: 'capital omega', zh: '大写欧米伽', ipa: '/oʊˈmeɪɡə/' },

  // Logic & Set Theory
  { symbol: '∀', latex: ['\\forall'], en: 'for all', zh: '对任意' },
  { symbol: '∃', latex: ['\\exists'], en: 'there exists', zh: '存在' },
  { symbol: '∄', latex: ['\\nexists'], en: 'there does not exist', zh: '不存在' },
  { symbol: '∈', latex: ['\\in'], en: 'in', zh: '属于' },
  { symbol: '∉', latex: ['\\notin'], en: 'not in', zh: '不属于' },
  { symbol: '⊂', latex: ['\\subset'], en: 'is a proper subset of', zh: '真包含于' },
  { symbol: '⊆', latex: ['\\subseteq'], en: 'is a subset of', zh: '包含于' },
  { symbol: '⊃', latex: ['\\supset'], en: 'contains', zh: '真包含' },
  { symbol: '⊇', latex: ['\\supseteq'], en: 'is a superset of', zh: '包含' },
  { symbol: '∪', latex: ['\\cup'], en: 'union', zh: '并' },
  { symbol: '∩', latex: ['\\cap'], en: 'intersection', zh: '交' },
  { symbol: '∅', latex: ['\\emptyset', '\\varnothing'], en: 'the empty set', zh: '空集' },
  { symbol: '¬', latex: ['\\neg', '\\lnot'], en: 'not', zh: '非' },
  { symbol: '∧', latex: ['\\wedge', '\\land'], en: 'and', zh: '且' },
  { symbol: '∨', latex: ['\\vee', '\\lor'], en: 'or', zh: '或' },
  { symbol: '⇒', latex: ['\\implies', '\\Rightarrow'], en: 'implies', zh: '推出' },
  { symbol: '⇔', latex: ['\\iff', '\\Leftrightarrow'], en: 'if and only if', zh: '当且仅当' },
  { symbol: '→', latex: ['\\to', '\\rightarrow'], en: 'goes to', zh: '趋于 / 映射到' },
  { symbol: '↦', latex: ['\\mapsto'], en: 'maps to', zh: '映射到' },
  { symbol: '↔', latex: ['\\leftrightarrow'], en: 'if and only if', zh: '等价于' },
  { symbol: '∴', latex: ['\\therefore'], en: 'therefore', zh: '所以' },
  { symbol: '∵', latex: ['\\because'], en: 'because', zh: '因为' },

  // Number Sets
  { symbol: 'ℝ', latex: ['\\mathbb{R}'], en: 'R, the real numbers', enSpeak: 'R', zh: '实数集 R' },
  { symbol: 'ℕ', latex: ['\\mathbb{N}'], en: 'N, the natural numbers', enSpeak: 'N', zh: '自然数集 N' },
  { symbol: 'ℤ', latex: ['\\mathbb{Z}'], en: 'Z, the integers', enSpeak: 'Z', zh: '整数集 Z' },
  { symbol: 'ℚ', latex: ['\\mathbb{Q}'], en: 'Q, the rational numbers', enSpeak: 'Q', zh: '有理数集 Q' },
  { symbol: 'ℂ', latex: ['\\mathbb{C}'], en: 'C, the complex numbers', enSpeak: 'C', zh: '复数集 C' },

  // Calculus & Linear Algebra Symbols
  { symbol: '∂', latex: ['\\partial'], en: 'partial', zh: '偏导' },
  { symbol: '∇', latex: ['\\nabla'], en: 'del', enSpeak: 'del', zh: '梯度 / 纳布拉', ipa: 'del / ˈnæblə' },
  { symbol: '∫', latex: ['\\int'], en: 'the integral of', zh: '积分' },
  { symbol: '∬', latex: ['\\iint'], en: 'the double integral of', zh: '二重积分' },
  { symbol: '∭', latex: ['\\iiint'], en: 'the triple integral of', zh: '三重积分' },
  { symbol: '∮', latex: ['\\oint'], en: 'the contour integral of', zh: '环路积分' },
  { symbol: '∑', latex: ['\\sum'], en: 'the sum of', zh: '求和' },
  { symbol: '∏', latex: ['\\prod'], en: 'the product of', zh: '连乘' },
  { symbol: '∞', latex: ['\\infty'], en: 'infinity', zh: '无穷大' },
  { symbol: '√', latex: ['\\sqrt'], en: 'square root of', zh: '根号' },
  { symbol: '⊥', latex: ['\\perp'], en: 'is orthogonal to', zh: '正交于 / 垂直于' },
  { symbol: '∥', latex: ['\\parallel'], en: 'is parallel to', zh: '平行于' },
  { symbol: '∠', latex: ['\\angle'], en: 'angle', zh: '角' },
  { symbol: '⊕', latex: ['\\oplus'], en: 'direct sum', zh: '直和' },
  { symbol: '⊗', latex: ['\\otimes'], en: 'tensor product', zh: '张量积' },
  { symbol: '∘', latex: ['\\circ'], en: 'composed with', zh: '复合' },

  // Comparisons & Arithmetic
  { symbol: '≤', latex: ['\\leq', '\\le'], en: 'less than or equal to', zh: '小于等于' },
  { symbol: '≥', latex: ['\\geq', '\\ge'], en: 'greater than or equal to', zh: '大于等于' },
  { symbol: '≠', latex: ['\\neq', '\\ne'], en: 'is not equal to', zh: '不等于' },
  { symbol: '≈', latex: ['\\approx'], en: 'is approximately equal to', zh: '约等于' },
  { symbol: '≡', latex: ['\\equiv'], en: 'is equivalent to', zh: '恒等于 / 同余于' },
  { symbol: '∝', latex: ['\\propto'], en: 'is proportional to', zh: '正比于' },
  { symbol: '∼', latex: ['\\sim'], en: 'is distributed as', zh: '服从 / 相似于' },
  { symbol: '±', latex: ['\\pm'], en: 'plus or minus', zh: '正负' },
  { symbol: '∓', latex: ['\\mp'], en: 'minus or plus', zh: '负正' },
  { symbol: '×', latex: ['\\times'], en: 'times', zh: '乘以' },
  { symbol: '÷', latex: ['\\div'], en: 'divided by', zh: '除以' },
  { symbol: '·', latex: ['\\cdot'], en: 'dot', zh: '点乘' },
  { symbol: '⋅', en: 'dot', zh: '点乘' },
]

const SUPERSCRIPT_DIGITS: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁻': '-',
  '⁺': '+',
  'ⁿ': 'n',
  'ⁱ': 'i',
  'ᵀ': 'T',
  '⁎': '*',
}

const SUBSCRIPT_DIGITS: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
  '₊': '+',
  '₋': '-',
  'ₐ': 'a',
  'ₑ': 'e',
  'ₕ': 'h',
  'ᵢ': 'i',
  'ⱼ': 'j',
  'ₖ': 'k',
  'ₗ': 'l',
  'ₘ': 'm',
  'ₙ': 'n',
  'ₒ': 'o',
  'ₚ': 'p',
  'ᵣ': 'r',
  'ₛ': 's',
  'ₜ': 't',
  'ᵤ': 'u',
  'ᵥ': 'v',
  'ₓ': 'x',
}

export function detectPreferredSpeechLang(text: string): SpeechLang {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length
  const latin = (text.match(/[A-Za-z]/g) || []).length
  if (cjk > 0 && cjk >= latin * 0.4) return 'zh'
  return 'en'
}

export function containsMathNotation(text: string): boolean {
  if (!text) return false
  if (/\\[a-zA-Z]+/.test(text)) return true
  if (/[α-ωΑ-Ω∀∃∄∈∉⊂⊆⊃⊇∪∩∅¬∧∨⇒⇔→↦↔∴∵ℝℕℤℚℂ∂∇∫∬∭∮∑∏∞√⊥∥∠⊕⊗≤≥≠≈≡∝∼±×÷·²³⁻¹₀-₉]/.test(text)) {
    return true
  }
  if (/[A-Za-z]\^\{?[-+0-9a-zA-Z*]+\}?|[A-Za-z]_\{?[0-9a-zA-Z]+\}?/.test(text)) return true
  if (/\b(?:det|rank|ker|dim|lim|sin|cos|tan|ln|log|exp|Var|Cov)\s*\(/.test(text)) return true
  if (/[‖|][^|]+[‖|]/.test(text)) return true
  return false
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function convertStructuredMath(input: string, lang: SpeechLang): string {
  let out = input

  // Strip surrounding $ / $$ / \( \) / \[ \] delimiters cleanly
  out = out.replace(/\$\$/g, ' ').replace(/(?<!\\)\$/g, ' ')
  out = out.replace(/\\\[|\\\]|\\\(|\\\)/g, ' ')

  // Normalize Unicode superscripts & subscripts to ^ and _ notation
  out = out.replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿⁱᵀ⁎]+)/g, (m) => {
    const mapped = [...m].map((ch) => SUPERSCRIPT_DIGITS[ch] ?? ch).join('')
    return `^{${mapped}}`
  })
  out = out.replace(/([₀₁₂₃₄₅₆₇₈₉₊₋ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ]+)/g, (m) => {
    const mapped = [...m].map((ch) => SUBSCRIPT_DIGITS[ch] ?? ch).join('')
    return `_{${mapped}}`
  })

  // Partial derivative fractions: \frac{\partial f}{\partial x} or ∂f/∂x
  out = out.replace(
    /\\frac\{\\partial\s*([^}]*)\}\{\\partial\s*([^}]+)\}/g,
    (_, num: string, den: string) =>
      lang === 'en'
        ? ` partial ${num.trim() || ''} with respect to ${den.trim()} `
        : ` ${num.trim() || ''} 对 ${den.trim()} 的偏导 `,
  )
  out = out.replace(
    /∂\s*([A-Za-z]+)?\s*\/\s*∂\s*([A-Za-z]+)/g,
    (_, num: string, den: string) =>
      lang === 'en'
        ? ` partial ${num || ''} with respect to ${den} `
        : ` ${num || ''} 对 ${den} 的偏导 `,
  )

  // Ordinary derivative fractions: \frac{dy}{dx} or dy/dx
  out = out.replace(
    /\\frac\{d\s*([A-Za-z]?)\}\{d\s*([A-Za-z])\}/g,
    (_, num: string, den: string) =>
      lang === 'en'
        ? ` d ${num || ''} by d ${den} `
        : ` ${num || ''} 对 ${den} 的导数 `,
  )

  // General fractions \frac{a}{b}
  out = out.replace(/\\d?frac\{([^}]+)\}\{([^}]+)\}/g, (_, num: string, den: string) =>
    lang === 'en' ? ` ${num} over ${den} ` : ` ${den} 分之 ${num} `,
  )

  // Square roots \sqrt{x}
  out = out.replace(/\\sqrt\{([^}]+)\}/g, (_, body: string) =>
    lang === 'en' ? ` the square root of ${body} ` : ` 根号下 ${body} `,
  )

  // Accents: \vec{v}, \hat{y}, \bar{x}, \tilde{x}
  out = out.replace(/\\vec\{([^}]+)\}/g, (_, v: string) =>
    lang === 'en' ? ` vector ${v} ` : ` 向量 ${v} `,
  )
  out = out.replace(/\\hat\{([^}]+)\}/g, (_, v: string) =>
    lang === 'en' ? ` ${v} hat ` : ` ${v} 尖帽 `,
  )
  out = out.replace(/\\(?:bar|overline)\{([^}]+)\}/g, (_, v: string) =>
    lang === 'en' ? ` ${v} bar ` : ` ${v} 杠 `,
  )
  out = out.replace(/\\tilde\{([^}]+)\}/g, (_, v: string) =>
    lang === 'en' ? ` ${v} tilde ` : ` ${v} 波浪 `,
  )

  // Definite integrals / sums / limits with bounds
  out = out.replace(
    /(?:\\int|∫)_\{?([^}\s^]+)\}?\^\{?([^}\s]+)\}?/g,
    (_, lo: string, hi: string) =>
      lang === 'en'
        ? ` the integral from ${lo} to ${hi} of `
        : ` 从 ${lo} 到 ${hi} 的积分 `,
  )
  out = out.replace(
    /(?:\\sum|∑)_\{?([^}\s^]+)\}?\^\{?([^}\s]+)\}?/g,
    (_, lo: string, hi: string) =>
      lang === 'en'
        ? ` the sum from ${lo} to ${hi} of `
        : ` 从 ${lo} 到 ${hi} 求和 `,
  )
  out = out.replace(
    /\\lim_\{([^}]+)\}/g,
    (_, cond: string) =>
      lang === 'en' ? ` the limit as ${cond} of ` : ` 当 ${cond} 时的极限 `,
  )

  // Norms ‖x‖_2 or \|x\|_2
  out = out.replace(/(?:‖|\\\|)([^‖|]+)(?:‖|\\\|)(?:_\{?([^}\s]+)\}?)?/g, (_, inner: string, p: string) => {
    if (lang === 'en') {
      return p ? ` the L ${p} norm of ${inner} ` : ` the norm of ${inner} `
    }
    return p ? ` ${inner} 的 ${p} 范数 ` : ` ${inner} 的范数 `
  })

  // Inner product \langle u, v \rangle
  out = out.replace(/\\langle\s*([^,]+),\s*([^\\]+)\\rangle/g, (_, u: string, v: string) =>
    lang === 'en' ? ` the inner product of ${u.trim()} and ${v.trim()} ` : ` ${u.trim()} 与 ${v.trim()} 的内积 `,
  )

  // Conditional probability P(A | B)
  out = out.replace(/P\(\s*([^|()]+)\|\s*([^()]+)\)/g, (_, a: string, b: string) =>
    lang === 'en'
      ? ` the probability of ${a.trim()} given ${b.trim()} `
      : ` 在 ${b.trim()} 条件下 ${a.trim()} 的概率 `,
  )

  // Common math functions & operators
  const fnMap: Array<[RegExp, string, string]> = [
    [/\\operatorname\{rank\}|\brank\s*\(/g, ' rank of (', ' 秩 ('],
    [/\\operatorname\{tr\}|\btr\s*\(/g, ' trace of (', ' 迹 ('],
    [/\\operatorname\{Var\}|\bVar\s*\(/g, ' variance of (', ' 方差 ('],
    [/\\operatorname\{Cov\}|\bCov\s*\(/g, ' covariance of (', ' 协方差 ('],
    [/\\det\b|\bdet\s*\(/g, ' determinant of ', ' 行列式 '],
    [/\\ker\b|\bker\s*\(/g, ' kernel of ', ' 核空间 '],
    [/\\dim\b|\bdim\s*\(/g, ' dimension of ', ' 维数 '],
    [/\\lim\b/g, ' limit ', ' 极限 '],
    [/\\sin\b|\bsin(?=\s*\()/g, ' sine ', ' 正弦 '],
    [/\\cos\b|\bcos(?=\s*\()/g, ' cosine ', ' 余弦 '],
    [/\\tan\b|\btan(?=\s*\()/g, ' tangent ', ' 正切 '],
    [/\\ln\b|\bln(?=\s*\()/g, ' natural log ', ' 自然对数 '],
    [/\\log\b/g, ' log ', ' 对数 '],
    [/\\exp\b/g, ' exponential ', ' 指数 '],
    [/\\arg\\max|\\argmax/g, ' arg max ', ' 最大值点 '],
    [/\\arg\\min|\\argmin/g, ' arg min ', ' 最小值点 '],
    [/\biff\b/g, ' if and only if ', ' 当且仅当 '],
  ]
  for (const [re, enRep, zhRep] of fnMap) {
    out = out.replace(re, lang === 'en' ? enRep : zhRep)
  }

  // Matrix & algebraic superscripts: A^T, A^{-1}, A^*, x^2, x^3, x^n
  out = out.replace(/\^\{?(?:T|\\top)\}?/g, lang === 'en' ? ' transpose ' : ' 的转置 ')
  out = out.replace(/\^\{?-1\}?/g, lang === 'en' ? ' inverse ' : ' 的逆 ')
  out = out.replace(/\^\{?\*\}?/g, lang === 'en' ? ' conjugate transpose ' : ' 的共轭转置 ')
  out = out.replace(/\^\{?2\}?/g, lang === 'en' ? ' squared ' : ' 的平方 ')
  out = out.replace(/\^\{?3\}?/g, lang === 'en' ? ' cubed ' : ' 的立方 ')
  out = out.replace(/\^\{([^}]+)\}/g, (_, exp: string) =>
    lang === 'en' ? ` to the power of ${exp} ` : ` 的 ${exp} 次方 `,
  )
  out = out.replace(/\^([A-Za-z0-9]+)/g, (_, exp: string) =>
    lang === 'en' ? ` to the ${exp} ` : ` 的 ${exp} 次方 `,
  )

  // Subscripts: x_1, x_{ij}, H_0
  out = out.replace(/_\{([^}]+)\}/g, (_, sub: string) =>
    lang === 'en' ? ` sub ${sub} ` : ` 下标 ${sub} `,
  )
  out = out.replace(/_([A-Za-z0-9]+)/g, (_, sub: string) =>
    lang === 'en' ? ` sub ${sub} ` : ` 下标 ${sub} `,
  )

  // Primes: f''(x), f'(x)
  out = out.replace(/([A-Za-z])''/g, (_, f: string) =>
    lang === 'en' ? ` ${f} double prime ` : ` ${f} 的二阶导 `,
  )
  out = out.replace(/([A-Za-z])'/g, (_, f: string) =>
    lang === 'en' ? ` ${f} prime ` : ` ${f} 的一阶导 `,
  )

  // Strip leftover harmless LaTeX wrappers like \text{...}, \mathrm{...}, \mathbf{...}
  out = out.replace(/\\(?:text|mathrm|mathbf|boldsymbol|mathcal|left|right)\{?([^}]*)\}?/g, ' $1 ')

  return out
}

/**
 * Prepare any selected text or math formula for academic spoken pronunciation.
 */
export function prepareTextForSpeech(
  rawText: string,
  preferredAccent?: SpeechAccent,
): PreparedSpeech {
  const trimmed = rawText.trim()
  const detectedLang = detectPreferredSpeechLang(trimmed)
  const accent: SpeechAccent =
    preferredAccent ?? (detectedLang === 'zh' ? 'zh' : loadPreferredEnglishAccent())
  const lang: SpeechLang = accent === 'zh' ? 'zh' : 'en'
  const hasMath = containsMathNotation(trimmed)

  // Collect concise symbol & academic term pronunciation cues for student self-study
  const seen = new Set<string>()
  const symbolNotes: SymbolPronunciationNote[] = []
  for (const spec of SYMBOL_CATALOG) {
    const matchedUnicode = trimmed.includes(spec.symbol)
    const matchedLatex =
      spec.latex?.some((cmd) => new RegExp(`${escapeRegExp(cmd)}(?![A-Za-z])`).test(trimmed)) ??
      false
    if ((matchedUnicode || matchedLatex) && !seen.has(spec.symbol)) {
      seen.add(spec.symbol)
      symbolNotes.push({
        symbol: spec.symbol,
        en: spec.en,
        zh: spec.zh,
        ipa: spec.ipa,
      })
    }
  }

  if (lang === 'en') {
    for (const termSpec of ACADEMIC_TERM_CATALOG) {
      if (termSpec.pattern.test(trimmed) && !seen.has(termSpec.term)) {
        seen.add(termSpec.term)
        symbolNotes.push({
          symbol: termSpec.term,
          en: accent === 'en-gb' ? termSpec.ipaUk : termSpec.ipaUs,
          zh: termSpec.note,
          note: termSpec.note,
        })
      }
    }
  }

  let displayText = convertStructuredMath(trimmed, lang)
  let speakText = displayText

  // Replace LaTeX commands & Unicode symbols with display + TTS-safe spoken words
  for (const spec of SYMBOL_CATALOG) {
    const dispWord = lang === 'en' ? ` ${spec.en} ` : ` ${spec.zh} `
    const spkWord = lang === 'en' ? ` ${spec.enSpeak ?? spec.en} ` : ` ${spec.zh} `

    if (spec.latex) {
      for (const cmd of spec.latex) {
        const re = new RegExp(`${escapeRegExp(cmd)}(?![A-Za-z])`, 'g')
        displayText = displayText.replace(re, dispWord)
        speakText = speakText.replace(re, spkWord)
      }
    }
    if (displayText.includes(spec.symbol)) {
      displayText = displayText.split(spec.symbol).join(dispWord)
    }
    if (speakText.includes(spec.symbol)) {
      speakText = speakText.split(spec.symbol).join(spkWord)
    }
  }

  // Spoken forms for common standalone ASCII math operators when math is detected
  if (hasMath) {
    const asciiOps: Array<[RegExp, string, string]> = [
      [/<=/g, ' less than or equal to ', ' 小于等于 '],
      [/>=/g, ' greater than or equal to ', ' 大于等于 '],
      [/!=/g, ' is not equal to ', ' 不等于 '],
      [/=>/g, ' implies ', ' 推出 '],
      [/->/g, ' goes to ', ' 趋于 '],
      [/=/g, ' equals ', ' 等于 '],
      [/</g, ' less than ', ' 小于 '],
      [/>/g, ' greater than ', ' 大于 '],
      [/\+/g, ' plus ', ' 加 '],
      [/\bd([xytz])\b/g, ' d $1 ', ' d $1 '],
      // Separate matrix/operator-vector products like Tv, Av, Ax so TTS says "T v" instead of "TV"
      [/\b([A-HJ-Z])([uvwxyz])\b/g, ' $1 $2 ', ' $1 $2 '],
    ]
    for (const [re, enOp, zhOp] of asciiOps) {
      displayText = displayText.replace(re, lang === 'en' ? enOp : zhOp)
      speakText = speakText.replace(re, lang === 'en' ? enOp : zhOp)
    }
  }

  const cleanup = (s: string) =>
    s
      .replace(/[{}]/g, ' ')
      .replace(/\\/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/\s+([,.;:?!，。；：？！])/g, '$1')
      .trim()

  return {
    displayText: cleanup(displayText),
    speakText: cleanup(speakText),
    hasMath: hasMath || symbolNotes.length > 0,
    symbolNotes: symbolNotes.slice(0, 8),
    lang,
    accent,
  }
}

// --- Hybrid Audio Player (Neural Edge-TTS via Backend + Offline Web Speech API Fallback) ---

let activeAudio: HTMLAudioElement | null = null
let activeObjectUrl: string | null = null
let activeAbort: AbortController | null = null

export function stopActiveSpeech(): void {
  activeAbort?.abort()
  activeAbort = null

  if (activeAudio) {
    activeAudio.pause()
    activeAudio.currentTime = 0
    activeAudio = null
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl)
    activeObjectUrl = null
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      // Ignore synthesis cancel errors
    }
  }
}

function speakViaWebSpeech(
  text: string,
  accent: SpeechAccent,
  rate: number,
  onStart: () => void,
  onEnd: () => void,
  onError: (msg: string) => void,
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onError('当前浏览器不支持语音合成')
    return
  }

  const utter = new SpeechSynthesisUtterance(text)
  const bcp47 = accent === 'zh' ? 'zh-CN' : accent === 'en-gb' ? 'en-GB' : 'en-US'
  utter.lang = bcp47
  utter.rate = rate

  const voices = window.speechSynthesis.getVoices()
  const lowerTarget = bcp47.toLowerCase()
  const prefix = accent === 'zh' ? 'zh' : 'en'
  const preferred =
    voices.find((v) => v.lang.toLowerCase() === lowerTarget && /natural|neural|sonia|andrew|aria|xiaoxiao/i.test(v.name)) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(lowerTarget)) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix))
  if (preferred) utter.voice = preferred

  utter.onstart = onStart
  utter.onend = onEnd
  utter.onerror = (ev) => {
    if (ev.error === 'canceled' || ev.error === 'interrupted') {
      onEnd()
    } else {
      onError(`语音播放失败 (${ev.error})`)
    }
  }
  window.speechSynthesis.speak(utter)
}

export interface PlaySpeechOptions {
  rawText: string
  accent?: SpeechAccent
  rate?: number
  onPrepared?: (prep: PreparedSpeech) => void
  onStateChange: (state: 'loading' | 'playing' | 'idle', provider?: 'neural' | 'offline') => void
  onError?: (msg: string) => void
}

/**
 * Play academic text / math notation aloud.
 * Tries high-quality Microsoft Neural TTS (/api/tts on local backend) first,
 * and seamlessly falls back to 100% offline Web Speech API if backend is offline.
 */
export async function playAcademicSpeech(opts: PlaySpeechOptions): Promise<void> {
  stopActiveSpeech()

  const prep = prepareTextForSpeech(opts.rawText, opts.accent)
  opts.onPrepared?.(prep)
  if (!prep.speakText) {
    opts.onStateChange('idle')
    return
  }

  const rate = opts.rate ?? 1.0
  opts.onStateChange('loading')

  const ctrl = new AbortController()
  activeAbort = ctrl
  const baseUrl = loadAgentBaseUrl()

  try {
    const timer = window.setTimeout(() => ctrl.abort(), 6500)
    const res = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: prep.speakText,
        lang: prep.accent,
        rate,
      }),
      signal: ctrl.signal,
    })
    window.clearTimeout(timer)

    if (!res.ok) throw new Error(`TTS HTTP ${res.status}`)
    const blob = await res.blob()
    if (ctrl.signal.aborted) return

    const url = URL.createObjectURL(blob)
    activeObjectUrl = url
    const audio = new Audio(url)
    activeAudio = audio

    audio.onplay = () => opts.onStateChange('playing', 'neural')
    audio.onended = () => {
      stopActiveSpeech()
      opts.onStateChange('idle')
    }
    audio.onerror = () => {
      stopActiveSpeech()
      speakViaWebSpeech(
        prep.speakText,
        prep.accent,
        rate,
        () => opts.onStateChange('playing', 'offline'),
        () => opts.onStateChange('idle'),
        (m) => {
          opts.onStateChange('idle')
          opts.onError?.(m)
        },
      )
    }

    await audio.play()
  } catch (err) {
    // If explicitly cancelled by user (new click / popover closed), stay idle
    if (activeAbort !== ctrl) return
    activeAbort = null

    // Graceful 100% offline fallback via Chromium/Windows Web Speech API
    void err
    speakViaWebSpeech(
      prep.speakText,
      prep.accent,
      rate,
      () => opts.onStateChange('playing', 'offline'),
      () => opts.onStateChange('idle'),
      (m) => {
        opts.onStateChange('idle')
        opts.onError?.(m)
      },
    )
  }
}
