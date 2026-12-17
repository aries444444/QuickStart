import {
  Component,
  forwardRef,
  lazy,
  Suspense,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Search, Sigma, X } from 'lucide-react'
import { hasMathExpression, renderKatexString } from '../lib/markdownMath'
import {
  findEnclosingMathSpan,
  isCursorInsideMath,
  loadRecentSymbolIds,
  MATH_SYMBOLS,
  recordRecentSymbolId,
  searchMathSymbols,
  SHORTHAND_MAP,
  type MathSymbolItem,
} from '../lib/mathSymbols'
import { MarkdownMathView } from './MarkdownMathView'

const MathFormulaModal = lazy(() =>
  import('./MathFormulaModal').then((m) => ({ default: m.MathFormulaModal })),
)

class MathWidgetErrorBoundary extends Component<
  { fallback?: ReactNode; children: ReactNode; onReset?: () => void },
  { hasError: boolean }
> {
  state = { hasError: false }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  componentDidCatch(err: unknown) {
    console.error('[QuickStart MathWidgetErrorBoundary]', err)
  }
  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-2.5 py-2 text-[11px] text-rose-200">
            公式组件加载异常，
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false })
                this.props.onReset?.()
              }}
              className="ml-1 underline hover:text-white"
            >
              点击恢复
            </button>
          </div>
        )
      )
    }
    return this.props.children
  }
}

export interface MathTextareaHandle {
  focus: () => void
  openFormulaModal: () => void
  openSymbolPicker: () => void
  insertFormat: (prefix: string, suffix?: string, placeholder?: string) => void
}

interface MathEnhancedTextareaProps {
  value: string
  onChange: (next: string) => void
  placeholder?: string
  rows?: number
  autoFocus?: boolean
  className?: string
  containerClassName?: string
  /** Show a compact live KaTeX preview strip below the textarea when math is present */
  showInlineMathPreview?: boolean
  /** Popup direction for the slash/symbol picker */
  pickerPlacement?: 'top' | 'bottom' | 'inset-top'
}

interface SlashState {
  /** Start index of the `/` character in `value`, or null when opened via toolbar button */
  triggerIndex: number | null
  query: string
}

