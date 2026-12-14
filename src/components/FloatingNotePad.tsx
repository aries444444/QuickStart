import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Bold,
  CheckSquare,
  Download,
  Eraser,
  FolderOutput,
  Grid,
  Heading2,
  Highlighter,
  Italic,
  List,
  Maximize2,
  Minimize2,
  Minus,
  Pen,
  Quote,
  Redo2,
  Sigma,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react'
import { saveExportFile } from '../lib/export'
import type { AppSettings } from '../types'

type PadTab = 'text' | 'draw'
type DrawTool = 'pen' | 'highlighter' | 'line' | 'arrow' | 'rect' | 'eraser'
type CanvasGrid = 'none' | 'dots' | 'grid'

interface FloatingNotePadProps {
  open: boolean
  settings: AppSettings
  onClose: () => void
  activeCourseName?: string
  onAppendToCourseNote?: (markdown: string) => void
  onNotify: (msg: string, type?: 'info' | 'success' | 'error') => void
}

const STORAGE_TEXT_KEY = 'quickstart:floating-note:text:v1'
const STORAGE_DRAW_KEY = 'quickstart:floating-note:canvas:v1'

const PEN_COLORS = [
  { id: 'white', hex: '#f4f4f5', label: '白' },
  { id: 'yellow', hex: '#facc15', label: '黄' },
  { id: 'blue', hex: '#38bdf8', label: '蓝' },
  { id: 'green', hex: '#34d399', label: '绿' },
  { id: 'pink', hex: '#fb7185', label: '红' },
  { id: 'purple', hex: '#a78bfa', label: '紫' },
]

const STROKE_SIZES = [2, 4, 8, 14]

const CANVAS_W = 900
const CANVAS_H = 620

