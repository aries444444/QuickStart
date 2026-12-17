import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Bold,
  CheckSquare,
  Download,
  Eraser,
  Eye,
  FolderOpen,
  Grid,
  Heading2,
  Highlighter,
  Italic,
  List,
  Maximize2,
  Minimize2,
  Minus,
  NotebookPen,
  Pen,
  Plus,
  Quote,
  Redo2,
  Search,
  Sigma,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react'
import { saveExportFile } from '../lib/export'
import type { AppSettings, CourseFolder, CourseNote } from '../types'
import { MarkdownMathView } from './MarkdownMathView'
import { MathEnhancedTextarea, type MathTextareaHandle } from './MathEnhancedTextarea'

type PadTab = 'text' | 'draw'
type DrawTool = 'pen' | 'highlighter' | 'line' | 'arrow' | 'rect' | 'eraser'
type CanvasGrid = 'none' | 'dots' | 'grid'

interface FloatingNotePadProps {
  open: boolean
  settings: AppSettings
  folders: CourseFolder[]
  activeFolderId: string
  notes: CourseNote[]
  selectedNoteId: string | null
  initialTab?: PadTab
  onSelectNote: (noteId: string | null) => void
  onCreateNote: (folderId: string, title?: string) => CourseNote
  onUpdateNote: (
    noteId: string,
    patch: Partial<Pick<CourseNote, 'title' | 'content' | 'sketchDataUrl' | 'folderId'>>,
  ) => void
  onDeleteNote: (noteId: string) => void
  onClose: () => void
  onNotify: (msg: string, type?: 'info' | 'success' | 'error') => void
}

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

function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch {
    return ''
  }
}

