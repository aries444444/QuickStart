/**
 * Comprehensive Math Symbol & LaTeX Normalization Engine for QuickStart.
 *
 * Bridges PDF-extracted Unicode math (Mathematical Alphanumeric Symbols, superscripts,
 * subscripts, Greek, logic/set/calculus operators), QuickStart embedded LaTeX, and
 * KaTeX rendering so both the AI Agent and the chat renderer understand every symbol cleanly.
 */

const PDF_LIGATURES: Array<[RegExp, string]> = [
  [/\uFB00/g, 'ff'],
  [/\uFB01/g, 'fi'],
  [/\uFB02/g, 'fl'],
  [/\uFB03/g, 'ffi'],
  [/\uFB04/g, 'ffl'],
  [/\uFB05/g, 'st'],
  [/\uFB06/g, 'st'],
]

const SUPERSCRIPT_CHAR_MAP: Record<string, string> = {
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
  '⁺': '+',
  '⁻': '-',
  '⁼': '=',
  '⁽': '(',
  '⁾': ')',
  'ⁿ': 'n',
  'ⁱ': 'i',
  'ᵀ': 'T',
  '⁎': '*',
}

const SUBSCRIPT_CHAR_MAP: Record<string, string> = {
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
  '₌': '=',
  '₍': '(',
  '₎': ')',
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

/** Unicode symbols that should become clean KaTeX commands when placed inside LaTeX math */
const UNICODE_TO_KATEX_MAP: Record<string, string> = {
  // Lowercase Greek
  'α': '\\alpha ',
  'β': '\\beta ',
  'γ': '\\gamma ',
  'δ': '\\delta ',
  'ε': '\\epsilon ',
  'ϵ': '\\varepsilon ',
  'ζ': '\\zeta ',
  'η': '\\eta ',
  'θ': '\\theta ',
  'ϑ': '\\vartheta ',
  'ι': '\\iota ',
  'κ': '\\kappa ',
  'λ': '\\lambda ',
  'μ': '\\mu ',
  'ν': '\\nu ',
  'ξ': '\\xi ',
  'π': '\\pi ',
  'ϖ': '\\varpi ',
  'ρ': '\\rho ',
  'ϱ': '\\varrho ',
  'σ': '\\sigma ',
  'ς': '\\varsigma ',
  'τ': '\\tau ',
  'υ': '\\upsilon ',
  'φ': '\\phi ',
  'ϕ': '\\varphi ',
  'χ': '\\chi ',
  'ψ': '\\psi ',
  'ω': '\\omega ',
  // Uppercase Greek
  'Γ': '\\Gamma ',
  'Δ': '\\Delta ',
  'Θ': '\\Theta ',
  'Λ': '\\Lambda ',
  'Ξ': '\\Xi ',
  'Π': '\\Pi ',
  'Σ': '\\Sigma ',
  'Υ': '\\Upsilon ',
  'Φ': '\\Phi ',
  'Ψ': '\\Psi ',
  'Ω': '\\Omega ',
  // Blackboard bold sets
  'ℝ': '\\mathbb{R}',
  'ℕ': '\\mathbb{N}',
  'ℤ': '\\mathbb{Z}',
  'ℚ': '\\mathbb{Q}',
  'ℂ': '\\mathbb{C}',
  'ℙ': '\\mathbb{P}',
  '𝔼': '\\mathbb{E}',
  '𝔽': '\\mathbb{F}',
  // Logic & sets
  '∀': '\\forall ',
  '∃': '\\exists ',
  '∄': '\\nexists ',
  '∈': '\\in ',
  '∉': '\\notin ',
  '∋': '\\ni ',
  '⊂': '\\subset ',
  '⊆': '\\subseteq ',
  '⊄': '\\not\\subset ',
  '⊃': '\\supset ',
  '⊇': '\\supseteq ',
  '∪': '\\cup ',
  '∩': '\\cap ',
  '∅': '\\emptyset ',
  '¬': '\\neg ',
  '∧': '\\land ',
  '∨': '\\lor ',
  '⇒': '\\Rightarrow ',
  '⇐': '\\Leftarrow ',
  '⇔': '\\Leftrightarrow ',
  '→': '\\to ',
  '←': '\\leftarrow ',
  '↔': '\\leftrightarrow ',
  '↦': '\\mapsto ',
  '⟶': '\\longrightarrow ',
  '⟹': '\\implies ',
  '⟺': '\\iff ',
  '∴': '\\therefore ',
  '∵': '\\because ',
  // Calculus & algebra operators
  '∂': '\\partial ',
  '∇': '\\nabla ',
  '∑': '\\sum ',
  '∏': '\\prod ',
  '∫': '\\int ',
  '∬': '\\iint ',
  '∭': '\\iiint ',
  '∮': '\\oint ',
  '∞': '\\infty ',
  '±': '\\pm ',
  '∓': '\\mp ',
  '×': '\\times ',
  '÷': '\\div ',
  '·': '\\cdot ',
  '∘': '\\circ ',
  '•': '\\bullet ',
  '⊗': '\\otimes ',
  '⊕': '\\oplus ',
  '⊙': '\\odot ',
  '⊥': '\\perp ',
  '∥': '\\parallel ',
  '‖': '\\|',
  '⟨': '\\langle ',
  '⟩': '\\rangle ',
  '⌈': '\\lceil ',
  '⌉': '\\rceil ',
  '⌊': '\\lfloor ',
  '⌋': '\\rfloor ',
  '≈': '\\approx ',
  '≠': '\\neq ',
  '≤': '\\le ',
  '≥': '\\ge ',
  '≪': '\\ll ',
  '≫': '\\gg ',
  '≡': '\\equiv ',
  '≢': '\\not\\equiv ',
  '∼': '\\sim ',
  '≃': '\\simeq ',
  '≅': '\\cong ',
  '∝': '\\propto ',
  '≔': '\\coloneqq ',
  '−': '-',
  '–': '-',
  '′': "'",
  '″': "''",
  '°': '^\\circ ',
  '⋯': '\\cdots ',
  '…': '\\dots ',
  '⋮': '\\vdots ',
  '⋱': '\\ddots ',
  'ℏ': '\\hbar ',
  'ℓ': '\\ell ',
  'ℜ': '\\Re ',
  'ℑ': '\\Im ',
  'ℵ': '\\aleph ',
  '†': '\\dagger ',
  '‡': '\\ddagger ',
  '★': '\\star ',
  '∗': '*',
}

const SUPERSCRIPT_RUN_RE = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱᵀ⁎]+/g
const SUBSCRIPT_RUN_RE = /[₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ]+/g

