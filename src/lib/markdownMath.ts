import katex from 'katex'
import { marked } from 'marked'
import { normalizeLatexForKatex, normalizePdfMathUnicode } from './mathNormalize'

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const safeRenderer = new marked.Renderer()
// Escape raw user HTML so pasted <style> / <div style="position:fixed"> / <script> can never inject CSS, overlays, or XSS
safeRenderer.html = ({ text }) => escapeHtml(text)
safeRenderer.link = ({ href, title, tokens }) => {
  const safeHref =
    href && /^(?:https?:|mailto:|#)/i.test(href.trim()) ? escapeHtml(href.trim()) : ''
  const label = safeRenderer.parser.parseInline(tokens)
  if (!safeHref) return label
  const titleAttr = title ? ` title="${escapeHtml(title)}"` : ''
  return `<a href="${safeHref}"${titleAttr} target="_blank" rel="noopener noreferrer">${label}</a>`
}

marked.setOptions({
  breaks: true,
  gfm: true,
  renderer: safeRenderer,
})

/** Common academic LaTeX macros used by textbooks and LLMs that KaTeX does not define by default */
const KATEX_MACROS: Record<string, string> = {
  '\\R': '\\mathbb{R}',
  '\\N': '\\mathbb{N}',
  '\\Z': '\\mathbb{Z}',
  '\\Q': '\\mathbb{Q}',
  '\\C': '\\mathbb{C}',
  '\\F': '\\mathbb{F}',
  '\\E': '\\mathbb{E}',
  '\\P': '\\mathbb{P}',
  '\\Var': '\\operatorname{Var}',
  '\\Cov': '\\operatorname{Cov}',
  '\\Corr': '\\operatorname{Corr}',
  '\\tr': '\\operatorname{tr}',
  '\\rank': '\\operatorname{rank}',
  '\\diag': '\\operatorname{diag}',
  '\\span': '\\operatorname{span}',
  '\\Span': '\\operatorname{span}',
  '\\sgn': '\\operatorname{sgn}',
  '\\sign': '\\operatorname{sign}',
  '\\argmin': '\\operatorname*{arg\\,min}',
  '\\argmax': '\\operatorname*{arg\\,max}',
  '\\supp': '\\operatorname{supp}',
  '\\dom': '\\operatorname{dom}',
  '\\codom': '\\operatorname{codom}',
  '\\im': '\\operatorname{im}',
  '\\Im': '\\operatorname{Im}',
  '\\Re': '\\operatorname{Re}',
  '\\dd': '\\mathrm{d}',
  '\\dx': '\\,\\mathrm{d}x',
  '\\dy': '\\,\\mathrm{d}y',
  '\\dt': '\\,\\mathrm{d}t',
  '\\bm': '\\boldsymbol{#1}',
  '\\coloneqq': '\\mathrel{\\vcenter{:}}=',
  '\\eqqcolon': '=\\mathrel{\\vcenter{:}}',
  '\\llbracket': '[\\![',
  '\\rrbracket': ']\\!]',
  '\\abs': '\\left|#1\\right|',
  '\\norm': '\\left\\|#1\\right\\|',
  '\\inner': '\\left\\langle #1 \\right\\rangle',
  '\\ceil': '\\left\\lceil #1 \\right\\rceil',
  '\\floor': '\\left\\lfloor #1 \\right\\rfloor',
}

/** Render a standalone LaTeX snippet to HTML using KaTeX safely */
export function renderKatexString(latex: string, displayMode = false): string {
  const normalized = normalizeLatexForKatex(latex)
  if (!normalized) return ''
  try {
    return katex.renderToString(normalized, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
      macros: { ...KATEX_MACROS },
    })
  } catch {
    return `<code>${escapeHtml(latex)}</code>`
  }
}

const STANDALONE_MATH_ENV_RE =
  /\\begin\{(aligned|align\*?|equation\*?|gather\*?|multline\*?|split|pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix|matrix|cases|dcases|rcases|array)\}[\s\S]*?\\end\{\1\}/g