export function FloatingNotePad({
  open,
  settings,
  folders,
  activeFolderId,
  notes,
  selectedNoteId,
  initialTab = 'text',
  onSelectNote,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  onClose,
  onNotify,
}: FloatingNotePadProps) {
  const [tab, setTab] = useState<PadTab>(initialTab)
  const [minimized, setMinimized] = useState(false)
  const [translucent, setTranslucent] = useState(false)

  // Picker state (for creating a new note or resuming an existing course note)
  const [newNoteFolderId, setNewNoteFolderId] = useState<string>(
    activeFolderId || folders[0]?.id || '',
  )
  const [newNoteTitle, setNewNoteTitle] = useState('')
  const [pickerFilterCourse, setPickerFilterCourse] = useState<string>('ALL')
  const [pickerQuery, setPickerQuery] = useState('')

  // Window geometry (draggable + resizable)
  const [pos, setPos] = useState({ x: Math.max(24, window.innerWidth - 470), y: 72 })
  const [size, setSize] = useState({ width: 440, height: 520 })
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  )
  const resizeRef = useRef<{
    startX: number
    startY: number
    origW: number
    origH: number
  } | null>(null)

  const textEditorRef = useRef<MathTextareaHandle>(null)
  const [textPreview, setTextPreview] = useState(false)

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
  const loadedCanvasNoteIdRef = useRef<string | null>(null)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)

  const activeNote = useMemo(
    () => (selectedNoteId ? notes.find((n) => n.id === selectedNoteId) ?? null : null),
    [notes, selectedNoteId],
  )

  // Keep default target course synced when opening or when folders change
  useEffect(() => {
    if (open) {
      setMinimized(false)
      setTab(initialTab)
      const preferred =
        folders.some((f) => f.id === activeFolderId) && activeFolderId
          ? activeFolderId
          : folders[0]?.id || ''
      setNewNoteFolderId(preferred)
    }
  }, [open, initialTab, activeFolderId, folders])

  // Reset undo/redo history whenever switching to a different note
  useEffect(() => {
    historyRef.current = []
    historyIdxRef.current = -1
    loadedCanvasNoteIdRef.current = null
    setCanUndo(false)
    setCanRedo(false)
  }, [selectedNoteId])

  // Global mouse listeners for dragging & resizing the floating window (with blur / released-button guards)
  useEffect(() => {
    const clearDrag = () => {
      dragRef.current = null
      resizeRef.current = null
    }
    const onMove = (e: MouseEvent) => {
      if ((dragRef.current || resizeRef.current) && e.buttons === 0) {
        clearDrag()
        return
      }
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
          width: Math.max(340, Math.min(resizeRef.current.origW + dx, window.innerWidth - 32)),
          height: Math.max(320, Math.min(resizeRef.current.origH + dy, window.innerHeight - 40)),
        })
      }
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', clearDrag)
    window.addEventListener('blur', clearDrag)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', clearDrag)
      window.removeEventListener('blur', clearDrag)
    }
  }, [])

  const syncHistoryFlags = () => {
    setCanUndo(historyIdxRef.current > 0)
    setCanRedo(historyIdxRef.current >= 0 && historyIdxRef.current < historyRef.current.length - 1)
  }

  const restoreDataUrlToCanvas = (dataUrl?: string) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (!dataUrl) return
    const img = new Image()
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    }
    img.src = dataUrl
  }

  // Hydrate canvas with the active note's sketch whenever opening Draw tab or switching notes
  useEffect(() => {
    if (!open || minimized || !activeNote || tab !== 'draw') return
    const canvas = canvasRef.current
    if (!canvas) return
    if (loadedCanvasNoteIdRef.current === activeNote.id && historyRef.current.length > 0) {
      const currentSnap = historyRef.current[historyIdxRef.current]
      if (currentSnap) restoreDataUrlToCanvas(currentSnap)
      return
    }
    loadedCanvasNoteIdRef.current = activeNote.id
    if (activeNote.sketchDataUrl) {
      restoreDataUrlToCanvas(activeNote.sketchDataUrl)
      historyRef.current = [activeNote.sketchDataUrl]
      historyIdxRef.current = 0
    } else {
      const ctx = canvas.getContext('2d')
      ctx?.clearRect(0, 0, canvas.width, canvas.height)
      const blank = canvas.toDataURL('image/png')
      historyRef.current = [blank]
      historyIdxRef.current = 0
    }
    syncHistoryFlags()
  }, [open, minimized, activeNote?.id, tab])

  const folderNameMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const f of folders) m.set(f.id, f.name)
    return m
  }, [folders])

  const pickerNotes = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase()
    return [...notes]
      .filter((n) => {
        if (pickerFilterCourse !== 'ALL' && n.folderId !== pickerFilterCourse) return false
        if (!q) return true
        const fname = (folderNameMap.get(n.folderId) || '').toLowerCase()
        return (
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          fname.includes(q)
        )
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }, [notes, pickerFilterCourse, pickerQuery, folderNameMap])

  if (!open) return null

  const pushCanvasSnapshot = (clearFlag = false) => {
    const canvas = canvasRef.current
    if (!canvas || !activeNote) return
    const dataUrl = canvas.toDataURL('image/png')
    const trimmed = historyRef.current.slice(0, historyIdxRef.current + 1)
    trimmed.push(dataUrl)
    if (trimmed.length > 30) trimmed.shift()
    historyRef.current = trimmed
    historyIdxRef.current = trimmed.length - 1
    syncHistoryFlags()
    onUpdateNote(activeNote.id, { sketchDataUrl: clearFlag ? undefined : dataUrl })
  }

  // Minimized pill tucked cleanly at bottom-right
  if (minimized) {
    return (
      <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full border border-zinc-700 bg-[#14171f]/95 px-3.5 py-2 text-xs text-zinc-100 shadow-2xl backdrop-blur">
        <button
          onClick={() => setMinimized(false)}
          className="inline-flex max-w-[180px] items-center gap-1.5 font-medium hover:text-white"
        >
          <StickyNote className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span className="truncate">{activeNote ? activeNote.title : '随手记'}</span>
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

  const handleCreateFromPicker = () => {
    const targetFolderId = newNoteFolderId || folders[0]?.id
    if (!targetFolderId) {
      onNotify('请先在「学习笔记」中创建一个课程文件夹', 'info')
      return
    }
    const created = onCreateNote(targetFolderId, newNoteTitle.trim() || undefined)
    setNewNoteTitle('')
    onSelectNote(created.id)
    setTab('text')
  }

  // Rich text markdown insertion helper
  const insertFormat = (prefix: string, suffix = '', placeholder = '') => {
    if (textPreview) setTextPreview(false)
    setTimeout(() => textEditorRef.current?.insertFormat(prefix, suffix, placeholder), 0)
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
    pushCanvasSnapshot(false)
  }

  const handleUndo = () => {
    if (!activeNote || historyIdxRef.current <= 0) return
    historyIdxRef.current -= 1
    const url = historyRef.current[historyIdxRef.current]
    if (url) {
      restoreDataUrlToCanvas(url)
      onUpdateNote(activeNote.id, {
        sketchDataUrl: historyIdxRef.current === 0 && !activeNote.sketchDataUrl ? undefined : url,
      })
    }
    syncHistoryFlags()
  }

  const handleRedo = () => {
    if (!activeNote || historyIdxRef.current >= historyRef.current.length - 1) return
    historyIdxRef.current += 1
    const url = historyRef.current[historyIdxRef.current]
    if (url) {
      restoreDataUrlToCanvas(url)
      onUpdateNote(activeNote.id, { sketchDataUrl: url })
    }
    syncHistoryFlags()
  }

  const handleClearCanvas = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    pushCanvasSnapshot(true)
    onNotify('画板已清空', 'info')
  }

  const handleExportSketchPng = async () => {
    const canvas = canvasRef.current
    if (!canvas || !activeNote) return
    const out = document.createElement('canvas')
    out.width = canvas.width
    out.height = canvas.height
    const octx = out.getContext('2d')
    if (!octx) return
    octx.fillStyle = '#0f1218'
    octx.fillRect(0, 0, out.width, out.height)
    octx.drawImage(canvas, 0, 0)
    const res = await saveExportFile({
      fileName: `${activeNote.title}-sketch.png`,
      content: out.toDataURL('image/png'),
      mimeType: 'image/png',
      isBase64: true,
      settings,
    })
    onNotify(res.savedPath ? `画板已导出至 ${res.savedPath}` : '已导出 PNG 草图', 'success')
  }

  const handleExportTextMd = async () => {
    if (!activeNote) return
    const res = await saveExportFile({
      fileName: `${activeNote.title}.md`,
      content: activeNote.content || `# ${activeNote.title}\n`,
      mimeType: 'text/markdown;charset=utf-8',
      settings,
    })
    onNotify(res.savedPath ? `笔记已导出至 ${res.savedPath}` : `已导出「${activeNote.title}」`, 'success')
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
        className="flex cursor-grab items-center justify-between gap-2 border-b border-zinc-800 bg-[#0d1016] px-3 py-2 select-none active:cursor-grabbing"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {activeNote ? (
            <>
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => onSelectNote(null)}
                className="rounded p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                title="切换或新建课程笔记"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <input
                value={activeNote.title}
                onMouseDown={(e) => e.stopPropagation()}
                onChange={(e) => onUpdateNote(activeNote.id, { title: e.target.value })}
                placeholder="笔记标题..."
                className="min-w-0 flex-1 truncate rounded border border-transparent bg-transparent px-1.5 py-0.5 text-xs font-semibold text-zinc-100 outline-none focus:border-zinc-700 focus:bg-zinc-950"
              />
              <div
                className="flex shrink-0 rounded-md border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]"
                onMouseDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setTab('text')}
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition ${
                    tab === 'text'
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Type className="h-3 w-3" />
                  文字
                </button>
                <button
                  type="button"
                  onClick={() => setTab('draw')}
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition ${
                    tab === 'draw'
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Pen className="h-3 w-3" />
                  画笔
                </button>
              </div>
            </>
          ) : (
            <>
              <StickyNote className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span className="text-xs font-semibold text-zinc-100">随手记 · 选择或新建笔记</span>
            </>
          )}
        </div>

        <div
          className="flex shrink-0 items-center gap-1"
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

      {/* Picker View: Choose to Create New Course Note or Resume an Existing One */}
      {!activeNote ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Create New Note Section */}
          <div className="space-y-2.5 border-b border-zinc-800/80 bg-[#13161f] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-zinc-300">新建课程笔记</span>
              <span className="text-[10px] text-zinc-500">自动归档至所选课程</span>
            </div>

            {folders.length === 0 ? (
              <p className="rounded-lg border border-dashed border-zinc-800 px-3 py-2 text-[11px] text-zinc-500">
                暂无课程文件夹，请先在「学习笔记」中新建课程。
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <select
                    value={newNoteFolderId}
                    onChange={(e) => setNewNoteFolderId(e.target.value)}
                    className="max-w-[140px] shrink-0 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200 outline-none focus:border-zinc-500"
                    title="选择归属课程"
                  >
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <input
                    value={newNoteTitle}
                    onChange={(e) => setNewNoteTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreateFromPicker()
                    }}
                    placeholder="输入笔记标题（留空自动命名）"
                    className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-zinc-600"
                  />
                  <button
                    type="button"
                    onClick={handleCreateFromPicker}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    新建
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Resume Existing Course Notes Section */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="space-y-2 border-b border-zinc-800/70 bg-[#0f1218] px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-zinc-300">
                  继续已有课程笔记 ({pickerNotes.length})
                </span>
                <div className="relative w-36">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-zinc-500" />
                  <input
                    value={pickerQuery}
                    onChange={(e) => setPickerQuery(e.target.value)}
                    placeholder="搜索笔记..."
                    className="w-full rounded-md border border-zinc-800 bg-zinc-950 py-1 pl-6 pr-2 text-[11px] text-zinc-200 placeholder-zinc-600 outline-none focus:border-zinc-600"
                  />
                </div>
              </div>

              {folders.length > 0 && (
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => setPickerFilterCourse('ALL')}
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                      pickerFilterCourse === 'ALL'
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-500 hover:bg-zinc-900 hover:text-zinc-300'
                    }`}
                  >
                    全部 ({notes.length})
                  </button>
                  {folders.map((f) => {
                    const cnt = notes.filter((n) => n.folderId === f.id).length
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setPickerFilterCourse(f.id)}
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                          pickerFilterCourse === f.id
                            ? 'bg-zinc-800 text-zinc-100'
                            : 'text-zinc-500 hover:bg-zinc-900 hover:text-zinc-300'
                        }`}
                      >
                        {f.name} ({cnt})
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
              {pickerNotes.length === 0 ? (
                <div className="flex h-36 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-zinc-800 text-center text-xs text-zinc-500">
                  <NotebookPen className="h-5 w-5 text-zinc-600" />
                  <span>{notes.length === 0 ? '暂无已有课程笔记，直接在上方新建一篇吧' : '没有匹配的笔记'}</span>
                </div>
              ) : (
                pickerNotes.map((note) => {
                  const courseName = folderNameMap.get(note.folderId) || '未分类'
                  const preview = note.content.replace(/[#>*`\-\s]+/g, ' ').trim()
                  return (
                    <div
                      key={note.id}
                      onClick={() => onSelectNote(note.id)}
                      className="group flex cursor-pointer items-start justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2.5 transition hover:border-zinc-700 hover:bg-zinc-900/80"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-medium text-zinc-100">
                            {note.title}
                          </span>
                          {note.sketchDataUrl && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                              <Pen className="h-2.5 w-2.5" />
                              画板
                            </span>
                          )}
                        </div>
                        <p className="mt-1 truncate text-[11px] text-zinc-500">
                          {preview || (note.sketchDataUrl ? '包含手写画板草图' : '空白笔记')}
                        </p>
                        <div className="mt-1.5 flex items-center gap-2 text-[10px] text-zinc-500">
                          <span className="inline-flex items-center gap-1 rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-400">
                            <FolderOpen className="h-2.5 w-2.5" />
                            {courseName}
                          </span>
                          <span className="font-mono">{formatShortTime(note.updatedAt)}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onDeleteNote(note.id)
                        }}
                        className="rounded p-1 text-zinc-600 opacity-0 transition hover:bg-rose-500/15 hover:text-rose-300 group-hover:opacity-100"
                        title="删除这篇笔记"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Unified Editor View (Directly Bound to Selected CourseNote) */
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Course Belonging + Live Sync Bar */}
          <div className="flex items-center justify-between gap-2 border-b border-zinc-800/70 bg-[#10131a] px-3 py-1.5 text-[11px]">
            <div className="flex items-center gap-1.5 text-zinc-400">
              <FolderOpen className="h-3 w-3 text-zinc-500" />
              <select
                value={activeNote.folderId}
                onChange={(e) => {
                  onUpdateNote(activeNote.id, { folderId: e.target.value })
                  onNotify(`已移至「${folderNameMap.get(e.target.value) || ''}」`, 'success')
                }}
                className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-[11px] text-zinc-200 outline-none focus:border-zinc-600"
                title="切换所属课程文件夹"
              >
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <span className="text-[10px] text-emerald-400/85">已同步至课程笔记</span>
          </div>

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
                    onClick={() => {
                      if (textPreview) setTextPreview(false)
                      setTimeout(() => textEditorRef.current?.openFormulaModal(), 0)
                    }}
                    className="inline-flex items-center gap-0.5 rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-1 text-[10px] font-medium text-sky-300 hover:bg-sky-500/20"
                    title="可视化 LaTeX 公式盒 (Ctrl+M)"
                  >
                    <Sigma className="h-3 w-3" />
                    公式
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (textPreview) setTextPreview(false)
                      setTimeout(() => textEditorRef.current?.openSymbolPicker(), 0)
                    }}
                    className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-1 text-[10px] font-medium text-zinc-300 hover:border-zinc-700 hover:text-white"
                    title="中文/英文搜索符号（也可直接敲 /）"
                  >
                    / 符号
                  </button>
                </div>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setTextPreview((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-1 text-[10px] font-medium transition ${
                      textPreview
                        ? 'bg-zinc-700 text-white'
                        : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                    }`}
                    title="切换 LaTeX 实时排版预览"
                  >
                    <Eye className="h-3 w-3" />
                    {textPreview ? '编辑' : '预览'}
                  </button>
                  <button
                    type="button"
                    onClick={handleExportTextMd}
                    className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                    title="导出 .md"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = activeNote.id
                      onSelectNote(null)
                      onDeleteNote(id)
                    }}
                    className="rounded p-1.5 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-300"
                    title="删除这篇笔记"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {textPreview ? (
                <div className="flex-1 overflow-y-auto p-4">
                  <MarkdownMathView
                    content={activeNote.content}
                    compact
                    emptyText="暂无内容，点右上角「编辑」继续记录"
                  />
                </div>
              ) : (
                <MathEnhancedTextarea
                  ref={textEditorRef}
                  value={activeNote.content}
                  onChange={(next) => onUpdateNote(activeNote.id, { content: next })}
                  pickerPlacement="inset-top"
                  showInlineMathPreview
                  placeholder="随手记点什么（输 / 搜符号，Ctrl+M 插公式）"
                  containerClassName="min-h-0 flex-1 overflow-hidden p-2.5"
                  className="min-h-[120px] flex-1 resize-none bg-transparent p-1 font-sans text-xs leading-6 text-zinc-100 placeholder-zinc-600 outline-none"
                />
              )}
            </div>
          ) : (
            /* Mode 2: Freehand Pen & Drawing Pad bound to this note */
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="space-y-1.5 border-b border-zinc-800/80 bg-[#13161f] px-2.5 py-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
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
                  onLostPointerCapture={handleCanvasPointerUp}
                  className={`h-full w-full touch-none ${
                    drawTool === 'eraser' ? 'cursor-cell' : 'cursor-crosshair'
                  }`}
                />
              </div>
            </div>
          )}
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
