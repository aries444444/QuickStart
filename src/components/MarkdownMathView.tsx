import { useMemo, useState } from 'react'
import { LineChart } from 'lucide-react'
import { renderKatexString, renderMarkdownWithMath } from '../lib/markdownMath'
import { extractPlottableFormulasFromMarkdown } from '../lib/mathPlot'
import { FormulaPlotCard } from './FormulaPlotCard'

interface MarkdownMathViewProps {
  content: string
  compact?: boolean
  className?: string
  emptyText?: string
}

type Segment =
  | { type: 'markdown'; text: string }
  | { type: 'plot'; expr: string }

/** Split Markdown around explicit fenced ```plot ... ``` blocks so they render inline */
function splitMarkdownAndPlots(source: string): Segment[] {
  const segments: Segment[] = []
  const regex = /```plot\s*\n([\s\S]*?)```/g
  let lastIdx = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(source)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ type: 'markdown', text: source.slice(lastIdx, match.index) })
    }
    const expr = match[1].trim()
    if (expr) {
      segments.push({ type: 'plot', expr })
    }
    lastIdx = match.index + match[0].length
  }

  if (lastIdx < source.length) {
    segments.push({ type: 'markdown', text: source.slice(lastIdx) })
  }
  return segments
}

export function MarkdownMathView({
  content,
  compact = false,
  className = '',
  emptyText,
}: MarkdownMathViewProps) {
  const [expandedPlots, setExpandedPlots] = useState<Set<string>>(new Set())

  const segments = useMemo(() => splitMarkdownAndPlots(content), [content])

  // Inline ```plot blocks already visualized explicitly
  const inlinePlotSet = useMemo(() => {
    const set = new Set<string>()
    for (const seg of segments) {
      if (seg.type === 'plot') set.add(seg.expr.trim())
    }
    return set
  }, [segments])

  // Optional plottable $...$ / $$...$$ formulas found in regular prose
  const optionalFormulas = useMemo(() => {
    return extractPlottableFormulasFromMarkdown(content).filter((f) => !inlinePlotSet.has(f))
  }, [content, inlinePlotSet])

  const renderedSegments = useMemo(
    () =>
      segments.map((seg) =>
        seg.type === 'plot'
          ? seg
          : { type: 'markdown' as const, html: renderMarkdownWithMath(seg.text) },
      ),
    [segments],
  )

  const toggleFormulaPlot = (expr: string) => {
    setExpandedPlots((prev) => {
      const next = new Set(prev)
      if (next.has(expr)) next.delete(expr)
      else next.add(expr)
      return next
    })
  }

  if (!content.trim()) {
    return emptyText ? (
      <p className={`text-xs italic text-zinc-500 ${className}`}>{emptyText}</p>
    ) : null
  }

  return (
    <div className={`space-y-3 ${className}`}>
      {renderedSegments.map((seg, idx) =>
        seg.type === 'plot' ? (
          <FormulaPlotCard key={`plot-${idx}`} expression={seg.expr} compact={compact} />
        ) : (
          <div
            key={`md-${idx}`}
            className={`qs-prose ${compact ? 'qs-prose-compact' : ''}`}
            dangerouslySetInnerHTML={{ __html: seg.html }}
          />
        ),
      )}

      {/* Optional Collapsible Graph Toggles for Plottable Formulas */}
      {optionalFormulas.length > 0 && (
        <div className="space-y-2 border-t border-zinc-800/70 pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
              <LineChart className="h-3 w-3 text-sky-400/80" />
              公式图像（点击展开）
            </span>
            {optionalFormulas.map((expr) => {
              const isOpen = expandedPlots.has(expr)
              return (
                <button
                  key={expr}
                  type="button"
                  onClick={() => toggleFormulaPlot(expr)}
                  className={`inline-flex max-w-[220px] items-center gap-1 overflow-hidden rounded-md border px-2 py-0.5 text-[11px] transition ${
                    isOpen
                      ? 'border-sky-500/45 bg-sky-500/15 text-sky-200'
                      : 'border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:border-zinc-700 hover:text-white'
                  }`}
                  title={isOpen ? '点击收起函数图像' : '点击可视化该函数图像'}
                >
                  <span
                    className="truncate"
                    dangerouslySetInnerHTML={{ __html: renderKatexString(expr, false) }}
                  />
                </button>
              )
            })}
          </div>

          {optionalFormulas
            .filter((expr) => expandedPlots.has(expr))
            .map((expr) => (
              <FormulaPlotCard
                key={`opt-plot-${expr}`}
                expression={expr}
                compact={compact}
                onHide={() => toggleFormulaPlot(expr)}
              />
            ))}
        </div>
      )}
    </div>
  )
}