/** Detect inline backtick spans where an LLM accidentally wrapped a math formula in code backticks */
function extractBacktickWrappedMath(inner: string): { latex: string; display: boolean } | null {
  const t = inner.trim()
  if (!t || t.length > 260) return null
  if (t.startsWith('$$') && t.endsWith('$$') && t.length > 4) {
    return { latex: t.slice(2, -2).trim(), display: true }
  }
  if (t.startsWith('$') && t.endsWith('$') && t.length > 2 && !t.slice(1, -1).includes('$')) {
    return { latex: t.slice(1, -1).trim(), display: false }
  }
  if (t.startsWith('\\[') && t.endsWith('\\]') && t.length > 4) {
    return { latex: t.slice(2, -2).trim(), display: true }
  }
  if (t.startsWith('\\(') && t.endsWith('\\)') && t.length > 4) {
    return { latex: t.slice(2, -2).trim(), display: false }
  }
  // Unwrapped pure LaTeX command inside single backticks (e.g. `\frac{a}{b}`, `\lambda_1`, `\mathbb{R}^n`)
  // Avoid matching Windows file paths (`C:\Users\...`), shell commands, or code escapes (`\n`, `\t`)
  if (
    /\\(?:frac|dfrac|tfrac|sqrt|sum|prod|int|iint|oint|lim|partial|nabla|infty|alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega|mathbb|mathcal|mathbf|mathrm|boldsymbol|vec|hat|bar|tilde|overline|underline|cdot|times|pm|mp|le|leq|ge|geq|neq|approx|equiv|sim|in|notin|subset|subseteq|cup|cap|emptyset|forall|exists|to|rightarrow|Rightarrow|implies|iff|Leftrightarrow|mapsto|perp|parallel|otimes|oplus|det|ker|dim|rank|sin|cos|tan|log|ln|exp|begin\{)/.test(
      t,
    ) &&
    !/[A-Za-z]:\\/.test(t) &&
    !/https?:\/\//.test(t)
  ) {
    return { latex: t, display: false }
  }
  return null
}

/** Heuristic to avoid treating currency pairs like "$5 and $10" as inline math */
function looksLikeCurrencySpan(expr: string): boolean {
  const trimmed = expr.trim()
  if (!trimmed) return true
  // e.g. `$5 to $10` -> inner is `5 to `
  if (/^\d[\d,.]*(?:\s+(?:to|and|or|per|–|-|~|到|至|和|与|或)\s*)$/i.test(trimmed)) return true
  if (/^\s+\S/.test(expr) || /\S\s+$/.test(expr)) {
    // Leading or trailing whitespace inside single `$ ... $` is invalid in Pandoc/CommonMark math
    // unless it contains explicit LaTeX commands or math operators
    if (!/[\\^_=<>+\-*/{}()[\]α-ωΑ-Ωℝℕℤℂ∀∃∈∉⊂⊆∪∩∅⇒⇔→∂∇∑∏∫√∞≈≠≤≥⊥∥]/.test(trimmed)) {
      return true
    }
  }
  return false
}

/**
 * Render Markdown containing `$...$`, `$$...$$`, `\(...\)`, `\[...\]`, standalone LaTeX math
 * environments (`\begin{aligned}...\end{aligned}`), and ` ```math ` blocks into clean HTML.
 * Preserves real fenced/inline code blocks and safely escapes raw HTML.
 */
export function renderMarkdownWithMath(source: string): string {
  if (!source) return ''

  const codePlaceholders: string[] = []
  const mathPlaceholders: string[] = []

  const pushDisplayMath = (expr: string): string => {
    const html = renderKatexString(expr, true)
    const idx = mathPlaceholders.push(`<div class="qs-math-block">${html}</div>`) - 1
    return `@@QSMATH_${idx}@@`
  }

  const pushInlineMath = (expr: string): string => {
    const html = renderKatexString(expr, false)
    const idx = mathPlaceholders.push(`<span class="qs-math-inline">${html}</span>`) - 1
    return `@@QSMATH_${idx}@@`
  }

  // Normalize any PDF math-plane Unicode in prose + convert embedded HTML data-latex if present
  let protectedText = normalizePdfMathUnicode(source)
    .replace(
      /<div\b[^>]*data-latex="([^"]*)"[^>]*>[\s\S]*?<\/div>/gi,
      (_, raw: string) => `\n$$${raw.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')}$$\n`,
    )
    .replace(
      /<span\b[^>]*data-latex="([^"]*)"[^>]*>[\s\S]*?<\/span>/gi,
      (_, raw: string) => `$${raw.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')}$`,
    )

  // 1. Handle fenced code blocks: render ```math / ```latex equation blocks directly, protect all other code
  protectedText = protectedText.replace(
    /```([a-zA-Z0-9_-]*)\s*\r?\n([\s\S]*?)```/g,
    (match, langRaw: string, body: string) => {
      const lang = (langRaw || '').toLowerCase()
      if (
        (lang === 'math' || lang === 'katex' || lang === 'latex' || lang === 'tex') &&
        !/\\documentclass|\\usepackage|\\begin\{document\}/.test(body)
      ) {
        const cleanBody = body.trim()
        if (cleanBody) {
          return `\n${pushDisplayMath(cleanBody)}\n`
        }
      }
      const idx = codePlaceholders.push(match) - 1
      return `@@QSCODE_${idx}@@`
    },
  )

  // 2. Handle inline code spans: unwrap accidental backtick-wrapped formulas, protect all real code spans
  protectedText = protectedText.replace(/`([^`\n]+)`/g, (match, inner: string) => {
    const unwrapped = extractBacktickWrappedMath(inner)
    if (unwrapped) {
      return unwrapped.display ? pushDisplayMath(unwrapped.latex) : pushInlineMath(unwrapped.latex)
    }
    const idx = codePlaceholders.push(match) - 1
    return `@@QSCODE_${idx}@@`
  })

  // 3. Display math: $$...$$
  protectedText = protectedText.replace(/\$\$([\s\S]+?)\$\$/g, (match, expr: string) => {
    if (!expr.trim()) return match
    return pushDisplayMath(expr)
  })

  // 4. Display math: \[...\] (DeepSeek / OpenAI / Qwen standard LaTeX display delimiter)
  protectedText = protectedText.replace(/(?<!\\)\\\[([\s\S]+?)(?<!\\)\\\]/g, (match, expr: string) => {
    if (!expr.trim()) return match
    return pushDisplayMath(expr)
  })

  // 5. Standalone LaTeX math environments (\begin{aligned}...\end{aligned}, \begin{pmatrix}...\end{pmatrix}, etc.)
  protectedText = protectedText.replace(STANDALONE_MATH_ENV_RE, (match) => {
    return pushDisplayMath(match)
  })

  // 6. Inline math: \(...\) (DeepSeek / OpenAI / Qwen standard LaTeX inline delimiter)
  protectedText = protectedText.replace(/(?<!\\)\\\(([\s\S]+?)(?<!\\)\\\)/g, (match, expr: string) => {
    if (!expr.trim()) return match
    return pushInlineMath(expr)
  })

  // 7. Inline math: $...$ (single line, skips escaped \$ and currency pairs)
  protectedText = protectedText.replace(/(?<!\\)\$([^$\n]+?)(?<!\\)\$/g, (match, expr: string) => {
    if (looksLikeCurrencySpan(expr)) return match
    return pushInlineMath(expr)
  })

  // 8. Unescape literal `\$` so prose like `\$100` renders as `$100`
  protectedText = protectedText.replace(/\\\$/g, '$')

  // 9. Restore protected code blocks before running marked
  protectedText = protectedText.replace(/@@QSCODE_(\d+)@@/g, (_, idxStr: string) => {
    return codePlaceholders[Number(idxStr)] ?? ''
  })

  // 10. Render Markdown (raw user HTML is escaped by safeRenderer)
  let html = marked.parse(protectedText, { async: false }) as string

  // 11. Unwrap `<p>@@QSMATH_n@@</p>` when placeholder is a block `<div>` so HTML stays valid
  html = html.replace(/<p>\s*(@@QSMATH_(\d+)@@)\s*<\/p>/g, (full, token: string, idxStr: string) => {
    const snippet = mathPlaceholders[Number(idxStr)] ?? ''
    return snippet.startsWith('<div ') ? token : full
  })

  // 12. Restore trusted KaTeX HTML placeholders
  html = html.replace(/@@QSMATH_(\d+)@@/g, (_, idxStr: string) => {
    return mathPlaceholders[Number(idxStr)] ?? ''
  })

  return html
}

/** Check if text contains any LaTeX math expression ($...$, $$...$$, \(...\), \[...\], or \begin{...}) */
export function hasMathExpression(text: string): boolean {
  if (!text) return false
  return (
    /\$\$[\s\S]+?\$\$/.test(text) ||
    /(?<!\\)\\\[[\s\S]+?(?<!\\)\\\]/.test(text) ||
    /(?<!\\)\\\([\s\S]+?(?<!\\)\\\)/.test(text) ||
    /(?<!\\)\$[^$\n]+?(?<!\\)\$/.test(text) ||
    /\\begin\{(aligned|align\*?|equation\*?|gather\*?|pmatrix|bmatrix|cases|matrix)\}/.test(text)
  )
}
