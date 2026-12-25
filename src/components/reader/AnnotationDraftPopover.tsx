import type { RefObject } from 'react'
import { Highlighter, Sigma, Trash2, X } from 'lucide-react'
import { COLOR_ORDER, HIGHLIGHT_COLORS } from '../../lib/storage'
import type { HighlightColor, NormalizedRect } from '../../types'
import { MathEnhancedTextarea, type MathTextareaHandle } from '../MathEnhancedTextarea'

export interface DraftAnnotationPopoverState {
  mode: 'create' | 'edit'
  existingId?: string
  quote: string
  comment: string
  color: HighlightColor
  rects: NormalizedRect[]
  textOffset?: { start: number; end: number }
  x: number
  y: number
}

interface AnnotationDraftPopoverProps {
  popover: DraftAnnotationPopoverState
  editorRef: RefObject<MathTextareaHandle | null>
  onStartDrag: (startX: number, startY: number, origX: number, origY: number) => void
  onSelectColor: (color: HighlightColor) => void
  onChangeComment: (next: string) => void
  onDelete: (id: string) => void
  onClose: () => void
  onSave: () => void
}

export function AnnotationDraftPopover({
  popover,
  editorRef,
  onStartDrag,
  onSelectColor,
  onChangeComment,
  onDelete,
  onClose,
  onSave,
}: AnnotationDraftPopoverProps) {
  return (
    <div
      style={{
        left: popover.x,
        top: Math.min(popover.y, Math.max(16, window.innerHeight - 360)),
      }}
      className="fixed z-50 max-h-[85vh] w-[360px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-950/95 p-4 shadow-2xl shadow-black/85 backdrop-blur-xl"
    >
      <div
        onMouseDown={(e) => onStartDrag(e.clientX, e.clientY, popover.x, popover.y)}
        className="flex cursor-grab items-center justify-between border-b border-slate-800 pb-2.5 select-none active:cursor-grabbing"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Highlighter
            className="h-4 w-4"
            style={{ color: HIGHLIGHT_COLORS[popover.color].swatch }}
          />
          <span>{popover.mode === 'edit' ? '编辑注释与颜色' : '添加原位高亮注释'}</span>
        </div>
        <button
          onMouseDown={(e) => e.stopPropagation()}
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-2.5 line-clamp-2 rounded-lg bg-slate-900/90 px-2.5 py-1.5 text-[11px] italic text-slate-400">
        “{popover.quote}”
      </p>

      {/* Highlight Color Swatches */}
      <div className="mt-3 flex items-center justify-between">
        <span className="text-[11px] text-slate-400">高亮颜色：</span>
        <div className="flex items-center gap-2">
          {COLOR_ORDER.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onSelectColor(c)}
              style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatch }}
              className={`h-5 w-5 rounded-full transition ${
                popover.color === c
                  ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-slate-950'
                  : 'opacity-70 hover:opacity-100'
              }`}
              title={HIGHLIGHT_COLORS[c].name}
            />
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => editorRef.current?.openFormulaModal()}
            className="inline-flex items-center gap-1 rounded-md border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/20"
            title="打开可视化 LaTeX 公式盒 (Ctrl+M)"
          >
            <Sigma className="h-3 w-3" />
            公式盒
          </button>
          <button
            type="button"
            onClick={() => editorRef.current?.openSymbolPicker()}
            className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
            title="中文/英文搜索 LaTeX 符号（也可直接敲 /）"
          >
            / 符号
          </button>
        </div>
        <span className="text-[10px] text-slate-500">支持 / 搜符号，;a 加空格快输</span>
      </div>

      <MathEnhancedTextarea
        ref={editorRef}
        autoFocus
        compact
        rows={3}
        value={popover.comment}
        onChange={onChangeComment}
        pickerPlacement="top"
        placeholder="输入注释内容（输 / 搜符号、;a 空格、Ctrl+M 公式盒，留空仅保留高亮）..."
        containerClassName="mt-2"
        className="max-h-44 w-full rounded-xl border border-slate-800 bg-slate-900 p-2.5 text-xs leading-relaxed text-white focus-within:border-indigo-500"
      />

      <div className="mt-3 flex items-center justify-between gap-2">
        {popover.mode === 'edit' && popover.existingId ? (
          <button
            type="button"
            onClick={() => onDelete(popover.existingId!)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-rose-400 hover:bg-rose-500/10"
          >
            <Trash2 className="h-3.5 w-3.5" />
            删除
          </button>
        ) : (
          <span />
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
          >
            取消
          </button>
          <button
            type="button"
            onClick={onSave}
            className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            保存注释
          </button>
        </div>
      </div>
    </div>
  )
}
