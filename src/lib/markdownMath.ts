import katex from 'katex'
import { marked } from 'marked'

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

/** Render a standalone LaTeX snippet to HTML using KaTeX safely */
export function renderKatexString(latex: string, displayMode = false): string {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    })
  } catch {
    return `<code>${escapeHtml(latex)}</code>`
  }
}

/**
 * Render Markdown containing `$...$` (inline LaTeX) and `$$...$$` (display LaTeX)
 * into clean HTML without any compilation step.
 * Preserves fenced/inline code blocks so `$` inside code is untouched.
 */
export function renderMarkdownWithMath(source: string): string {
  if (!source) return ''

  const codePlaceholders: string[] = []
  const mathPlaceholders: string[] = []

  // 1. Protect fenced code blocks and inline code spans
  let protectedText = source.replace(/```[\s\S]*?```|`[^`\n]+`/g, (match) => {
    const idx = codePlaceholders.push(match) - 1
    return `@@QSCODE_${idx}@@`
  })

  // 2. Replace display math $$...$$
  protectedText = protectedText.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => {
    const html = renderKatexString(expr.trim(), true)
    const idx = mathPlaceholders.push(`<div class="qs-math-block">${html}</div>`) - 1
    return `\n\n@@QSMATH_${idx}@@\n\n`
  })

  // 3. Replace inline math $...$ (avoid matching escaped \$ or currency like $5 and $10 on separate lines)
  protectedText = protectedText.replace(/(?<!\\)\$([^$\n]+?)(?<!\\)\$/g, (_, expr: string) => {
    if (!expr.trim()) return _
    const html = renderKatexString(expr.trim(), false)
    const idx = mathPlaceholders.push(`<span class="qs-math-inline">${html}</span>`) - 1
    return `@@QSMATH_${idx}@@`
  })

  // 4. Restore protected code blocks before running marked
  protectedText = protectedText.replace(/@@QSCODE_(\d+)@@/g, (_, idxStr: string) => {
    return codePlaceholders[Number(idxStr)] ?? ''
  })

  // 5. Render Markdown (raw user HTML is escaped by safeRenderer; zero backtracking regex sanitization)
  let html = marked.parse(protectedText, { async: false }) as string

  // 6. Restore trusted KaTeX HTML placeholders
  html = html.replace(/@@QSMATH_(\d+)@@/g, (_, idxStr: string) => {
    return mathPlaceholders[Number(idxStr)] ?? ''
  })

  return html
}

/** Check if text contains any $...$ or $$...$$ math expression */
export function hasMathExpression(text: string): boolean {
  return /\$\$[\s\S]+?\$\$|(?<!\\)\$[^$\n]+?(?<!\\)\$/.test(text)
}
