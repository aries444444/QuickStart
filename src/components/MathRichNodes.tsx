import { Node, mergeAttributes } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { LineChart, Pencil, Trash2 } from 'lucide-react'
import { renderKatexString } from '../lib/markdownMath'
import { canPlotLatex } from '../lib/mathPlot'
import { FormulaPlotCard } from './FormulaPlotCard'

export interface MathEditorCallbacks {
  onEditFormula: (pos: number, latex: string, display: boolean) => void
  onInsertPlotAfter: (pos: number, nodeSize: number, expression: string) => void
  compact?: boolean
}

function MathInlineNodeView({ node, selected, getPos, extension }: NodeViewProps) {
  const latex = String(node.attrs.latex || '')
  const html = renderKatexString(latex, false)
  const opts = extension.options as MathEditorCallbacks

  const handleOpenEdit = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const pos = typeof getPos === 'function' ? getPos() : undefined
    if (typeof pos === 'number') {
      opts.onEditFormula?.(pos, latex, false)
    }
  }

  return (
    <NodeViewWrapper
      as="span"
      contentEditable={false}
      onClick={handleOpenEdit}
      className={`qs-inline-math-chip mx-0.5 inline-flex cursor-pointer items-baseline rounded px-1 py-0.5 align-baseline transition ${
        selected
          ? 'bg-sky-500/25 ring-1 ring-sky-400/70'
          : 'hover:bg-sky-500/15 hover:ring-1 hover:ring-sky-500/35'
      }`}
      title="点击可视化编辑公式"
    >
      <span
        className="pointer-events-none"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </NodeViewWrapper>
  )
}

function MathBlockNodeView({ node, selected, getPos, deleteNode, extension }: NodeViewProps) {
  const latex = String(node.attrs.latex || '')
  const html = renderKatexString(latex, true)
  const plottable = canPlotLatex(latex)
  const opts = extension.options as MathEditorCallbacks

  const handleOpenEdit = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const pos = typeof getPos === 'function' ? getPos() : undefined
    if (typeof pos === 'number') {
      opts.onEditFormula?.(pos, latex, true)
    }
  }

  const handlePlot = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const pos = typeof getPos === 'function' ? getPos() : undefined
    if (typeof pos === 'number') {
      opts.onInsertPlotAfter?.(pos, node.nodeSize, latex)
    }
  }

  return (
    <NodeViewWrapper
      as="div"
      contentEditable={false}
      onClick={handleOpenEdit}
      className={`group relative my-2.5 cursor-pointer rounded-xl border px-4 py-2.5 transition ${
        selected
          ? 'border-sky-500/60 bg-sky-500/10'
          : 'border-zinc-800/60 bg-zinc-950/45 hover:border-zinc-700 hover:bg-zinc-900/50'
      }`}
      title="点击可视化编辑公式"
    >
      {/* Subtle hover action bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute right-2 top-1.5 z-10 flex items-center gap-1 rounded-md border border-zinc-800 bg-[#0d1016]/95 p-0.5 opacity-0 shadow-lg transition group-hover:opacity-100"
      >
        {plottable && (
          <button
            type="button"
            onClick={handlePlot}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-sky-300 transition hover:bg-sky-500/15"
            title="在下方生成可交互函数图像"
          >
            <LineChart className="h-3 w-3" />
            图像
          </button>
        )}
        <button
          type="button"
          onClick={handleOpenEdit}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
          title="编辑公式"
        >
          <Pencil className="h-2.5 w-2.5" />
          编辑
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            deleteNode()
          }}
          className="rounded p-0.5 text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-300"
          title="删除公式"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>

      <div
        className="pointer-events-none overflow-x-auto text-center"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </NodeViewWrapper>
  )
}

function PlotBlockNodeView({ node, selected, deleteNode, extension }: NodeViewProps) {
  const expression = String(node.attrs.expression || '')
  const opts = extension.options as MathEditorCallbacks

  return (
    <NodeViewWrapper
      as="div"
      contentEditable={false}
      className={`my-2.5 rounded-xl transition ${selected ? 'ring-1 ring-sky-500/60' : ''}`}
    >
      <FormulaPlotCard
        expression={expression}
        compact={Boolean(opts.compact)}
        onHide={() => deleteNode()}
      />
    </NodeViewWrapper>
  )
}

export const MathInlineExtension = Node.create<MathEditorCallbacks>({
  name: 'mathInline',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return {
      onEditFormula: () => {},
      onInsertPlotAfter: () => {},
      compact: false,
    }
  },

  addAttributes() {
    return {
      latex: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-latex') || '',
        renderHTML: (attrs) => ({ 'data-latex': attrs.latex }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-math-inline]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { 'data-math-inline': 'true' })]
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathInlineNodeView)
  },
})

export const MathBlockExtension = Node.create<MathEditorCallbacks>({
  name: 'mathBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return {
      onEditFormula: () => {},
      onInsertPlotAfter: () => {},
      compact: false,
    }
  },

  addAttributes() {
    return {
      latex: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-latex') || '',
        renderHTML: (attrs) => ({ 'data-latex': attrs.latex }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-math-block]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-math-block': 'true' })]
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathBlockNodeView)
  },
})

export const PlotBlockExtension = Node.create<MathEditorCallbacks>({
  name: 'plotBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return {
      onEditFormula: () => {},
      onInsertPlotAfter: () => {},
      compact: false,
    }
  },

  addAttributes() {
    return {
      expression: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-expression') || '',
        renderHTML: (attrs) => ({ 'data-expression': attrs.expression }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-plot-block]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-plot-block': 'true' })]
  },

  addNodeView() {
    return ReactNodeViewRenderer(PlotBlockNodeView)
  },
})
