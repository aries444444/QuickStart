import { useMemo } from 'react'
import { renderMarkdownWithMath } from '../lib/markdownMath'

interface MarkdownMathViewProps {
  content: string
  compact?: boolean
  className?: string
  emptyText?: string
}

export function MarkdownMathView({
  content,
  compact = false,
  className = '',
  emptyText,
}: MarkdownMathViewProps) {
  const html = useMemo(() => renderMarkdownWithMath(content), [content])

  if (!content.trim()) {
    return emptyText ? (
      <p className={`text-xs italic text-zinc-500 ${className}`}>{emptyText}</p>
    ) : null
  }

  return (
    <div
      className={`qs-prose ${compact ? 'qs-prose-compact' : ''} ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
