import type { JSONContent } from '@tiptap/react'

type InlineNode = JSONContent

/** Parse inline Markdown + $...$ math into TipTap inline JSON nodes */
function parseInlineMarkdown(text: string): InlineNode[] {
  if (!text) return []
  const nodes: InlineNode[] = []

  // Match inline code, inline math $...$, bold **...**, strikethrough ~~...~~, italic *...*
  const tokenRegex =
    /(`[^`\n]+`)|((?<!\\)\$([^$\n]+?)(?<!\\)\$)|(\*\*([^*\n]+?)\*\*)|(~~([^~\n]+?)~~)|(\*([^*\n]+?)\*)/g

  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({ type: 'text', text: text.slice(lastIndex, match.index) })
    }

    if (match[1]) {
      // Inline code `...`
      const code = match[1].slice(1, -1)
      if (code) {
        nodes.push({ type: 'text', text: code, marks: [{ type: 'code' }] })
      }
    } else if (match[2] && match[3] !== undefined) {
      // Inline math $...$
      const latex = match[3].trim()
      if (latex) {
        nodes.push({ type: 'mathInline', attrs: { latex } })
      } else {
        nodes.push({ type: 'text', text: match[2] })
      }
    } else if (match[4] && match[5] !== undefined) {
      // Bold **...**
      const inner = parseInlineMarkdown(match[5])
      for (const child of inner) {
        if (child.type === 'text') {
          nodes.push({
            ...child,
            marks: [...(child.marks ?? []), { type: 'bold' }],
          })
        } else {
          nodes.push(child)
        }
      }
    } else if (match[6] && match[7] !== undefined) {
      // Strikethrough ~~...~~
      const inner = parseInlineMarkdown(match[7])
      for (const child of inner) {
        if (child.type === 'text') {
          nodes.push({
            ...child,
            marks: [...(child.marks ?? []), { type: 'strike' }],
          })
        } else {
          nodes.push(child)
        }
      }
    } else if (match[8] && match[9] !== undefined) {
      // Italic *...*
      const inner = parseInlineMarkdown(match[9])
      for (const child of inner) {
        if (child.type === 'text') {
          nodes.push({
            ...child,
            marks: [...(child.marks ?? []), { type: 'italic' }],
          })
        } else {
          nodes.push(child)
        }
      }
    }

    lastIndex = match.index + match[0].length
  }

  if (lastIndex < text.length) {
    nodes.push({ type: 'text', text: text.slice(lastIndex) })
  }

  return nodes
}

function makeParagraph(text: string): JSONContent {
  const content = parseInlineMarkdown(text)
  return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' }
}

/** Convert Markdown + LaTeX ($...$, $$...$$, ```plot) into TipTap JSON document */
export function markdownToTiptapDoc(markdown: string): JSONContent {
  const normalized = (markdown || '').replace(/\r\n?/g, '\n')
  if (!normalized.trim()) {
    return { type: 'doc', content: [{ type: 'paragraph' }] }
  }

  const lines = normalized.split('\n')
  const blocks: JSONContent[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    // 1. Blank line -> skip (blocks already separate paragraphs)
    if (!trimmed) {
      i++
      continue
    }

    // 2. Fenced code block or ```plot block
    const fenceMatch = trimmed.match(/^```([a-zA-Z0-9_-]*)\s*$/)
    if (fenceMatch) {
      const lang = (fenceMatch[1] || '').toLowerCase()
      const bodyLines: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        bodyLines.push(lines[i])
        i++
      }
      if (i < lines.length) i++ // consume closing ```

      const body = bodyLines.join('\n').trim()
      if (lang === 'plot' && body) {
        blocks.push({ type: 'plotBlock', attrs: { expression: body } })
      } else {
        blocks.push({
          type: 'codeBlock',
          attrs: { language: lang || null },
          content: bodyLines.length > 0 ? [{ type: 'text', text: bodyLines.join('\n') }] : [],
        })
      }
      continue
    }

    // 3. Single-line display math: $$ ... $$
    const singleMath = trimmed.match(/^\$\$(.+?)\$\$$/)
    if (singleMath) {
      const latex = singleMath[1].trim()
      if (latex) {
        blocks.push({ type: 'mathBlock', attrs: { latex } })
      }
      i++
      continue
    }

    // 4. Multi-line display math: $$ \n ... \n $$
    if (trimmed === '$$') {
      const mathLines: string[] = []
      i++
      while (i < lines.length && lines[i].trim() !== '$$') {
        mathLines.push(lines[i])
        i++
      }
      if (i < lines.length) i++ // consume closing $$
      const latex = mathLines.join('\n').trim()
      if (latex) {
        blocks.push({ type: 'mathBlock', attrs: { latex } })
      }
      continue
    }

    // 5. Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'horizontalRule' })
      i++
      continue
    }

    // 6. Headings (# .. ###)
    const headingMatch = line.match(/^(#{1,3})\s+(.*)$/)
    if (headingMatch) {
      const level = headingMatch[1].length
      const content = parseInlineMarkdown(headingMatch[2].trim())
      blocks.push({
        type: 'heading',
        attrs: { level },
        ...(content.length > 0 ? { content } : {}),
      })
      i++
      continue
    }

    // 7. Blockquote (> ...)
    if (/^>\s?/.test(line)) {
      const quoteLines: string[] = []
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''))
        i++
      }
      blocks.push({
        type: 'blockquote',
        content: quoteLines.map((ql) => makeParagraph(ql)),
      })
      continue
    }

    // 8. Task list (- [ ] or - [x])
    if (/^\s*[-*]\s+\[([ xX])\]\s*/.test(line)) {
      const items: JSONContent[] = []
      while (i < lines.length && /^\s*[-*]\s+\[([ xX])\]\s*/.test(lines[i])) {
        const m = lines[i].match(/^\s*[-*]\s+\[([ xX])\]\s*(.*)$/)
        const checked = m ? m[1].toLowerCase() === 'x' : false
        const body = m ? m[2] : ''
        items.push({
          type: 'taskItem',
          attrs: { checked },
          content: [makeParagraph(body)],
        })
        i++
      }
      blocks.push({ type: 'taskList', content: items })
      continue
    }

    // 9. Bullet list (- or *)
    if (/^\s*[-*]\s+/.test(line)) {
      const items: JSONContent[] = []
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i]) && !/^\s*[-*]\s+\[([ xX])\]/.test(lines[i])) {
        const body = lines[i].replace(/^\s*[-*]\s+/, '')
        items.push({
          type: 'listItem',
          content: [makeParagraph(body)],
        })
        i++
      }
      blocks.push({ type: 'bulletList', content: items })
      continue
    }

    // 10. Ordered list (1. ...)
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: JSONContent[] = []
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const body = lines[i].replace(/^\s*\d+\.\s+/, '')
        items.push({
          type: 'listItem',
          content: [makeParagraph(body)],
        })
        i++
      }
      blocks.push({ type: 'orderedList', content: items })
      continue
    }

    // 11. Regular paragraph line
    blocks.push(makeParagraph(line))
    i++
  }

  if (blocks.length === 0) {
    blocks.push({ type: 'paragraph' })
  }

  return { type: 'doc', content: blocks }
}

