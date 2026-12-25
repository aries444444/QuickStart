import { useState } from 'react'
import { AlertCircle, Check, ChevronDown, ChevronRight, Loader2, Wrench } from 'lucide-react'
import type { AgentMessage, AgentTraceEvent } from '../../api/agentClient'
import { resolveCitationToDocPage } from '../../lib/agentTools'
import { renderMarkdownWithMath } from '../../lib/markdownMath'
import type { DocumentItem } from '../../types'

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

/**
 * Turns inline [DocTitle · P12] citations in rendered HTML (outside HTML tags)
 * into clickable jump-to-page buttons.
 */
export function decorateClickableCitations(
  html: string,
  documents: DocumentItem[],
  folderId?: string,
): string {
  if (!html || documents.length === 0) return html
  const parts = html.split(/(<[^>]+>)/g)
  let inCode = false
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i]
    if (seg.startsWith('<')) {
      if (/^<(?:code|pre)\b/i.test(seg)) inCode = true
      else if (/^<\/(?:code|pre)>/i.test(seg)) inCode = false
      continue
    }
    if (inCode || !seg.includes('[')) continue
    parts[i] = seg.replace(/\[([^[\]]{2,80}\s*[·•,]\s*[Pp]\.?\d+)\]/g, (full, inner: string) => {
      const target = resolveCitationToDocPage(inner, documents, folderId)
      if (!target) return full
      return `<button type="button" data-cite-doc="${escapeAttr(target.docId)}" data-cite-page="${target.pageNumber}" class="inline-flex items-center rounded border border-blue-500/30 bg-blue-500/10 px-1.5 py-0 text-[11px] font-medium text-blue-300 hover:bg-blue-500/20 hover:text-blue-200 transition-colors align-baseline mx-0.5 cursor-pointer" title="跳转到 ${escapeAttr(target.docTitle)} 第 ${target.pageNumber} 页">${inner}</button>`
    })
  }
  return parts.join('')
}

export function CompactCheckpointCard({
  msg,
  documents,
  folderId,
  onJumpToPage,
}: {
  msg: AgentMessage
  documents: DocumentItem[]
  folderId?: string
  onJumpToPage?: (docId: string, pageNumber: number) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const meta = msg.compactMeta
  const savedPct =
    meta && meta.beforeTokens > 0
      ? Math.max(0, Math.round(((meta.beforeTokens - meta.afterTokens) / meta.beforeTokens) * 100))
      : null

  return (
    <div className="py-1">
      <div className="flex items-center gap-2">
        <div className="h-px flex-1 bg-zinc-800/90" />
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900/70 px-2.5 py-0.5 text-[10.5px] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200 transition-colors"
        >
          <span>
            上下文已压缩
            {meta
              ? `（${meta.compactedCount} 条 → 摘要${savedPct !== null && savedPct > 0 ? `，约省 ${savedPct}%` : ''}）`
              : ''}
          </span>
          {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </button>
        <div className="h-px flex-1 bg-zinc-800/90" />
      </div>

      {expanded && (
        <div className="mt-2 rounded-xl border border-zinc-800/80 bg-zinc-900/40 px-3 py-2.5 text-[12px] leading-relaxed text-zinc-300">
          <div
            className="qs-markdown-preview space-y-1.5 break-words"
            onClick={(e) => {
              const btn = (e.target as HTMLElement | null)?.closest(
                '[data-cite-doc]',
              ) as HTMLElement | null
              if (!btn || !onJumpToPage) return
              const docId = btn.getAttribute('data-cite-doc')
              const page = Number(btn.getAttribute('data-cite-page') || '1')
              if (docId) onJumpToPage(docId, page)
            }}
            dangerouslySetInnerHTML={{
              __html: decorateClickableCitations(
                renderMarkdownWithMath(msg.content),
                documents,
                folderId,
              ),
            }}
          />
        </div>
      )}
    </div>
  )
}

export function CompactTracePill({
  trace,
  streaming,
}: {
  trace: AgentTraceEvent[]
  streaming?: boolean
}) {
  const [expanded, setExpanded] = useState(false)

  const resultIds = new Set(trace.filter((t) => t.kind === 'tool_result').map((t) => t.id))
  const visible = trace.filter(
    (t) => t.kind !== 'route' && !(t.kind === 'tool_call' && resultIds.has(t.id)),
  )
  if (!visible.length) return null

  const toolResults = visible.filter((t) => t.kind === 'tool_result')
  const running = visible.find((t) => t.status === 'running')

  const label =
    streaming && running
      ? running.title
      : toolResults.length === 1
        ? toolResults[0].title
        : toolResults.length > 1
          ? `已检索 ${toolResults.length} 项资料`
          : '过程'

  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors"
      >
        {streaming && running && <Loader2 className="h-3 w-3 animate-spin text-zinc-400" />}
        <span className="truncate max-w-[290px]">{label}</span>
        {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
      </button>

      {expanded && (
        <div className="mt-1.5 rounded-lg border border-zinc-800/80 bg-zinc-900/40 px-2.5 py-2 space-y-1.5 text-[11px] text-zinc-400">
          {visible.map((item, idx) => (
            <div key={`${item.id}-${idx}`} className="flex items-start gap-1.5">
              <span className="mt-0.5 shrink-0">
                {item.kind === 'tool_call' || item.kind === 'tool_result' ? (
                  <Wrench className="h-3 w-3 text-zinc-500" />
                ) : item.status === 'error' ? (
                  <AlertCircle className="h-3 w-3 text-rose-400" />
                ) : (
                  <Check className="h-3 w-3 text-zinc-500" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-zinc-300">{item.title}</div>
                {item.detail && (
                  <div className="mt-0.5 text-[10.5px] text-zinc-500 whitespace-pre-wrap break-words max-h-24 overflow-y-auto">
                    {item.detail}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