export const MathEnhancedTextarea = forwardRef<MathTextareaHandle, MathEnhancedTextareaProps>(
  function MathEnhancedTextarea(
    {
      value,
      onChange,
      placeholder,
      rows,
      autoFocus,
      className = '',
      containerClassName = '',
      showInlineMathPreview = false,
      pickerPlacement = 'bottom',
    },
    ref,
  ) {
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    const manualSearchRef = useRef<HTMLInputElement>(null)

    const [slash, setSlash] = useState<SlashState | null>(null)
    const [highlightIdx, setHighlightIdx] = useState(0)
    const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentSymbolIds())
    const [previewCollapsed, setPreviewCollapsed] = useState(false)

    // MathLive Visual Formula Modal state
    const [formulaModal, setFormulaModal] = useState<{
      open: boolean
      initialLatex: string
      initialDisplay: boolean
      replaceRange: { start: number; end: number } | null
    }>({
      open: false,
      initialLatex: '',
      initialDisplay: false,
      replaceRange: null,
    })

    const pickerItems = useMemo(() => {
      if (!slash) return []
      const q = slash.query.trim()
      if (!q) {
        // Put recent symbols first, then default high-frequency symbols
        const recentSet = new Set(recentIds)
        const recents = recentIds
          .map((id) => MATH_SYMBOLS.find((s) => s.id === id))
          .filter((x): x is MathSymbolItem => Boolean(x))
        const rest = MATH_SYMBOLS.filter((s) => !recentSet.has(s.id))
        return [...recents, ...rest].slice(0, 14)
      }
      return searchMathSymbols(q).slice(0, 14)
    }, [slash, recentIds])

    useEffect(() => {
      setHighlightIdx(0)
    }, [slash?.query])

    const openFormulaModalFromCursor = () => {
      const el = textareaRef.current
      const selStart = el?.selectionStart ?? value.length
      const selEnd = el?.selectionEnd ?? value.length

      // 1. If cursor is already inside an existing $...$ or $$...$$, edit it visually!
      const enclosing = findEnclosingMathSpan(value, selStart)
      if (enclosing) {
        setFormulaModal({
          open: true,
          initialLatex: enclosing.latex,
          initialDisplay: enclosing.display,
          replaceRange: { start: enclosing.start, end: enclosing.end },
        })
        return
      }

      // 2. Otherwise prefill selected text (if any) and replace selection
      const selected = selEnd > selStart ? value.slice(selStart, selEnd).trim() : ''
      setFormulaModal({
        open: true,
        initialLatex: selected.replace(/^\$+|\$+$/g, ''),
        initialDisplay: false,
        replaceRange: { start: selStart, end: selEnd },
      })
    }

    const openSymbolPickerManual = () => {
      setSlash({ triggerIndex: null, query: '' })
      setTimeout(() => manualSearchRef.current?.focus(), 0)
    }

    const insertFormat = (prefix: string, suffix = '', fallback = '') => {
      const el = textareaRef.current
      if (!el) {
        onChange(`${value}${prefix}${fallback}${suffix}`)
        return
      }
      const start = el.selectionStart
      const end = el.selectionEnd
      const selected = value.slice(start, end) || fallback
      const next = value.slice(0, start) + prefix + selected + suffix + value.slice(end)
      onChange(next)
      setTimeout(() => {
        el.focus()
        const cursorStart = start + prefix.length
        el.setSelectionRange(cursorStart, cursorStart + selected.length)
      }, 0)
    }

    useImperativeHandle(ref, () => ({
      focus: () => textareaRef.current?.focus(),
      openFormulaModal: openFormulaModalFromCursor,
      openSymbolPicker: openSymbolPickerManual,
      insertFormat,
    }))

    const applySymbolSelection = (item: MathSymbolItem) => {
      const el = textareaRef.current
      const cursor = el?.selectionStart ?? value.length
      const start = slash?.triggerIndex !== null && slash?.triggerIndex !== undefined
        ? slash.triggerIndex
        : cursor
      const end = cursor

      const insideMath = isCursorInsideMath(value, start)
      const wrapped = insideMath
        ? item.latex
        : item.display
          ? `\n$$\n${item.latex}\n$$\n`
          : `$${item.latex}$`

      const next = value.slice(0, start) + wrapped + value.slice(end)
      onChange(next)
      recordRecentSymbolId(item.id)
      setRecentIds(loadRecentSymbolIds())
      setSlash(null)

      setTimeout(() => {
        if (!el) return
        el.focus()
        const nextPos = start + wrapped.length
        el.setSelectionRange(nextPos, nextPos)
      }, 0)
    }

    const handleFormulaConfirm = (latex: string, display: boolean, withPlot = false) => {
      const el = textareaRef.current
      const range = formulaModal.replaceRange ?? {
        start: el?.selectionStart ?? value.length,
        end: el?.selectionEnd ?? value.length,
      }
      const formulaBlock = display ? `\n$$\n${latex}\n$$\n` : `$${latex}$`
      const wrapped = withPlot ? `${formulaBlock}\n\`\`\`plot\n${latex}\n\`\`\`\n` : formulaBlock
      const next = value.slice(0, range.start) + wrapped + value.slice(range.end)
      onChange(next)
      setFormulaModal((prev) => ({ ...prev, open: false }))

      requestAnimationFrame(() => {
        const target = textareaRef.current
        if (!target) return
        target.focus()
        const nextPos = range.start + wrapped.length
        target.setSelectionRange(nextPos, nextPos)
      })
    }

    const detectSlashTrigger = (text: string, cursor: number) => {
      // Look backward up to 24 chars on the current line for a `/` trigger
      const lineStart = text.lastIndexOf('\n', cursor - 1) + 1
      const beforeCursor = text.slice(lineStart, cursor)
      // Match `/` at line start or preceded by whitespace/punctuation (avoid http:// or paths)
      const match = beforeCursor.match(/(?:^|[\s(（【,，;；])(\/([^\s/]{0,20}))$/)
      if (match) {
        const slashToken = match[1]
        const query = match[2] || ''
        const triggerIndex = cursor - slashToken.length
        setSlash({ triggerIndex, query })
      } else {
        setSlash((curr) => (curr && curr.triggerIndex !== null ? null : curr))
      }
    }

    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const nextVal = e.target.value
      const cursor = e.target.selectionStart
      onChange(nextVal)
      detectSlashTrigger(nextVal, cursor)
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      // Ctrl+M / Cmd+M opens the visual WYSIWYG MathLive formula editor
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
        e.preventDefault()
        setSlash(null)
        openFormulaModalFromCursor()
        return
      }

      // Keyboard navigation when slash popup is open
      if (slash && slash.triggerIndex !== null) {
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          setHighlightIdx((i) => (pickerItems.length > 0 ? (i + 1) % pickerItems.length : 0))
          return
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault()
          setHighlightIdx((i) =>
            pickerItems.length > 0 ? (i - 1 + pickerItems.length) % pickerItems.length : 0,
          )
          return
        }
        if ((e.key === 'Enter' || e.key === 'Tab') && pickerItems[highlightIdx]) {
          e.preventDefault()
          applySymbolSelection(pickerItems[highlightIdx])
          return
        }
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          setSlash(null)
          return
        }
      }

      // Auto-shorthand replacement: `;code` + Space -> crisp LaTeX symbol
      if (e.key === ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const el = textareaRef.current
        if (!el) return
        const cursor = el.selectionStart
        if (cursor === el.selectionEnd) {
          const lineStart = value.lastIndexOf('\n', cursor - 1) + 1
          const before = value.slice(lineStart, cursor)
          const match = before.match(/(;[A-Za-z<>=\-.!~+]+)$/)
          if (match) {
            const token = match[1]
            const replacementLatex = SHORTHAND_MAP[token]
            if (replacementLatex) {
              e.preventDefault()
              const tokenStart = cursor - token.length
              const insideMath = isCursorInsideMath(value, tokenStart)
              const inserted = insideMath ? `${replacementLatex} ` : `$${replacementLatex}$ `
              const next = value.slice(0, tokenStart) + inserted + value.slice(cursor)
              onChange(next)
              setSlash(null)
              setTimeout(() => {
                el.focus()
                const pos = tokenStart + inserted.length
                el.setSelectionRange(pos, pos)
              }, 0)
              return
            }
          }
        }
      }
    }

    const showPreviewStrip = showInlineMathPreview && hasMathExpression(value)

    return (
      <div className={`relative flex flex-col ${containerClassName}`}>
        <textarea
          ref={textareaRef}
          autoFocus={autoFocus}
          rows={rows}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onClick={(e) => detectSlashTrigger(value, e.currentTarget.selectionStart)}
          placeholder={placeholder}
          className={className}
        />

        {/* Slash / Symbol Fuzzy-Search Floating Picker */}
        {slash && (
          <div
            className={`absolute left-3 right-3 z-40 max-w-md overflow-hidden rounded-xl border border-zinc-700/90 bg-[#12161f]/98 shadow-2xl shadow-black/80 backdrop-blur-xl ${
              pickerPlacement === 'top'
                ? 'bottom-full mb-1.5'
                : pickerPlacement === 'inset-top'
                  ? 'top-2'
                  : 'top-full mt-1.5'
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-zinc-800 bg-[#0d1016] px-2.5 py-2">
              {slash.triggerIndex === null ? (
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-zinc-500" />
                  <input
                    ref={manualSearchRef}
                    value={slash.query}
                    onChange={(e) => setSlash({ triggerIndex: null, query: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault()
                        setHighlightIdx((i) =>
                          pickerItems.length > 0 ? (i + 1) % pickerItems.length : 0,
                        )
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault()
                        setHighlightIdx((i) =>
                          pickerItems.length > 0
                            ? (i - 1 + pickerItems.length) % pickerItems.length
                            : 0,
                        )
                      } else if (e.key === 'Enter' && pickerItems[highlightIdx]) {
                        e.preventDefault()
                        applySymbolSelection(pickerItems[highlightIdx])
                      } else if (e.key === 'Escape') {
                        e.preventDefault()
                        setSlash(null)
                        textareaRef.current?.focus()
                      }
                    }}
                    placeholder="中文 / 拼音 / 英文搜符号（如：积分、极限、属于、alpha）..."
                    className="w-full rounded-md border border-zinc-800 bg-zinc-950 py-1 pl-6 pr-2 text-[11px] text-zinc-100 placeholder-zinc-500 outline-none focus:border-zinc-600"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <Sigma className="h-3 w-3 text-zinc-400" />
                  <span>
                    符号搜索
                    {slash.query ? (
                      <strong className="ml-1 text-zinc-100">/{slash.query}</strong>
                    ) : (
                      <span className="ml-1 text-zinc-500">输入中文或英文筛选</span>
                    )}
                  </span>
                </div>
              )}

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setSlash(null)
                    openFormulaModalFromCursor()
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-300 hover:bg-sky-500/20"
                  title="打开可视化公式盒 (Ctrl+M)"
                >
                  <Sigma className="h-3 w-3" />
                  可视化公式盒
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setSlash(null)}
                  className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="max-h-56 divide-y divide-zinc-800/50 overflow-y-auto p-1">
              {pickerItems.length === 0 ? (
                <div className="px-3 py-4 text-center text-[11px] text-zinc-500">
                  未找到匹配符号，可点右上角「可视化公式盒」自由编辑
                </div>
              ) : (
                pickerItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setHighlightIdx(idx)}
                    onClick={() => applySymbolSelection(item)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      idx === highlightIdx
                        ? 'bg-zinc-800/90 text-white'
                        : 'text-zinc-300 hover:bg-zinc-900'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex min-w-[44px] items-center justify-center rounded bg-zinc-950/90 px-1.5 py-0.5 text-sm text-zinc-100"
                        dangerouslySetInnerHTML={{ __html: renderKatexString(item.latex, false) }}
                      />
                      <span className="truncate font-medium">{item.label}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 text-[10px] text-zinc-500">
                      {item.shorthand && (
                        <kbd className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-zinc-400">
                          {item.shorthand}
                        </kbd>
                      )}
                      <span className="hidden font-mono sm:inline">{item.category}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Compact Live KaTeX Preview Strip (for annotations & compact editors) */}
        {showPreviewStrip && (
          <div className="mt-2 flex max-h-[45%] shrink-0 flex-col overflow-hidden rounded-lg border border-zinc-800/90 bg-zinc-950/85">
            <div className="flex shrink-0 items-center justify-between border-b border-zinc-800/70 px-2.5 py-1">
              <span className="text-[10px] font-medium text-zinc-500">LaTeX 实时预览</span>
              <button
                type="button"
                onClick={() => setPreviewCollapsed((v) => !v)}
                className="text-[10px] text-zinc-400 transition hover:text-zinc-200"
              >
                {previewCollapsed ? '展开' : '收起'}
              </button>
            </div>
            {!previewCollapsed && (
              <div className="max-h-44 overflow-y-auto px-2.5 py-2">
                <MathWidgetErrorBoundary>
                  <MarkdownMathView content={value} compact />
                </MathWidgetErrorBoundary>
              </div>
            )}
          </div>
        )}

        {/* Visual WYSIWYG MathLive Equation Modal (lazy-loaded on demand) */}
        {formulaModal.open && (
          <MathWidgetErrorBoundary
            onReset={() => setFormulaModal((prev) => ({ ...prev, open: false }))}
            fallback={null}
          >
            <Suspense fallback={null}>
              <MathFormulaModal
                open={formulaModal.open}
                initialLatex={formulaModal.initialLatex}
                initialDisplay={formulaModal.initialDisplay}
                onConfirm={handleFormulaConfirm}
                onClose={() => {
                  setFormulaModal((prev) => ({ ...prev, open: false }))
                  requestAnimationFrame(() => {
                    textareaRef.current?.focus()
                  })
                }}
              />
            </Suspense>
          </MathWidgetErrorBoundary>
        )}
      </div>
    )
  },
)