/**
 * Normalize Unicode Mathematical Alphanumeric Symbols (U+1D400–U+1D7FF, e.g. PDF italic `𝑥`,
 * bold `𝑨`, Greek `𝜆`) and PDF ligatures (`ﬁ`, `ﬂ`) into standard readable characters while
 * preserving standard blackboard-bold sets (`ℝ`, `ℕ`, `ℤ`, `ℚ`, `ℂ`).
 */
export function normalizePdfMathUnicode(text: string): string {
  if (!text) return ''
  let out = text
  for (const [re, rep] of PDF_LIGATURES) {
    out = out.replace(re, rep)
  }

  // Strip any unpaired UTF-16 surrogates (e.g. from `.slice()` on PDF math-plane symbols)
  out = out.replace(
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
    '',
  )

  // Convert Mathematical Alphanumeric Symbols (U+1D400–U+1D7FF) via NFKC per code point
  let hasMathPlane = false
  for (let i = 0; i < out.length; i++) {
    const code = out.charCodeAt(i)
    if (code === 0xd835) {
      hasMathPlane = true
      break
    }
  }
  if (!hasMathPlane) return out

  const chars = Array.from(out)
  for (let i = 0; i < chars.length; i++) {
    const cp = chars[i].codePointAt(0) ?? 0
    if (cp >= 0x1d400 && cp <= 0x1d7ff) {
      // Double-struck uppercase letters (U+1D538–U+1D550) map to clean ASCII or preserve ℝ/ℂ etc.
      const nfkc = chars[i].normalize('NFKC')
      if (nfkc) chars[i] = nfkc
    }
  }
  return chars.join('')
}

/**
 * Clean a LaTeX expression before passing it to KaTeX:
 * - Normalizes PDF math-plane italic/bold letters (`𝑥`, `𝜆`)
 * - Converts Unicode superscripts/subscripts (`x²`, `v₁`, `A⁻¹`, `Aᵀ`) into `^{...}` / `_{...}`
 * - Converts Unicode Greek & math operators (`α`, `∈`, `ℝ`, `≤`, `→`) into KaTeX commands
 * - Converts stray full-width punctuation inside math (`，`, `；`, `（`, `）`) outside `\text{...}`
 */
