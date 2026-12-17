import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MathfieldElement } from 'mathlive'
import { Check, CornerDownLeft, LineChart, Sigma, X } from 'lucide-react'
import { renderKatexString } from '../lib/markdownMath'
import { canPlotLatex } from '../lib/mathPlot'
import {
  MATH_SYMBOL_CATEGORIES,
  MATH_SYMBOLS,
  type MathSymbolCategory,
} from '../lib/mathSymbols'
import { FormulaPlotCard } from './FormulaPlotCard'

// Use Vite-bundled fonts from mathlive/fonts.css and disable audio beeps
MathfieldElement.fontsDirectory = null
MathfieldElement.soundsDirectory = null

export interface MathFormulaModalProps {
  open: boolean
  initialLatex?: string
  initialDisplay?: boolean
  onConfirm: (latex: string, display: boolean, withPlot?: boolean) => void
  onClose: () => void
}

export function MathFormulaModal({
  open,
  initialLatex = '',
  initialDisplay = false,
  onConfirm,
  onClose,
}: MathFormulaModalProps) {
  const [latex, setLatex] = useState(initialLatex)
  const [displayMode, setDisplayMode] = useState(initialDisplay)
  const [activeCategory, setActiveCategory] = useState<MathSymbolCategory>('常用结构')
  const [showRawLatex, setShowRawLatex] = useState(false)
  const [showPlot, setShowPlot] = useState(false)

  const plottable = useMemo(() => canPlotLatex(latex), [latex])

  const mountRef = useRef<HTMLDivElement>(null)
  const mfRef = useRef<MathfieldElement | null>(null)
  const displayModeRef = useRef(displayMode)
  const onConfirmRef = useRef(onConfirm)
  const onCloseRef = useRef(onClose)

  displayModeRef.current = displayMode
  onConfirmRef.current = onConfirm
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    setLatex(initialLatex)
    setDisplayMode(initialDisplay)
  }, [open, initialLatex, initialDisplay])

  // Mount MathLive <math-field> cleanly when modal opens
  useEffect(() => {
    if (!open || !mountRef.current) return
    const container = mountRef.current
    container.innerHTML = ''

    const mf = new MathfieldElement()
    mf.value = initialLatex
    mf.mathVirtualKeyboardPolicy = 'manual'
    mf.smartFence = true
    mf.smartSuperscript = true
    mf.className = 'qs-mathfield'

    const handleInput = () => {
      setLatex(mf.value)
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onCloseRef.current()
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
        if (mf.value.trim()) {
          e.preventDefault()
          e.stopPropagation()
          onConfirmRef.current(mf.value.trim(), displayModeRef.current)
        }
      }
    }

    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onCloseRef.current()
      }
    }

    mf.addEventListener('input', handleInput)
    mf.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keydown', handleWindowKeyDown, true)
    container.appendChild(mf)
    try {
      mf.menuItems = []
    } catch {
      // Ignore if MathfieldElement upgrades asynchronously
    }
    mfRef.current = mf

    // Focus visual mathfield immediately
    requestAnimationFrame(() => {
      mf.focus()
    })

    return () => {
      window.removeEventListener('keydown', handleWindowKeyDown, true)
      mf.removeEventListener('input', handleInput)
      mf.removeEventListener('keydown', handleKeyDown)
      try {
        mf.blur()
      } catch {
        // ignore blur errors
      }
      try {
        const vkb = (window as unknown as { mathVirtualKeyboard?: { hide?: () => void } })
          .mathVirtualKeyboard
        vkb?.hide?.()
      } catch {
        // ignore virtual keyboard errors
      }
      if (document.body.style.overflow === 'hidden') {
        document.body.style.overflow = ''
      }
      mfRef.current = null
      container.innerHTML = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const categoryItems = useMemo(
    () => MATH_SYMBOLS.filter((item) => item.category === activeCategory),
    [activeCategory],
  )

  const handleInsertChip = (chipLatex: string) => {
    const mf = mfRef.current
    if (!mf) return
    mf.focus()
    mf.insert(chipLatex, { insertionMode: 'replaceSelection', selectionMode: 'placeholder' })
    setLatex(mf.value)
  }

  const handleRawLatexChange = (next: string) => {
    setLatex(next)
    if (mfRef.current && mfRef.current.value !== next) {
      mfRef.current.value = next
    }
  }

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-700/90 bg-[#11141b] shadow-2xl shadow-black/80"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 bg-[#0d1016] px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-500/15 text-sky-300">
              <Sigma className="h-3.5 w-3.5" />
            </div>
            <span className="text-xs font-semibold text-zinc-100">可视化 LaTeX 公式编辑器</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPlot((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                showPlot
                  ? 'border-sky-500/45 bg-sky-500/15 text-sky-300'
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
              }`}
              title="可选开启函数 / 极坐标 / 定积分图像预览"
            >
              <LineChart className="h-3.5 w-3.5" />
              图像预览
            </button>

            <div className="flex rounded-md border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setDisplayMode(false)}
                className={`rounded px-2 py-0.5 font-medium transition ${
                  !displayMode ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                行内 $...$
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode(true)}
                className={`rounded px-2 py-0.5 font-medium transition ${
                  displayMode ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                居中块级 $$...$$
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="min-h-0 flex-1 overflow-y-auto">
        {/* Visual WYSIWYG MathLive Field */}
        <div className="space-y-2.5 p-4">
          <div
            ref={mountRef}
            className="min-h-[84px] rounded-xl border border-zinc-700/80 bg-[#0a0c10] px-4 py-3 transition focus-within:border-sky-500/70"
          />

          {/* Compact keyboard hint bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                <kbd className="rounded bg-zinc-900 px-1 py-0.5 font-mono text-zinc-300">/</kbd>{' '}
                分数
              </span>
              <span>
                <kbd className="rounded bg-zinc-900 px-1 py-0.5 font-mono text-zinc-300">^</kbd>{' '}
                上标
              </span>
              <span>
                <kbd className="rounded bg-zinc-900 px-1 py-0.5 font-mono text-zinc-300">_</kbd>{' '}
                下标
              </span>
              <span>
                <kbd className="rounded bg-zinc-900 px-1 py-0.5 font-mono text-zinc-300">
                  sqrt
                </kbd>{' '}
                根号
              </span>
              <span>方向键在空位间移动</span>
            </div>

            <button
              type="button"
              onClick={() => setShowRawLatex((v) => !v)}
              className="text-[11px] text-zinc-400 hover:text-zinc-200"
            >
              {showRawLatex ? '隐藏 LaTeX 源码' : '查看 / 编辑源码'}
            </button>
          </div>

          {showRawLatex && (
            <input
              value={latex}
              onChange={(e) => handleRawLatexChange(e.target.value)}
              placeholder="LaTeX 源码"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 font-mono text-xs text-sky-200 placeholder-zinc-600 outline-none focus:border-zinc-600"
            />
          )}

          {showPlot && (
            <FormulaPlotCard
              expression={latex}
              compact
              onHide={() => setShowPlot(false)}
            />
          )}
        </div>

        {/* Categorized Quick-Insert Symbol Strip (rendered with KaTeX!) */}
        <div className="border-t border-zinc-800/80 bg-[#0e1117] px-4 py-3">
          <div className="mb-2.5 flex flex-wrap items-center gap-1">
            {MATH_SYMBOL_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  activeCategory === cat
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid max-h-40 grid-cols-3 gap-1.5 overflow-y-auto sm:grid-cols-4">
            {categoryItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleInsertChip(item.latex)}
                className="flex flex-col items-center justify-center gap-1 rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-2 py-2 text-zinc-100 transition hover:border-zinc-600 hover:bg-zinc-900"
                title={`${item.label} (${item.latex})`}
              >
                <span
                  className="pointer-events-none max-w-full overflow-hidden text-sm"
                  dangerouslySetInnerHTML={{ __html: renderKatexString(item.latex, false) }}
                />
                <span className="truncate text-[10px] text-zinc-500">{item.label}</span>
              </button>
            ))}
          </div>
        </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-zinc-800 bg-[#0d1016] px-4 py-2.5">
          <span className="text-[11px] text-zinc-500">
            按 <kbd className="rounded bg-zinc-900 px-1 py-0.5 font-mono text-zinc-300">Enter</kbd>{' '}
            直接插入标准 LaTeX
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
            >
              取消
            </button>
            {plottable && (
              <button
                type="button"
                disabled={!latex.trim()}
                onClick={() => onConfirm(latex.trim(), true, true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-35"
                title="同时插入标准 LaTeX 公式和交互式函数图像"
              >
                <LineChart className="h-3.5 w-3.5" />
                插入公式 + 图像
              </button>
            )}
            <button
              type="button"
              disabled={!latex.trim()}
              onClick={() => onConfirm(latex.trim(), displayMode, false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-35"
            >
              <Check className="h-3.5 w-3.5" />
              插入公式
              <CornerDownLeft className="h-3 w-3 opacity-60" />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