export function FloatingNotePad({
  open,
  settings,
  onClose,
  activeCourseName,
  onAppendToCourseNote,
  onNotify,
}: FloatingNotePadProps) {
  const [tab, setTab] = useState<PadTab>('text')
  const [minimized, setMinimized] = useState(false)
  const [translucent, setTranslucent] = useState(false)

  // Window geometry (draggable + resizable)
  const [pos, setPos] = useState({ x: Math.max(24, window.innerWidth - 460), y: 74 })
  const [size, setSize] = useState({ width: 420, height: 480 })
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  )
  const resizeRef = useRef<{
    startX: number
    startY: number
    origW: number
    origH: number
  } | null>(null)

  // Text note state
  const [noteText, setNoteText] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_TEXT_KEY) || ''
    } catch {
      return ''
    }
  })
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Drawing canvas state
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [drawTool, setDrawTool] = useState<DrawTool>('pen')
  const [penColor, setPenColor] = useState('#f4f4f5')
  const [strokeWidth, setStrokeWidth] = useState(3)
  const [gridBg, setGridBg] = useState<CanvasGrid>('dots')

  const isDrawingRef = useRef(false)
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)
  const shapeStartRef = useRef<{ x: number; y: number } | null>(null)
  const snapshotBeforeShapeRef = useRef<ImageData | null>(null)

  const historyRef = useRef<string[]>([])
  const historyIdxRef = useRef<number>(-1)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)

  // Auto-save text note
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TEXT_KEY, noteText)
    } catch {
      // Ignore quota
    }
  }, [noteText])

  // Global mouse listeners for dragging & resizing the floating window
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (dragRef.current) {
        const dx = e.clientX - dragRef.current.startX
        const dy = e.clientY - dragRef.current.startY
        const nextX = Math.max(8, Math.min(dragRef.current.origX + dx, window.innerWidth - 180))
        const nextY = Math.max(8, Math.min(dragRef.current.origY + dy, window.innerHeight - 60))
        setPos({ x: nextX, y: nextY })
      } else if (resizeRef.current) {
        const dx = e.clientX - resizeRef.current.startX
        const dy = e.clientY - resizeRef.current.startY
        setSize({
          width: Math.max(330, Math.min(resizeRef.current.origW + dx, window.innerWidth - 32)),
          height: Math.max(300, Math.min(resizeRef.current.origH + dy, window.innerHeight - 40)),
        })
      }
    }
    const onUp = () => {
      dragRef.current = null
      resizeRef.current = null
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [])

  const syncHistoryFlags = () => {
    setCanUndo(historyIdxRef.current > 0)
    setCanRedo(historyIdxRef.current >= 0 && historyIdxRef.current < historyRef.current.length - 1)
  }

  const pushCanvasSnapshot = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dataUrl = canvas.toDataURL('image/png')
    const trimmed = historyRef.current.slice(0, historyIdxRef.current + 1)
    trimmed.push(dataUrl)
    if (trimmed.length > 30) trimmed.shift()
    historyRef.current = trimmed
    historyIdxRef.current = trimmed.length - 1
    syncHistoryFlags()
    try {
      localStorage.setItem(STORAGE_DRAW_KEY, dataUrl)
    } catch {
      // Ignore quota
    }
  }

  const restoreDataUrlToCanvas = (dataUrl: string) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const img = new Image()
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    }
    img.src = dataUrl
  }

  // Hydrate saved canvas whenever switching to Draw tab
  useEffect(() => {
    if (!open || minimized || tab !== 'draw') return
    const canvas = canvasRef.current
    if (!canvas) return
    const saved = localStorage.getItem(STORAGE_DRAW_KEY)
    if (saved) {
      restoreDataUrlToCanvas(saved)
      if (historyRef.current.length === 0) {
        historyRef.current = [saved]
        historyIdxRef.current = 0
        syncHistoryFlags()
      }
    } else if (historyRef.current.length === 0) {
      const blank = canvas.toDataURL('image/png')
      historyRef.current = [blank]
      historyIdxRef.current = 0
      syncHistoryFlags()
    }
  }, [open, minimized, tab])

  if (!open) return null

  // Minimized pill tucked cleanly at bottom-right
  if (minimized) {
    return (
      <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full border border-zinc-700 bg-[#14171f]/95 px-3.5 py-2 text-xs text-zinc-100 shadow-2xl backdrop-blur">
        <button
          onClick={() => setMinimized(false)}
          className="inline-flex items-center gap-1.5 font-medium hover:text-white"
        >
          <StickyNote className="h-3.5 w-3.5 text-amber-300" />
          随手记
        </button>
        <button
          onClick={() => setMinimized(false)}
          className="rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          title="展开"
        >
          <Maximize2 className="h-3 w-3" />
        </button>
        <button
          onClick={onClose}
          className="rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          title="关闭"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    )
  }

  // Rich text markdown insertion helper
  const insertFormat = (prefix: string, suffix = '', placeholder = '') => {
    const el = textareaRef.current
    if (!el) {
      setNoteText((prev) => `${prev}${prefix}${placeholder}${suffix}`)
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const selected = noteText.slice(start, end) || placeholder
    const next = noteText.slice(0, start) + prefix + selected + suffix + noteText.slice(end)
    setNoteText(next)
    setTimeout(() => {
      el.focus()
      const cursorStart = start + prefix.length
      el.setSelectionRange(cursorStart, cursorStart + selected.length)
    }, 0)
  }

  // Pointer coordinates normalized to internal canvas resolution
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    }
  }

  const configureStrokeStyle = (ctx: CanvasRenderingContext2D) => {
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    if (drawTool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.strokeStyle = 'rgba(0,0,0,1)'
      ctx.lineWidth = strokeWidth * 4
      ctx.globalAlpha = 1
    } else if (drawTool === 'highlighter') {
      ctx.globalCompositeOperation = 'source-over'
      ctx.strokeStyle = penColor
      ctx.lineWidth = Math.max(14, strokeWidth * 3.5)
      ctx.globalAlpha = 0.28
    } else {
      ctx.globalCompositeOperation = 'source-over'
      ctx.strokeStyle = penColor
      ctx.lineWidth = strokeWidth
      ctx.globalAlpha = 1
    }
  }

  const drawArrowhead = (
    ctx: CanvasRenderingContext2D,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    headLen: number,
  ) => {
    const angle = Math.atan2(toY - fromY, toX - fromX)
    ctx.beginPath()
    ctx.moveTo(toX, toY)
    ctx.lineTo(
      toX - headLen * Math.cos(angle - Math.PI / 6),
      toY - headLen * Math.sin(angle - Math.PI / 6),
    )
    ctx.moveTo(toX, toY)
    ctx.lineTo(
      toX - headLen * Math.cos(angle + Math.PI / 6),
      toY - headLen * Math.sin(angle + Math.PI / 6),
    )
    ctx.stroke()
  }

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    canvas.setPointerCapture(e.pointerId)

    const pt = getCanvasPoint(e)
    isDrawingRef.current = true
    lastPointRef.current = pt

    if (drawTool === 'line' || drawTool === 'arrow' || drawTool === 'rect') {
      shapeStartRef.current = pt
      snapshotBeforeShapeRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height)
    } else {
      configureStrokeStyle(ctx)
      ctx.beginPath()
      ctx.moveTo(pt.x, pt.y)
      ctx.lineTo(pt.x + 0.1, pt.y + 0.1)
      ctx.stroke()
    }
  }

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !canvasRef.current) return
    const ctx = canvasRef.current.getContext('2d')
    if (!ctx) return

    const pt = getCanvasPoint(e)

    if (
      (drawTool === 'line' || drawTool === 'arrow' || drawTool === 'rect') &&
      shapeStartRef.current &&
      snapshotBeforeShapeRef.current
    ) {
      ctx.putImageData(snapshotBeforeShapeRef.current, 0, 0)
      configureStrokeStyle(ctx)
      const s = shapeStartRef.current
      if (drawTool === 'rect') {
        ctx.strokeRect(s.x, s.y, pt.x - s.x, pt.y - s.y)
      } else {
        ctx.beginPath()
        ctx.moveTo(s.x, s.y)
        ctx.lineTo(pt.x, pt.y)
        ctx.stroke()
        if (drawTool === 'arrow') {
          drawArrowhead(ctx, s.x, s.y, pt.x, pt.y, Math.max(12, strokeWidth * 3.5))
        }
      }
      return
    }

    if (lastPointRef.current) {
      configureStrokeStyle(ctx)
      const prev = lastPointRef.current
      const midX = (prev.x + pt.x) / 2
      const midY = (prev.y + pt.y) / 2
      ctx.beginPath()
      ctx.moveTo(prev.x, prev.y)
      ctx.quadraticCurveTo(prev.x, prev.y, midX, midY)
      ctx.lineTo(pt.x, pt.y)
      ctx.stroke()
      lastPointRef.current = pt
    }
  }

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return
    isDrawingRef.current = false
    lastPointRef.current = null
    shapeStartRef.current = null
    snapshotBeforeShapeRef.current = null
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId)
    } catch {
      // Ignore
    }
    const ctx = canvasRef.current?.getContext('2d')
    if (ctx) {
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    }
    pushCanvasSnapshot()
  }

  const handleUndo = () => {
    if (historyIdxRef.current <= 0) return
    historyIdxRef.current -= 1
    const url = historyRef.current[historyIdxRef.current]
    if (url) {
      restoreDataUrlToCanvas(url)
      try {
        localStorage.setItem(STORAGE_DRAW_KEY, url)
      } catch {
        // Ignore
      }
    }
    syncHistoryFlags()
  }

  const handleRedo = () => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return
    historyIdxRef.current += 1
    const url = historyRef.current[historyIdxRef.current]
    if (url) {
      restoreDataUrlToCanvas(url)
      try {
        localStorage.setItem(STORAGE_DRAW_KEY, url)
      } catch {
        // Ignore
      }
    }
    syncHistoryFlags()
  }

  const handleClearCanvas = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    pushCanvasSnapshot()
    onNotify('画板已清空', 'info')
  }

  const handleExportSketchPng = async () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const out = document.createElement('canvas')
    out.width = canvas.width
    out.height = canvas.height
    const octx = out.getContext('2d')
    if (!octx) return
    octx.fillStyle = '#0f1218'
    octx.fillRect(0, 0, out.width, out.height)
    octx.drawImage(canvas, 0, 0)
    const res = await saveExportFile({
      fileName: `quickstart-sketch-${Date.now()}.png`,
      content: out.toDataURL('image/png'),
      mimeType: 'image/png',
      isBase64: true,
      settings,
    })
    onNotify(res.savedPath ? `画板已导出至 ${res.savedPath}` : '已导出 PNG 草图', 'success')
  }

  const handleExportTextMd = async () => {
    const res = await saveExportFile({
      fileName: `quickstart-quicknote-${Date.now()}.md`,
      content: noteText || '',
      mimeType: 'text/markdown;charset=utf-8',
      settings,
    })
    onNotify(res.savedPath ? `随手记已导出至 ${res.savedPath}` : '已导出随手记', 'success')
  }

  const canvasBgStyle =
    gridBg === 'dots'
      ? {
          backgroundImage: 'radial-gradient(rgba(161, 161, 170, 0.22) 1px, transparent 1px)',
          backgroundSize: '18px 18px',
        }
      : gridBg === 'grid'
        ? {
            backgroundImage:
              'linear-gradient(to right, rgba(161, 161, 170, 0.1) 1px, transparent 1px), linear-gradient(to bottom, rgba(161, 161, 170, 0.1) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }
        : undefined

  return (
    <div
      style={{
        left: pos.x,
        top: pos.y,
        width: size.width,
        height: size.height,
      }}
      className={`fixed z-50 flex flex-col overflow-hidden rounded-xl border border-zinc-700/90 shadow-2xl shadow-black/75 transition-opacity ${
        translucent ? 'bg-[#11141b]/80 backdrop-blur-md' : 'bg-[#11141b]'
      }`}
    >
      {/* Draggable Header */}
      <div
        onMouseDown={(e) => {
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: pos.x,
            origY: pos.y,
          }
        }}
        className="flex cursor-grab items-center justify-between border-b border-zinc-800 bg-[#0d1016] px-3 py-2 select-none active:cursor-grabbing"
      >
        <div className="flex items-center gap-2">
          <StickyNote className="h-3.5 w-3.5 text-amber-300" />
          <span className="text-xs font-semibold text-zinc-100">随手记</span>

          <div
            className="ml-1 flex rounded-md border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setTab('text')}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition ${
                tab === 'text' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Type className="h-3 w-3" />
              文字
            </button>
            <button
              type="button"
              onClick={() => setTab('draw')}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition ${
                tab === 'draw' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Pen className="h-3 w-3" />
              画笔
            </button>
          </div>
        </div>

        <div
          className="flex items-center gap-1"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setTranslucent((v) => !v)}
            className={`rounded px-1.5 py-0.5 text-[10px] transition ${
              translucent
                ? 'bg-zinc-700 text-zinc-100'
                : 'text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200'
            }`}
            title="切换半透明浮窗"
          >
            透明
          </button>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            title="最小化"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            title="关闭"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Mode 1: Text Note Editor */}
      {tab === 'text' ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Clean Text Formatting Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-1 border-b border-zinc-800/80 bg-[#13161f] px-2.5 py-1.5">
            <div className="flex flex-wrap items-center gap-0.5">
              <button
                type="button"
                onClick={() => insertFormat('## ', '', '标题')}
                className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                title="标题"
              >
                <Heading2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormat('**', '**', '加粗')}
                className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                title="加粗"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormat('*', '*', '斜体')}
                className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                title="斜体"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormat('- ', '', '要点')}
                className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                title="无序列表"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormat('- [ ] ', '', '待办事项')}
                className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                title="待办复选框"
              >
                <CheckSquare className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormat('> ', '', '引用')}
                className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                title="引用"
              >
                <Quote className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertFormat('$', '$', 'x')}
                className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                title="行内数学公式"
              >
                <Sigma className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-0.5">
              {onAppendToCourseNote && activeCourseName && (
                <button
                  type="button"
                  disabled={!noteText.trim()}
                  onClick={() => {
                    onAppendToCourseNote(noteText.trim())
                    onNotify(`已追加到「${activeCourseName}」课程笔记`, 'success')
                  }}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:opacity-35"
                  title={`追加到当前课程「${activeCourseName}」的课程笔记`}
                >
                  <FolderOutput className="h-3 w-3" />
                  存入课程
                </button>
              )}
              <button
                type="button"
                disabled={!noteText.trim()}
                onClick={handleExportTextMd}
                className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-35"
                title="导出 .md"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!noteText.trim()}
                onClick={() => setNoteText('')}
                className="rounded p-1.5 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-35"
                title="清空内容"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <textarea
            ref={textareaRef}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="随手记录想法、公式或待办..."
            className="flex-1 resize-none bg-transparent p-3.5 font-sans text-xs leading-6 text-zinc-100 placeholder-zinc-600 outline-none"
          />
        </div>
      ) : (
        /* Mode 2: Freehand Pen & Drawing Pad */
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Pen, Highlighter, Shapes, Eraser, Color & Width Toolbar */}
          <div className="space-y-1.5 border-b border-zinc-800/80 bg-[#13161f] px-2.5 py-2">
            <div className="flex flex-wrap items-center justify-between gap-1">
              {/* Drawing Tools */}
              <div className="flex items-center gap-0.5">
                {(
                  [
                    ['pen', '钢笔', Pen],
                    ['highlighter', '荧光笔', Highlighter],
                    ['line', '直线', Minus],
                    ['arrow', '箭头', ArrowUpRight],
                    ['rect', '矩形框', Square],
                    ['eraser', '橡皮擦', Eraser],
                  ] as const
                ).map(([id, title, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDrawTool(id)}
                    className={`rounded p-1.5 transition ${
                      drawTool === id
                        ? 'bg-zinc-100 text-zinc-950'
                        : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                    }`}
                    title={title}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>

              {/* Undo / Redo / Grid / Export / Clear */}
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={handleUndo}
                  className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30"
                  title="撤销"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!canRedo}
                  onClick={handleRedo}
                  className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30"
                  title="重做"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setGridBg((g) => (g === 'dots' ? 'grid' : g === 'grid' ? 'none' : 'dots'))
                  }
                  className={`rounded p-1.5 transition ${
                    gridBg !== 'none'
                      ? 'text-zinc-200 hover:bg-zinc-800'
                      : 'text-zinc-500 hover:bg-zinc-800'
                  }`}
                  title={`底纹：${gridBg === 'dots' ? '点阵' : gridBg === 'grid' ? '方格' : '纯色'}（点击切换）`}
                >
                  <Grid className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleExportSketchPng}
                  className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                  title="导出 PNG"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleClearCanvas}
                  className="rounded p-1.5 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-300"
                  title="清空画板"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Color Swatches & Stroke Width */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-1.5">
                {PEN_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setPenColor(c.hex)
                      if (drawTool === 'eraser') setDrawTool('pen')
                    }}
                    style={{ backgroundColor: c.hex }}
                    className={`h-4 w-4 rounded-full transition ${
                      penColor === c.hex && drawTool !== 'eraser'
                        ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#13161f]'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                    title={c.label}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1">
                {STROKE_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setStrokeWidth(sz)}
                    className={`flex h-5 w-5 items-center justify-center rounded transition ${
                      strokeWidth === sz
                        ? 'bg-zinc-700 text-white'
                        : 'text-zinc-500 hover:bg-zinc-800'
                    }`}
                    title={`笔触 ${sz}px`}
                  >
                    <span
                      className="rounded-full bg-current"
                      style={{
                        width: Math.min(12, sz + 2),
                        height: Math.min(12, sz + 2),
                      }}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive Drawing Surface */}
          <div
            style={canvasBgStyle}
            className="relative min-h-0 flex-1 overflow-hidden bg-[#0c0e13]"
          >
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className={`h-full w-full touch-none ${
                drawTool === 'eraser' ? 'cursor-cell' : 'cursor-crosshair'
              }`}
            />
          </div>
        </div>
      )}

      {/* Bottom-Right Resize Grip */}
      <div
        onMouseDown={(e) => {
          e.stopPropagation()
          resizeRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origW: size.width,
            origH: size.height,
          }
        }}
        className="absolute bottom-0 right-0 h-4 w-4 cursor-nwse-resize"
        title="拖动调整大小"
      >
        <svg viewBox="0 0 12 12" className="h-3.5 w-3.5 text-zinc-600">
          <path d="M11 3L3 11M11 7L7 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  )
}