export function normalizeLatexForKatex(rawLatex: string): string {
  let expr = normalizePdfMathUnicode(rawLatex).trim()
  if (!expr) return ''

  // Strip accidental double-wrapping (e.g. `$$x^2$$` passed into renderKatexString)
  if (expr.startsWith('$$') && expr.endsWith('$$') && expr.length > 4) {
    expr = expr.slice(2, -2).trim()
  } else if (expr.startsWith('\\[') && expr.endsWith('\\]') && expr.length > 4) {
    expr = expr.slice(2, -2).trim()
  } else if (expr.startsWith('\\(') && expr.endsWith('\\)') && expr.length > 4) {
    expr = expr.slice(2, -2).trim()
  }

  // Convert Unicode superscript & subscript runs into LaTeX scripts
  expr = expr.replace(SUPERSCRIPT_RUN_RE, (run) => {
    const mapped = Array.from(run)
      .map((c) => SUPERSCRIPT_CHAR_MAP[c] ?? c)
      .join('')
    return `^{${mapped}}`
  })
  expr = expr.replace(SUBSCRIPT_RUN_RE, (run) => {
    const mapped = Array.from(run)
      .map((c) => SUBSCRIPT_CHAR_MAP[c] ?? c)
      .join('')
    return `_{${mapped}}`
  })

  // Handle Unicode √ followed by single token (e.g. `√2` or `√x` or `√(x+1)`)
  expr = expr.replace(/√\(([^()]+)\)/g, '\\sqrt{$1}')
  expr = expr.replace(/√([A-Za-z0-9]+)/g, '\\sqrt{$1}')
  expr = expr.replace(/√/g, '\\sqrt{}')

  // Replace Unicode math symbols while preserving `\text{...}` / `\mathrm{...}` / `\operatorname{...}` prose
  const textSlots: string[] = []
  expr = expr.replace(
    /\\(?:text|textrm|textbf|textit|mbox)\{([^{}]*)\}/g,
    (match) => {
      const idx = textSlots.push(match) - 1
      return `__QSTEXT_${idx}__`
    },
  )

  let rebuilt = ''
  for (const ch of Array.from(expr)) {
    const mapped = UNICODE_TO_KATEX_MAP[ch]
    if (mapped) {
      rebuilt += mapped
    } else if (ch === '，') {
      rebuilt += ', '
    } else if (ch === '；') {
      rebuilt += '; '
    } else if (ch === '：') {
      rebuilt += ':'
    } else if (ch === '（') {
      rebuilt += '('
    } else if (ch === '）') {
      rebuilt += ')'
    } else {
      rebuilt += ch
    }
  }

  // Restore protected `\text{...}` blocks
  rebuilt = rebuilt.replace(/__QSTEXT_(\d+)__/g, (_, i) => textSlots[Number(i)] ?? '')

  // Wrap bare CJK runs inside math into `\text{...}` so KaTeX renders Chinese cleanly without strict warnings
  rebuilt = rebuilt.replace(/(?<!\\text\{)([\u4e00-\u9fff][\u4e00-\u9fff\u3000-\u303f\uff00-\uffef\s]*[\u4e00-\u9fff]|[\u4e00-\u9fff])/g, (match, _g, offset, full) => {
    // Check if already inside `\text{...}` or similar braces
    const before = full.slice(Math.max(0, offset - 32), offset)
    if (/\\(?:text|textrm|textbf|textit|mbox|mathrm|operatorname)\{[^}]*$/.test(before)) {
      return match
    }
    return `\\text{${match}}`
  })

  return rebuilt.trim()
}

/**
 * Clean workspace content (PDF text, notes, annotations, embedded HTML math nodes) before
 * sending it to the LLM or indexing it into RAG so the model understands every symbol cleanly.
 */
export function normalizeTextForAgentUnderstanding(text: string): string {
  if (!text) return ''
  let out = normalizePdfMathUnicode(text)

  // Convert any TipTap/HTML embedded math tags (`data-latex="..."`) back to clean LaTeX delimiters
  out = out.replace(
    /<div\b[^>]*data-latex="([^"]*)"[^>]*>[\s\S]*?<\/div>/gi,
    (_, raw: string) => `\n$$${decodeBasicHtmlEntities(raw)}$$\n`,
  )
  out = out.replace(
    /<span\b[^>]*data-latex="([^"]*)"[^>]*>[\s\S]*?<\/span>/gi,
    (_, raw: string) => `$${decodeBasicHtmlEntities(raw)}$`,
  )

  return out
}

function decodeBasicHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

/**
 * Canonical semantic math tokens bridging LaTeX commands (`\lambda`, `\nabla`, `\mathbb{R}`)
 * and Unicode symbols (`λ`, `∇`, `ℝ`) so RAG search matches regardless of notation style.
 */
