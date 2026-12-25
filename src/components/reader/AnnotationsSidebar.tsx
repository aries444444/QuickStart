import { Download, Edit2, Plus, Trash2 } from 'lucide-react'
import { COLOR_ORDER, HIGHLIGHT_COLORS } from '../../lib/storage'
import type { DocumentAnnotation, HighlightColor } from '../../types'
import { MarkdownMathView } from '../MarkdownMathView'

interface AnnotationsSidebarProps {
  pageNumber: number
  annotations: DocumentAnnotation[]
  sidebarAnnotations: DocumentAnnotation[]
  sidebarScope: 'all' | 'page'
  colorFilter: HighlightColor | 'all'
  onChangeScope: (scope: 'all' | 'page') => void
  onChangeColorFilter: (color: HighlightColor | 'all') => void
  onQuickCreate: (x: number, y: number) => void
  onExportAnnotations: () => void
  onJumpToAnnotation: (ann: DocumentAnnotation) => void
  onUpdateColorDirect: (id: string, color: HighlightColor) => void
  onOpenEdit: (ann: DocumentAnnotation, x: number, y: number) => void
  onDeleteAnnotation: (id: string) => void
}

export function AnnotationsSidebar({
  pageNumber,
  annotations,
  sidebarAnnotations,
  sidebarScope,
  colorFilter,
  onChangeScope,
  onChangeColorFilter,
  onQuickCreate,
  onExportAnnotations,
  onJumpToAnnotation,
  onUpdateColorDirect,
  onOpenEdit,
  onDeleteAnnotation,
}: AnnotationsSidebarProps) {
  return (
    <aside className="flex w-64 shrink-0 flex-col border-l border-slate-800/80 bg-slate-950/90 xl:w-72 2xl:w-80">
      <div className="space-y-2.5 border-b border-slate-800/80 p-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold tracking-wide text-white">
            页面注释 ({annotations.length})
          </h2>
          <div className="flex items-center gap-1">
            <button
              onClick={(e) => onQuickCreate(e.clientX - 180, e.clientY + 12)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 hover:border-slate-700 hover:text-white"
              title="直接记录一条当前页笔记"
            >
              <Plus className="h-3 w-3" />
              记一笔
            </button>
            <button
              disabled={annotations.length === 0}
              onClick={onExportAnnotations}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 hover:text-white disabled:opacity-35"
              title="导出注释为 Markdown（源文件始终不修改）"
            >
              <Download className="h-3 w-3" />
              导出
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[11px]">
            <button
              onClick={() => onChangeScope('all')}
              className={`rounded-md px-2 py-0.5 transition ${
                sidebarScope === 'all' ? 'bg-slate-700 text-white' : 'text-slate-400'
              }`}
            >
              全部
            </button>
            <button
              onClick={() => onChangeScope('page')}
              className={`rounded-md px-2 py-0.5 transition ${
                sidebarScope === 'page' ? 'bg-slate-700 text-white' : 'text-slate-400'
              }`}
            >
              第 {pageNumber} 页
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => onChangeColorFilter('all')}
              className={`rounded px-1.5 py-0.5 text-[10px] ${
                colorFilter === 'all'
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              全色
            </button>
            {COLOR_ORDER.map((c) => (
              <button
                key={c}
                onClick={() => onChangeColorFilter(colorFilter === c ? 'all' : c)}
                style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatch }}
                className={`h-3 w-3 rounded-full transition ${
                  colorFilter === c ? 'scale-125 ring-2 ring-white' : 'opacity-65 hover:opacity-100'
                }`}
                title={`按${HIGHLIGHT_COLORS[c].name}筛选`}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {sidebarAnnotations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800/90 p-6 text-center text-xs text-zinc-500">
            暂无注释
          </div>
        ) : (
          sidebarAnnotations.map((ann) => {
            const palette = HIGHLIGHT_COLORS[ann.color]
            return (
              <div
                key={ann.id}
                onClick={() => onJumpToAnnotation(ann)}
                style={{ borderLeftColor: palette.swatch }}
                className="group cursor-pointer rounded-xl border border-slate-800/90 border-l-[3px] bg-slate-900/60 p-3 transition hover:border-slate-700 hover:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-400">
                    第 {ann.pageNumber} 页
                  </span>
                  <div
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {COLOR_ORDER.map((c) => (
                      <button
                        key={c}
                        onClick={() => onUpdateColorDirect(ann.id, c)}
                        style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatch }}
                        className={`h-3 w-3 rounded-full transition ${
                          ann.color === c
                            ? 'scale-110 ring-1 ring-white'
                            : 'opacity-40 hover:opacity-100'
                        }`}
                        title={`改为${HIGHLIGHT_COLORS[c].name}`}
                      />
                    ))}
                    <button
                      onClick={(e) => onOpenEdit(ann, e.clientX - 160, e.clientY)}
                      className="ml-1 rounded p-0.5 text-slate-500 hover:text-slate-100"
                      title="编辑注释内容"
                    >
                      <Edit2 className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => onDeleteAnnotation(ann.id)}
                      className="rounded p-0.5 text-slate-500 hover:text-rose-400"
                      title="删除注释"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <p className="mt-2 line-clamp-2 rounded bg-slate-950/70 px-2 py-1 text-[11px] italic text-slate-400">
                  “{ann.quote}”
                </p>

                {ann.comment && (
                  <MarkdownMathView
                    content={ann.comment}
                    compact
                    className="mt-2 text-slate-100"
                  />
                )}
              </div>
            )
          })
        )}
      </div>
    </aside>
  )
}
