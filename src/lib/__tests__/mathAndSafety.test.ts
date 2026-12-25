import { describe, expect, it } from 'vitest'
import { normalizeLlmBaseUrl, safeJsonStringify, sanitizeUtf16ForJson } from '../llmFetch'
import { hasMathExpression, renderMarkdownWithMath } from '../markdownMath'
import {
  extractCanonicalMathTokens,
  normalizeTextForAgentUnderstanding,
} from '../mathNormalize'

describe('UTF-16 JSON sanitization and LLM URL normalization', () => {
  it('strips unpaired UTF-16 surrogates from sliced PDF math symbols while preserving valid pairs', () => {
    const mathItalicX = '𝑥' // U+1D465 (surrogate pair: 0xD835 0xDC65)
    const slicedBroken = `prefix ${mathItalicX.slice(0, 1)} middle ${mathItalicX.slice(1)} end ${mathItalicX}`
    const sanitized = sanitizeUtf16ForJson(slicedBroken)

    expect(sanitized).toBe(`prefix  middle  end ${mathItalicX}`)
    const serialized = safeJsonStringify({ content: slicedBroken })
    expect(() => JSON.parse(serialized)).not.toThrow()
    expect(JSON.parse(serialized).content).toBe(sanitized)
  })

  it('normalizes OpenAI-compatible base URLs consistently', () => {
    expect(normalizeLlmBaseUrl('https://api.deepseek.com/v1/chat/completions/')).toBe(
      'https://api.deepseek.com/v1',
    )
    expect(normalizeLlmBaseUrl('https://api.siliconflow.cn/v1/models')).toBe(
      'https://api.siliconflow.cn/v1',
    )
  })
})

describe('Math normalization and KaTeX markdown rendering', () => {
  it('normalizes mathematical-plane Unicode and extracts canonical tokens across LaTeX/Unicode', () => {
    const normalized = normalizeTextForAgentUnderstanding('∀𝑥 ∈ ℝ, 𝑥² + 1 ≥ 1')
    expect(normalized).toBe('∀x ∈ ℝ, x² + 1 ≥ 1')
    const tokens = extractCanonicalMathTokens('∇f(𝑥) = λ𝑥, Aᵀ')
    expect(tokens).toContain('gradient')
    expect(tokens).toContain('eigenvalue')
    expect(tokens).toContain('transpose')
  })

  it('renders LaTeX delimiters \\(...\\) and \\[...\\] into KaTeX HTML without leaking raw syntax', () => {
    expect(hasMathExpression('由 \\(E = mc^2\\) 可知')).toBe(true)
    const html = renderMarkdownWithMath('行内公式 \\(\\alpha + \\beta\\) 与块公式\n\\[\\int_0^1 x^2\\,dx = \\frac{1}{3}\\]')
    expect(html).toContain('katex')
    expect(html).not.toContain('\\(\\alpha')
  })
})