const LATEX_OR_UNICODE_TO_CANONICAL: Array<[RegExp, string[]]> = [
  [/\\alpha\b|α/g, ['math_alpha']],
  [/\\beta\b|β/g, ['math_beta']],
  [/\\gamma\b|\\Gamma\b|γ|Γ/g, ['math_gamma']],
  [/\\delta\b|\\Delta\b|δ|Δ/g, ['math_delta']],
  [/\\(?:var)?epsilon\b|ε|ϵ/g, ['math_epsilon']],
  [/\\(?:var)?theta\b|\\Theta\b|θ|ϑ|Θ/g, ['math_theta']],
  [/\\lambda\b|\\Lambda\b|λ|Λ/g, ['math_lambda', 'eigenvalue']],
  [/\\mu\b|μ/g, ['math_mu']],
  [/\\sigma\b|\\Sigma\b|σ|Σ/g, ['math_sigma']],
  [/\\(?:var)?phi\b|\\Phi\b|φ|ϕ|Φ/g, ['math_phi']],
  [/\\psi\b|\\Psi\b|ψ|Ψ/g, ['math_psi']],
  [/\\omega\b|\\Omega\b|ω|Ω/g, ['math_omega']],
  [/\\pi\b|\\Pi\b|π|Π/g, ['math_pi']],
  [/\\(?:var)?rho\b|ρ/g, ['math_rho']],
  [/\\tau\b|τ/g, ['math_tau']],
  [/\\xi\b|\\Xi\b|ξ|Ξ/g, ['math_xi']],
  [/\\chi\b|χ/g, ['math_chi']],
  [/\\eta\b|η/g, ['math_eta']],
  [/\\nabla\b|∇/g, ['math_nabla', 'gradient']],
  [/\\partial\b|∂/g, ['math_partial', 'derivative']],
  [/\\(?:i{1,3}|o)?int\b|∫|∬|∭|∮/g, ['math_integral', 'integral']],
  [/\\sum\b|∑/g, ['math_sum', 'series']],
  [/\\prod\b|∏/g, ['math_prod']],
  [/\\lim\b/g, ['math_limit', 'limit']],
  [/\\det\b/g, ['determinant', 'det']],
  [/\\ker\b/g, ['kernel', 'null']],
  [/\\dim\b/g, ['dimension', 'dim']],
  [/\\rank\b/g, ['rank']],
  [/\\tr(?:ace)?\b/g, ['trace']],
  [/\\mathbb\{R\}|\\R\b|ℝ/g, ['math_real', 'real']],
  [/\\mathbb\{C\}|\\C\b|ℂ/g, ['math_complex']],
  [/\\mathbb\{N\}|\\N\b|ℕ/g, ['math_natural']],
  [/\\mathbb\{Z\}|\\Z\b|ℤ/g, ['math_integer']],
  [/\\mathbb\{E\}|\\E\b|𝔼/g, ['expectation']],
  [/\\forall\b|∀/g, ['math_forall']],
  [/\\exists\b|∃/g, ['math_exists']],
  [/\\in\b|∈/g, ['math_in']],
  [/\\subseteq?\b|⊂|⊆/g, ['math_subset']],
  [/\\cup\b|∪/g, ['math_union']],
  [/\\cap\b|∩/g, ['math_cap']],
  [/\\emptyset\b|\\varnothing\b|∅/g, ['math_emptyset']],
  [/\\perp\b|⊥/g, ['math_perp', 'orthogonal']],
  [/\\parallel\b|∥/g, ['math_parallel']],
  [/\\otimes\b|⊗/g, ['math_tensor']],
  [/\\oplus\b|⊕/g, ['math_directsum']],
  [/\\infty\b|∞/g, ['math_infty']],
  [/\\(?:implies|Rightarrow)\b|⇒/g, ['math_implies']],
  [/\\(?:iff|Leftrightarrow)\b|⇔/g, ['math_iff']],
  [/\^\{?\\top\}?|\^\{?T\}?|ᵀ/g, ['transpose']],
  [/\^\{?-1\}?|⁻¹/g, ['inverse']],
]

/**
 * Extract canonical math tokens so LaTeX queries (`\nabla f`, `\det(A)`, `\lambda`, `A^\top`)
 * match Unicode PDF text (`∇f`, `det(A)`, `λ`, `Aᵀ`) and vice versa.
 */
export function extractCanonicalMathTokens(text: string): string[] {
  if (!text) return []
  const norm = normalizePdfMathUnicode(text)
  const out: string[] = []
  for (const [re, tokens] of LATEX_OR_UNICODE_TO_CANONICAL) {
    re.lastIndex = 0
    if (re.test(norm)) {
      out.push(...tokens)
    }
  }
  return out
}