function serializeInline(nodes?: JSONContent[]): string {
  if (!nodes || nodes.length === 0) return ''
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '\n'
      if (node.type === 'mathInline') {
        const latex = String(node.attrs?.latex || '').trim()
        return latex ? `$${latex}$` : ''
      }
      if (node.type === 'text') {
        let out = node.text ?? ''
        const marks = node.marks ?? []
        const hasCode = marks.some((m) => m.type === 'code')
        if (hasCode) {
          out = `\`${out}\``
        } else {
          if (marks.some((m) => m.type === 'bold')) out = `**${out}**`
          if (marks.some((m) => m.type === 'italic')) out = `*${out}*`
          if (marks.some((m) => m.type === 'strike')) out = `~~${out}~~`
        }
        return out
      }
      return ''
    })
    .join('')
}

function serializeBlock(node: JSONContent): string {
  switch (node.type) {
    case 'paragraph':
      return serializeInline(node.content)

    case 'heading': {
      const level = Math.min(3, Math.max(1, Number(node.attrs?.level || 2)))
      return `${'#'.repeat(level)} ${serializeInline(node.content)}`
    }

    case 'mathBlock': {
      const latex = String(node.attrs?.latex || '').trim()
      return latex ? `$$\n${latex}\n$$` : ''
    }

    case 'plotBlock': {
      const expr = String(node.attrs?.expression || '').trim()
      return expr ? `\`\`\`plot\n${expr}\n\`\`\`` : ''
    }

    case 'codeBlock': {
      const lang = String(node.attrs?.language || '')
      const text = (node.content ?? []).map((c) => c.text ?? '').join('')
      return `\`\`\`${lang}\n${text}\n\`\`\``
    }

    case 'blockquote': {
      const lines = (node.content ?? []).map((child) => serializeBlock(child))
      return lines
        .join('\n')
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n')
    }

    case 'bulletList':
      return (node.content ?? [])
        .map((item) => {
          const text = (item.content ?? []).map((c) => serializeBlock(c)).join('\n  ')
          return `- ${text}`
        })
        .join('\n')

    case 'orderedList':
      return (node.content ?? [])
        .map((item, idx) => {
          const text = (item.content ?? []).map((c) => serializeBlock(c)).join('\n   ')
          return `${idx + 1}. ${text}`
        })
        .join('\n')

    case 'taskList':
      return (node.content ?? [])
        .map((item) => {
          const checked = Boolean(item.attrs?.checked)
          const text = (item.content ?? []).map((c) => serializeBlock(c)).join('\n  ')
          return `- [${checked ? 'x' : ' '}] ${text}`
        })
        .join('\n')

    case 'horizontalRule':
      return '---'

    default:
      return serializeInline(node.content)
  }
}

/** Serialize TipTap JSON document cleanly back to Markdown + LaTeX */
export function tiptapDocToMarkdown(doc: JSONContent): string {
  const blocks = (doc.content ?? []).map((block) => serializeBlock(block))
  // Preserve intentional blank lines cleanly while trimming trailing empty noise
  const joined = blocks.join('\n\n').replace(/\n{3,}/g, '\n\n')
  return joined.trim() ? joined : ''
}
