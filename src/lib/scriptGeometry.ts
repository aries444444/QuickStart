/**
 * 2D Baseline Geometry Superscript & Subscript Reconstructor.
 *
 * Recovers true superscripts and subscripts from 2D token bounding boxes
 * (both Tesseract.js OCR symbol/word bboxes and PDF.js text-layer DOM spans)
 * instead of flattening `x²`, `v₁`, `λᵢ`, `Aᵀ`, `A⁻¹`, `ℝⁿ` into `x2`, `v1`, `λi`, `AT`.
 */

export interface BoxToken {
  text: string
  x0: number
  y0: number
  x1: number
  y1: number
  /** Optional font size in px (available for PDF text-layer spans) */
  fontSize?: number
  /** Optional engine hints (available from Tesseract.js Symbol) */
  isSuperscriptHint?: boolean
  isSubscriptHint?: boolean
  /** Whether a space preceded this token in the source line */
  spaceBefore?: boolean
}

const UNICODE_SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '−': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  n: 'ⁿ',
  i: 'ⁱ',
  T: 'ᵀ',
  '*': '⁎',
}

const UNICODE_SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '−': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  a: 'ₐ',
  e: 'ₑ',
  h: 'ₕ',
  i: 'ᵢ',
  j: 'ⱼ',
  k: 'ₖ',
  l: 'ₗ',
  m: 'ₘ',
  n: 'ₙ',
  o: 'ₒ',
  p: 'ₚ',
  r: 'ᵣ',
  s: 'ₛ',
  t: 'ₜ',
  u: 'ᵤ',
  v: 'ᵥ',
  x: 'ₓ',
}

