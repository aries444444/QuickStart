import {
  Component,
  forwardRef,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import Placeholder from '@tiptap/extension-placeholder'
import TaskItem from '@tiptap/extension-task-item'
import TaskList from '@tiptap/extension-task-list'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Search, Sigma, X } from 'lucide-react'
import { renderKatexString } from '../lib/markdownMath'
import {
  loadRecentSymbolIds,
  MATH_SYMBOLS,
  recordRecentSymbolId,
  searchMathSymbols,
  SHORTHAND_MAP,
  type MathSymbolItem,
} from '../lib/mathSymbols'
import { markdownToTiptapDoc, tiptapDocToMarkdown } from '../lib/richMarkdown'
import {
  MathBlockExtension,
  MathInlineExtension,
  PlotBlockExtension,
} from './MathRichNodes'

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
  compact?: boolean
  className?: string
  containerClassName?: string
  /** Kept for backwards compatibility; formulas now render inline WYSIWYG directly */
  showInlineMathPreview?: boolean
  /** Popup direction for the slash/symbol picker */
  pickerPlacement?: 'top' | 'bottom' | 'inset-top'
}

interface SlashState {
  /** ProseMirror document position of the `/` character, or null when opened via toolbar button */
  triggerFrom: number | null
  query: string
}

interface FormulaModalState {
  open: boolean
  initialLatex: string
  initialDisplay: boolean
  /** When clicking an existing rendered math node, stores its ProseMirror position & kind */
  editingNode: { pos: number; display: boolean } | null
  /** Saved text selection range when inserting a new formula */
  insertRange: { from: number; to: number } | null
}

export const MathEnhancedTextarea = forwardRef<MathTextareaHandle, MathEnhancedTextareaProps>(
  function MathEnhancedTextarea(
    {
      value,
      onChange,
      placeholder = '输入内容（支持 / 搜符号、;a 空格、Ctrl+M 公式盒）',
      rows,
      autoFocus = false,
      compact = false,
      className = '',
      containerClassName = '',
      pickerPlacement = 'bottom',
    },
    ref,
  ) {
    const manualSearchRef = useRef<HTMLInputElement>(null)
    const lastEmittedRef = useRef<string>(value)
    const onChangeRef = useRef(onChange)
    onChangeRef.current = onChange

    const [slash, setSlash] = useState<SlashState | null>(null)
    const [highlightIdx, setHighlightIdx] = useState(0)
    const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentSymbolIds())

    const [formulaModal, setFormulaModal] = useState<FormulaModalState>({
      open: false,
      initialLatex: '',
      initialDisplay: false,
      editingNode: null,
      insertRange: null,
    })

    const pickerItems = useMemo(() => {
      if (!slash) return []
      const q = slash.query.trim()
      if (!q) {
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

    // Stable refs for ProseMirror keyboard & node callbacks
    const slashRef = useRef(slash)
    slashRef.current = slash
    const pickerItemsRef = useRef(pickerItems)
    pickerItemsRef.current = pickerItems
    const highlightIdxRef = useRef(highlightIdx)
    highlightIdxRef.current = highlightIdx

    const openEditExistingFormulaRef = useRef<(pos: number, latex: string, display: boolean) => void>(
      () => {},
    )
    const insertPlotAfterNodeRef = useRef<(pos: number, nodeSize: number, expr: string) => void>(
      () => {},
    )
    const openNewFormulaModalRef = useRef<() => void>(() => {})
    const applySymbolRef = useRef<(item: MathSymbolItem) => void>(() => {})

    const extensions = useMemo(
      () => [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
        }),
        TaskList,
        TaskItem.configure({ nested: true }),
        Placeholder.configure({
          placeholder,
          emptyEditorClass: 'is-editor-empty',
        }),
        MathInlineExtension.configure({
          compact,
          onEditFormula: (pos, latex, display) =>
            openEditExistingFormulaRef.current(pos, latex, display),
          onInsertPlotAfter: (pos, nodeSize, expr) =>
            insertPlotAfterNodeRef.current(pos, nodeSize, expr),
        }),
        MathBlockExtension.configure({
          compact,
          onEditFormula: (pos, latex, display) =>
            openEditExistingFormulaRef.current(pos, latex, display),
          onInsertPlotAfter: (pos, nodeSize, expr) =>
            insertPlotAfterNodeRef.current(pos, nodeSize, expr),
        }),
        PlotBlockExtension.configure({
          compact,
          onEditFormula: () => {},
          onInsertPlotAfter: () => {},
        }),
      ],
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [compact],
    )

    const detectSlashFromEditor = useCallback(
      (ed: ReturnType<typeof useEditor>) => {
        if (!ed) return
        const { from, empty } = ed.state.selection
        if (!empty) {
          setSlash((curr) => (curr && curr.triggerFrom !== null ? null : curr))
          return
        }
        const $from = ed.state.doc.resolve(from)
        if (!$from.parent.isTextblock) {
          setSlash((curr) => (curr && curr.triggerFrom !== null ? null : curr))
          return
        }
        const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\0', '\0')
        const match = textBefore.match(/(?:^|[\s(（【,，;；])(\/([^\s/\0]{0,20}))$/)
        if (match) {
          const slashToken = match[1]
          const query = match[2] || ''
          setSlash({ triggerFrom: from - slashToken.length, query })
        } else {
          setSlash((curr) => (curr && curr.triggerFrom !== null ? null : curr))
        }
      },
      [],
    )

    const editor = useEditor({
      extensions,
      content: markdownToTiptapDoc(value),
      autofocus: autoFocus ? 'end' : false,
      editorProps: {
        attributes: {
          class: `qs-rich-prosemirror outline-none ${compact ? 'qs-rich-compact' : ''}`,
        },
        handleKeyDown: (view, event) => {
          // 1. Ctrl+M / Cmd+M -> Open visual WYSIWYG formula modal
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'm') {
            event.preventDefault()
            setSlash(null)
            openNewFormulaModalRef.current()
            return true
          }

          // 2. Navigate slash symbol popup via keyboard
          const curSlash = slashRef.current
          if (curSlash && curSlash.triggerFrom !== null) {
            const items = pickerItemsRef.current
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setHighlightIdx((i) => (items.length > 0 ? (i + 1) % items.length : 0))
              return true
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault()
              setHighlightIdx((i) =>
                items.length > 0 ? (i - 1 + items.length) % items.length : 0,
              )
              return true
            }
            if ((event.key === 'Enter' || event.key === 'Tab') && items[highlightIdxRef.current]) {
              event.preventDefault()
              applySymbolRef.current(items[highlightIdxRef.current])
              return true
            }
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              setSlash(null)
              return true
            }
          }

          // 3. Auto-shorthand `;code` + Space -> renders inline KaTeX formula immediately!
          if (event.key === ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
            const { from, empty } = view.state.selection
            if (empty) {
              const $from = view.state.doc.resolve(from)
              if ($from.parent.isTextblock) {
                const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\0', '\0')
                const match = textBefore.match(/(;[A-Za-z<>=\-.!~+]+)$/)
                if (match) {
                  const token = match[1]
                  const replacementLatex = SHORTHAND_MAP[token]
                  if (replacementLatex) {
                    event.preventDefault()
                    const mathNode = view.state.schema.nodes.mathInline?.create({
                      latex: replacementLatex,
                    })
                    if (mathNode) {
                      const tr = view.state.tr
                        .delete(from - token.length, from)
                        .insert(from - token.length, [mathNode, view.state.schema.text(' ')])
                      view.dispatch(tr)
                      setSlash(null)
                      return true
                    }
                  }
                }
              }
            }
          }

          // 4. Typing closing `$` for inline `$...$` automatically renders inline KaTeX!
          if (event.key === '$' && !event.ctrlKey && !event.metaKey && !event.altKey) {
            const { from, empty } = view.state.selection
            if (empty) {
              const $from = view.state.doc.resolve(from)
              if ($from.parent.isTextblock) {
                const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\0', '\0')
                const m = textBefore.match(/(?<!\\)\$([^$\0]+)$/)
                if (m && m[1].trim()) {
                  event.preventDefault()
                  const latex = m[1].trim()
                  const mathNode = view.state.schema.nodes.mathInline?.create({ latex })
                  if (mathNode) {
                    const startPos = from - m[0].length
                    const tr = view.state.tr
                      .delete(startPos, from)
                      .insert(startPos, [mathNode, view.state.schema.text(' ')])
                    view.dispatch(tr)
                    return true
                  }
                }
              }
            }
          }

          return false
        },
      },
      onUpdate: ({ editor: ed }) => {
        const md = tiptapDocToMarkdown(ed.getJSON())
        lastEmittedRef.current = md
        onChangeRef.current(md)
        detectSlashFromEditor(ed)
      },
      onSelectionUpdate: ({ editor: ed }) => {
        detectSlashFromEditor(ed)
      },
    })

    // Sync external value changes (e.g., switching notes or live edits from FloatingNotePad/LibraryView)
    useEffect(() => {
      if (!editor || editor.isDestroyed) return
      if (value === lastEmittedRef.current) return
      lastEmittedRef.current = value
      editor.commands.setContent(markdownToTiptapDoc(value), { emitUpdate: false })
    }, [editor, value])

    // Open modal to edit an existing rendered formula node
    openEditExistingFormulaRef.current = (pos: number, latex: string, display: boolean) => {
      setSlash(null)
      setFormulaModal({
        open: true,
        initialLatex: latex,
        initialDisplay: display,
        editingNode: { pos, display },
        insertRange: null,
      })
    }

    // Insert an interactive FormulaPlotCard block right after a MathBlock node
    insertPlotAfterNodeRef.current = (pos: number, nodeSize: number, expr: string) => {
      if (!editor || editor.isDestroyed) return
      const insertPos = pos + nodeSize
      const afterNode = editor.state.doc.nodeAt(insertPos)
      // Avoid inserting a duplicate adjacent plot block for the same formula
      if (afterNode && afterNode.type.name === 'plotBlock' && afterNode.attrs.expression === expr) {
        return
      }
      const needsTrailingPara = !afterNode || afterNode.isAtom
      const nodesToInsert = needsTrailingPara
        ? [{ type: 'plotBlock', attrs: { expression: expr } }, { type: 'paragraph' }]
        : [{ type: 'plotBlock', attrs: { expression: expr } }]
      editor.chain().focus().insertContentAt(insertPos, nodesToInsert).run()
    }

    const openFormulaModalFromCursor = useCallback(() => {
      if (!editor || editor.isDestroyed) return
      const { from, to } = editor.state.selection

      // If a math node is currently selected, edit it directly!
      const selectedNode = editor.state.doc.nodeAt(from)
      if (
        selectedNode &&
        (selectedNode.type.name === 'mathInline' || selectedNode.type.name === 'mathBlock') &&
        to === from + selectedNode.nodeSize
      ) {
        setFormulaModal({
          open: true,
          initialLatex: String(selectedNode.attrs.latex || ''),
          initialDisplay: selectedNode.type.name === 'mathBlock',
          editingNode: { pos: from, display: selectedNode.type.name === 'mathBlock' },
          insertRange: null,
        })
        return
      }

      const selectedText =
        to > from ? editor.state.doc.textBetween(from, to, ' ').trim().replace(/^\$+|\$+$/g, '') : ''

      setFormulaModal({
        open: true,
        initialLatex: selectedText,
        initialDisplay: false,
        editingNode: null,
        insertRange: { from, to },
      })
    }, [editor])

    openNewFormulaModalRef.current = openFormulaModalFromCursor

    const openSymbolPickerManual = useCallback(() => {
      setSlash({ triggerFrom: null, query: '' })
      setTimeout(() => manualSearchRef.current?.focus(), 0)
    }, [])

    // Map existing markdown toolbar buttons to true WYSIWYG formatting commands
    const insertFormat = useCallback(
      (prefix: string, suffix = '', fallback = '') => {
        if (!editor || editor.isDestroyed) return
        const chain = editor.chain().focus()
        if (prefix === '## ') {
          chain.toggleHeading({ level: 2 }).run()
          return
        }
        if (prefix === '# ') {
          chain.toggleHeading({ level: 1 }).run()
          return
        }
        if (prefix === '### ') {
          chain.toggleHeading({ level: 3 }).run()
          return
        }
        if (prefix === '**' && suffix === '**') {
          if (editor.state.selection.empty && fallback) {
            chain
              .insertContent({ type: 'text', text: fallback, marks: [{ type: 'bold' }] })
              .run()
          } else {
            chain.toggleBold().run()
          }
          return
        }
        if (prefix === '*' && suffix === '*') {
          if (editor.state.selection.empty && fallback) {
            chain
              .insertContent({ type: 'text', text: fallback, marks: [{ type: 'italic' }] })
              .run()
          } else {
            chain.toggleItalic().run()
          }
          return
        }
        if (prefix === '- ') {
          chain.toggleBulletList().run()
          return
        }
        if (prefix === '- [ ] ') {
          chain.toggleTaskList().run()
          return
        }
        if (prefix === '> ') {
          chain.toggleBlockquote().run()
          return
        }
        // Fallback plain text insertion
        const { from, to } = editor.state.selection
        const selected = editor.state.doc.textBetween(from, to, ' ') || fallback
        chain.insertContent(`${prefix}${selected}${suffix}`).run()
      },
      [editor],
    )

    useImperativeHandle(ref, () => ({
      focus: () => editor?.commands.focus(),
      openFormulaModal: openFormulaModalFromCursor,
      openSymbolPicker: openSymbolPickerManual,
      insertFormat,
    }))

    const applySymbolSelection = useCallback(
      (item: MathSymbolItem) => {
        if (!editor || editor.isDestroyed) return
        const curSlash = slashRef.current
        const { from } = editor.state.selection
        const deleteFrom =
          curSlash && curSlash.triggerFrom !== null ? Math.min(curSlash.triggerFrom, from) : from

        const chain = editor.chain().focus()
        if (deleteFrom < from) {
          chain.deleteRange({ from: deleteFrom, to: from })
        }

        if (item.display) {
          chain
            .insertContent([{ type: 'mathBlock', attrs: { latex: item.latex } }, { type: 'paragraph' }])
            .run()
        } else {
          chain
            .insertContent([
              { type: 'mathInline', attrs: { latex: item.latex } },
              { type: 'text', text: ' ' },
            ])
            .run()
        }

        recordRecentSymbolId(item.id)
        setRecentIds(loadRecentSymbolIds())
        setSlash(null)
      },
      [editor],
    )

    applySymbolRef.current = applySymbolSelection

    const handleFormulaConfirm = (latex: string, display: boolean, withPlot = false) => {
      setFormulaModal((prev) => ({ ...prev, open: false }))
      if (!editor || editor.isDestroyed) return

      const cleanLatex = latex.trim()
      if (!cleanLatex) {
        requestAnimationFrame(() => editor.commands.focus())
        return
      }

      const editing = formulaModal.editingNode
      if (editing) {
        const existingNode = editor.state.doc.nodeAt(editing.pos)
        if (existingNode) {
          // Simple in-place update when display mode didn't change and no new plot added
          if (editing.display === display && !withPlot) {
            const tr = editor.state.tr.setNodeMarkup(editing.pos, undefined, { latex: cleanLatex })
            editor.view.dispatch(tr)
            requestAnimationFrame(() => editor.commands.focus())
            return
          }
          // Replace node with updated block/inline + optional plot
          const nodesToInsert = display
            ? withPlot
              ? [
                  { type: 'mathBlock', attrs: { latex: cleanLatex } },
                  { type: 'plotBlock', attrs: { expression: cleanLatex } },
                  { type: 'paragraph' },
                ]
              : [{ type: 'mathBlock', attrs: { latex: cleanLatex } }, { type: 'paragraph' }]
            : [
                { type: 'mathInline', attrs: { latex: cleanLatex } },
                { type: 'text', text: ' ' },
              ]
          editor
            .chain()
            .focus()
            .deleteRange({ from: editing.pos, to: editing.pos + existingNode.nodeSize })
            .insertContentAt(editing.pos, nodesToInsert)
            .run()
          return
        }
      }

      // Insert brand-new rendered formula at saved cursor range
      const range = formulaModal.insertRange ?? {
        from: editor.state.selection.from,
        to: editor.state.selection.to,
      }
      const docSize = editor.state.doc.content.size
      const safeFrom = Math.max(0, Math.min(range.from, docSize))
      const safeTo = Math.max(safeFrom, Math.min(range.to, docSize))

      const nodesToInsert =
        display || withPlot
          ? withPlot
            ? [
                { type: 'mathBlock', attrs: { latex: cleanLatex } },
                { type: 'plotBlock', attrs: { expression: cleanLatex } },
                { type: 'paragraph' },
              ]
            : [{ type: 'mathBlock', attrs: { latex: cleanLatex } }, { type: 'paragraph' }]
          : [
              { type: 'mathInline', attrs: { latex: cleanLatex } },
              { type: 'text', text: ' ' },
            ]

      requestAnimationFrame(() => {
        if (!editor || editor.isDestroyed) return
        const chain = editor.chain().focus()
        if (safeTo > safeFrom) {
          chain.deleteRange({ from: safeFrom, to: safeTo })
        }
        chain.insertContentAt(safeFrom, nodesToInsert).run()
      })
    }

    const minHeightStyle = rows ? { minHeight: `${Math.max(72, rows * 26)}px` } : undefined

    return (
      <div className={`relative flex flex-col ${containerClassName}`}>
        <div
          style={minHeightStyle}
          onClick={(e) => {
            // Clicking empty space below content focuses editor cleanly at end
            if (e.target === e.currentTarget && editor && !editor.isDestroyed) {
              editor.commands.focus('end')
            }
          }}
          className={`qs-rich-editor cursor-text overflow-y-auto ${className}`}
        >
          <MathWidgetErrorBoundary>
            <EditorContent editor={editor} className="min-h-full" />
          </MathWidgetErrorBoundary>
        </div>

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
              {slash.triggerFrom === null ? (
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-zinc-500" />
                  <input
                    ref={manualSearchRef}
                    value={slash.query}
                    onChange={(e) => setSlash({ triggerFrom: null, query: e.target.value })}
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
                        editor?.commands.focus()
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
                    editor?.commands.focus()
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