const PUNCT_ONLY_RE = /^[.,;:!?'"`~()[\]{}\-–—_=+/\\|·•…，。；：！？、“”‘’（）【】]+$/
const CJK_RE = /[\u4e00-\u9fff]/
const DESCENDER_ONLY_RE = /^[gjpqy]+$/
const VALID_BASE_CHAR_RE = /[A-Za-z0-9α-ωΑ-Ωℝℕℤℚℂ)\]|‖]$/
const VALID_SCRIPT_CONTENT_RE = /^[A-Za-z0-9+\-−*/=(),.α-ωΑ-Ω∞′']+$/

function median(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * Formats a superscript or subscript run cleanly:
 * - Uses crisp Unicode superscript/subscript glyphs when all characters map cleanly (e.g. `x²`, `v₁`, `Aᵀ`, `A⁻¹`).
 * - Falls back to clean `^{...}` / `_{...}` notation for general expressions (e.g. `x_{max}`, `e^{-x^2}`).
 */
export function formatScriptRun(raw: string, kind: 'sup' | 'sub'): string {
  const clean = raw.trim()
  if (!clean) return ''
  const map = kind === 'sup' ? UNICODE_SUPERSCRIPT_MAP : UNICODE_SUBSCRIPT_MAP
  const chars = [...clean]
  if (chars.length <= 4 && chars.every((c) => c in map)) {
    return chars.map((c) => map[c]).join('')
  }
  const marker = kind === 'sup' ? '^' : '_'
  return chars.length === 1 ? `${marker}${clean}` : `${marker}{${clean}}`
}

type TokenRole = 'normal' | 'sup' | 'sub'

/**
 * Reconstruct a single visual line of 2D box tokens, preserving superscripts & subscripts.
 */
export function reconstructLineWithScripts(tokens: BoxToken[]): string {
  const nonEmpty = tokens.filter((t) => t.text.length > 0)
  if (!nonEmpty.length) return ''

  // Compute reference line height, font size, midpoint, and baseline from "body" tokens
  const bodyTokens = nonEmpty.filter((t) => {
    const trimmed = t.text.trim()
    if (!trimmed || PUNCT_ONLY_RE.test(trimmed)) return false
    const h = t.y1 - t.y0
    return h > 1
  })

  if (bodyTokens.length < 2) {
    return nonEmpty
      .map((t, i) => (i > 0 && t.spaceBefore ? ` ${t.text}` : t.text))
      .join('')
  }

  // Use upper percentile (or max on short isolated formulas like `v₁` / `a_{i,j}`) so subscripts don't drag body size down
  const heights = bodyTokens.map((t) => t.y1 - t.y0).sort((a, b) => a - b)
  const refIdx = heights.length <= 4 ? heights.length - 1 : Math.floor((heights.length - 1) * 0.82)
  const refHeight = heights[refIdx]
  const fontSizes = bodyTokens
    .map((t) => t.fontSize)
    .filter((fs): fs is number => typeof fs === 'number' && fs > 0)
    .sort((a, b) => a - b)
  const refFontIdx =
    fontSizes.length <= 4 ? fontSizes.length - 1 : Math.floor((fontSizes.length - 1) * 0.82)
  const refFontSize = fontSizes.length ? fontSizes[refFontIdx] : 0

  // Reference tokens whose height is close to the line's normal body size
  const mainBody = bodyTokens.filter((t) => {
    const h = t.y1 - t.y0
    const fsOk = !refFontSize || !t.fontSize || t.fontSize >= refFontSize * 0.88
    return h >= refHeight * 0.78 && fsOk
  })
  const refSet = mainBody.length > 0 ? mainBody : bodyTokens
  const refTop = median(refSet.map((t) => t.y0))
  const refBottom = median(refSet.map((t) => t.y1))
  const refMid = (refTop + refBottom) / 2
  const refSpan = Math.max(refBottom - refTop, refHeight, 4)

  const roles: TokenRole[] = nonEmpty.map((tok, idx) => {
    const trimmed = tok.text.trim()
    if (!trimmed || CJK_RE.test(trimmed)) return 'normal'
    // Standalone punctuation is almost never a script unless explicitly '-'/'+' inside a script run
    if (PUNCT_ONLY_RE.test(trimmed) && !/^[+\-−*′']+$/.test(trimmed)) return 'normal'
    if (trimmed.length > 10 || !VALID_SCRIPT_CONTENT_RE.test(trimmed)) return 'normal'

    // Must follow a plausible base or another script of the same kind (cannot start a line as script)
    if (idx === 0) return 'normal'

    const h = tok.y1 - tok.y0
    const mid = (tok.y0 + tok.y1) / 2
    const heightRatio = h / refSpan
    const fontRatio = refFontSize && tok.fontSize ? tok.fontSize / refFontSize : heightRatio
    const isSmaller = Math.min(heightRatio, fontRatio) <= 0.84
    const isTiny = Math.min(heightRatio, fontRatio) <= 0.78

    // Horizontal proximity check: a script should sit reasonably close to the preceding token
    const prev = nonEmpty[idx - 1]
    const hGap = tok.x0 - prev.x1
    if (hGap > refSpan * 1.15) return 'normal'

    // Superscript geometry: visibly smaller AND elevated above line center & baseline
    const elevatedMid = mid < refMid - refSpan * 0.17
    const elevatedBottom = tok.y1 < refBottom - refSpan * 0.18
    const strongSup =
      (isSmaller && elevatedMid && elevatedBottom) ||
      (Boolean(tok.isSuperscriptHint) && isSmaller && mid < refMid - refSpan * 0.1)

    if (strongSup) {
      // Avoid misclassifying apostrophe/quote-like marks alone unless prime
      if (/^['"]$/.test(trimmed)) return 'normal'
      return 'sup'
    }

    // Subscript geometry: visibly smaller AND lowered below line center & near/below baseline
    const loweredMid = mid > refMid + refSpan * 0.17
    const loweredTop = tok.y0 > refTop + refSpan * 0.22
    const loweredBottom = tok.y1 >= refBottom - refSpan * 0.04
    const descenderGuard = DESCENDER_ONLY_RE.test(trimmed) && !isTiny
    const strongSub =
      !descenderGuard &&
      ((isSmaller && loweredMid && loweredTop && loweredBottom) ||
        (Boolean(tok.isSubscriptHint) && isSmaller && mid > refMid + refSpan * 0.1))

    if (strongSub) {
      // Avoid turning a lone hyphen/minus on baseline into subscript unless following a subscript
      if (/^[-−+]$/.test(trimmed)) return 'normal'
      return 'sub'
    }

    return 'normal'
  })

  // Second pass: verify each script run starts right after a valid mathematical base token
  // and absorb adjacent +/- inside a script run (e.g. `n-1`, `-1`, `i+1`)
  for (let i = 1; i < roles.length; i++) {
    const trimmed = nonEmpty[i].text.trim()
    if (roles[i] === 'normal' && /^[+\-−,]$/.test(trimmed)) {
      const prevRole = roles[i - 1]
      const nextRole = i + 1 < roles.length ? roles[i + 1] : 'normal'
      if (prevRole !== 'normal' && nextRole === prevRole) {
        roles[i] = prevRole
      } else if (nextRole === 'sup' && /^[-−+]$/.test(trimmed)) {
        // Handle leading minus in superscript like `A^{-1}` or `e^{-x}`
        const mid = (nonEmpty[i].y0 + nonEmpty[i].y1) / 2
        if (mid < refMid - refSpan * 0.08) {
          roles[i] = 'sup'
        }
      }
    }
  }

  // Assemble output string, merging consecutive 'sup' or 'sub' runs
  let out = ''
  let i = 0
  while (i < nonEmpty.length) {
    const role = roles[i]
    if (role === 'normal') {
      const tok = nonEmpty[i]
      if (out.length > 0 && tok.spaceBefore && !out.endsWith(' ') && !tok.text.startsWith(' ')) {
        out += ' '
      }
      out += tok.text
      i++
      continue
    }

    // Check that the character right before this script run is a valid math base (not space/comma)
    const trimmedOut = out.trimEnd()
    const hasValidBase = VALID_BASE_CHAR_RE.test(trimmedOut)
    let j = i
    let runText = ''
    while (j < nonEmpty.length && roles[j] === role) {
      runText += nonEmpty[j].text.trim()
      j++
    }

    if (hasValidBase && runText) {
      out = trimmedOut + formatScriptRun(runText, role)
    } else {
      if (out.length > 0 && nonEmpty[i].spaceBefore && !out.endsWith(' ')) {
        out += ' '
      }
      out += runText
    }
    i = j
  }

  return out.replace(/[ \t]{2,}/g, ' ').trim()
}

/**
 * Extract selected text from a PDF.js text layer DOM Range while preserving
 * superscripts & subscripts via each span's rendered bounding box & font size.
 */
export function extractFormattedPdfSelection(
  range: Range,
  textLayerEl: HTMLElement | null,
): string | null {
  if (!textLayerEl) return null

  const walker = document.createTreeWalker(textLayerEl, NodeFilter.SHOW_TEXT)
  const rawTokens: Array<BoxToken & { lineKey?: number }> = []

  let node: Node | null
  while ((node = walker.nextNode())) {
    const textNode = node as Text
    if (!textNode.nodeValue || !range.intersectsNode(textNode)) continue

    const fullLen = textNode.nodeValue.length
    let startOffset = 0
    let endOffset = fullLen
    if (textNode === range.startContainer) startOffset = range.startOffset
    if (textNode === range.endContainer) endOffset = range.endOffset
    if (endOffset <= startOffset) continue

    const slice = textNode.nodeValue.slice(startOffset, endOffset)
    if (!slice.trim()) continue

    const subRange = document.createRange()
    subRange.setStart(textNode, startOffset)
    subRange.setEnd(textNode, endOffset)
    const rect = subRange.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) continue

    const parentEl = textNode.parentElement
    const fsStr = parentEl ? window.getComputedStyle(parentEl).fontSize : ''
    const fontSize = Number.parseFloat(fsStr) || rect.height

    rawTokens.push({
      text: slice,
      x0: rect.left,
      y0: rect.top,
      x1: rect.right,
      y1: rect.bottom,
      fontSize,
    })
  }

  if (rawTokens.length < 2) return null

  // Group tokens into visual lines based on vertical overlap
  const lines: BoxToken[][] = []
  for (const tok of rawTokens) {
    const tokH = Math.max(tok.y1 - tok.y0, 1)
    const tokMid = (tok.y0 + tok.y1) / 2
    let targetLine: BoxToken[] | null = null

    for (const line of lines) {
      const lineTop = Math.min(...line.map((t) => t.y0))
      const lineBottom = Math.max(...line.map((t) => t.y1))
      const lineH = Math.max(lineBottom - lineTop, tokH)
      // Token belongs to the same visual line if vertically within line envelope (allowing sub/sup offset)
      if (tokMid >= lineTop - lineH * 0.45 && tokMid <= lineBottom + lineH * 0.45) {
        targetLine = line
        break
      }
    }

    if (targetLine) {
      targetLine.push(tok)
    } else {
      lines.push([tok])
    }
  }

  // Sort lines top-to-bottom, and tokens within each line left-to-right
  lines.sort((a, b) => Math.min(...a.map((t) => t.y0)) - Math.min(...b.map((t) => t.y0)))

  const renderedLines = lines.map((line) => {
    line.sort((a, b) => a.x0 - b.x0)
    const medH = median(line.map((t) => t.y1 - t.y0)) || 12
    for (let k = 1; k < line.length; k++) {
      const gap = line[k].x0 - line[k - 1].x1
      line[k].spaceBefore =
        gap > medH * 0.22 || line[k - 1].text.endsWith(' ') || line[k].text.startsWith(' ')
    }
    return reconstructLineWithScripts(line)
  })

  return renderedLines.filter(Boolean).join('\n').trim()
}
