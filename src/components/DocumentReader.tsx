import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit2,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Highlighter,
  Image as ImageIcon,
  Languages,
  Loader2,
  MessageSquare,
  MousePointer2,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Presentation,
  Server,
  Sigma,
  Square,
  Trash2,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { formatFileSize, getDocumentKindMeta } from '../lib/documents'
import { saveExportFile } from '../lib/export'
import { runTesseractOcr } from '../lib/ocr'
import {
  detectPreferredSpeechLang,
  playAcademicSpeech,
  prepareTextForSpeech,
  stopActiveSpeech,
  type SpeechLang,
} from '../lib/speech'
import {
  loadPdfFromFile,
  loadPdfFromUrl,
  renderPdfPageOffscreen,
  renderPdfPageToCanvas,
  renderPdfTextLayer,
  type LoadedPdf,
} from '../lib/pdf'
import {
  COLOR_ORDER,
  exportAnnotationsAsMarkdown,
  getDocumentReadingState,
  HIGHLIGHT_COLORS,
  saveDocumentReadingState,
} from '../lib/storage'
import type { MatchedGlossaryTerm } from '../lib/glossary'
import { translateText } from '../lib/translate'
import { MarkdownMathView } from './MarkdownMathView'
import { MathEnhancedTextarea, type MathTextareaHandle } from './MathEnhancedTextarea'
import type {
  AppSettings,
  BackendHealth,
  CourseDiscipline,
  DocumentAnnotation,
  DocumentItem,
  DocumentKind,
  GlossaryEntry,
  HighlightColor,
  NormalizedRect,
} from '../types'

type ReaderTool = 'browse' | 'translate' | 'annotate'

interface DocumentReaderProps {
  folderName: string
  courseDiscipline?: CourseDiscipline
  courseGlossary?: GlossaryEntry[]
  onAddGlossaryTerm?: (term: string, translation: string) => void
  activeDoc: DocumentItem
  isActive?: boolean
  localFile?: File
  annotations: DocumentAnnotation[]
  settings: AppSettings
  backendHealth: BackendHealth
  onUpdateDocument: (docId: string, patch: Partial<DocumentItem>) => void
  onChangeAnnotations: (docId: string, next: DocumentAnnotation[]) => void
  onOpenSettings: () => void
  onNotify: (msg: string, type?: 'info' | 'success' | 'error') => void
}

interface TranslatePopoverState {
  originalText: string
  translatedText: string
  provider?: string
  matchedTerms?: MatchedGlossaryTerm[]
  loading: boolean
  loadingLabel?: string
  error?: string
  rects: NormalizedRect[]
  textOffset?: { start: number; end: number }
  x: number
  y: number
}

interface DraftAnnotationPopover {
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

interface DragBox {
  startX: number
  startY: number
  currentX: number
  currentY: number
}

function KindIcon({ kind, className }: { kind: DocumentKind; className?: string }) {
  switch (kind) {
    case 'image':
      return <ImageIcon className={className} />
    case 'xlsx':
      return <FileSpreadsheet className={className} />
    case 'pptx':
      return <Presentation className={className} />
    case 'markdown':
    case 'text':
      return <FileCode2 className={className} />
    case 'epub':
      return <BookOpen className={className} />
    default:
      return <FileText className={className} />
  }
}

/** Merge tiny fragmented DOM client rects on the same line into crisp clean highlight bands */
function normalizeSelectionRects(
  clientRects: DOMRectList,
  surfaceRect: DOMRect,
): NormalizedRect[] {
  const raw: NormalizedRect[] = []
  for (let i = 0; i < clientRects.length; i++) {
    const r = clientRects[i]
    if (r.width < 2 || r.height < 2) continue
    const left = Math.max(0, Math.min(1, (r.left - surfaceRect.left) / surfaceRect.width))
    const top = Math.max(0, Math.min(1, (r.top - surfaceRect.top) / surfaceRect.height))
    const right = Math.max(0, Math.min(1, (r.right - surfaceRect.left) / surfaceRect.width))
    const bottom = Math.max(0, Math.min(1, (r.bottom - surfaceRect.top) / surfaceRect.height))
    if (right - left < 0.002 || bottom - top < 0.002) continue
    raw.push({ left, top, width: right - left, height: bottom - top })
  }

  if (raw.length <= 1) return raw

  // Sort top-to-bottom, left-to-right and merge overlapping spans on the same horizontal line
  raw.sort((a, b) => (Math.abs(a.top - b.top) < 0.008 ? a.left - b.left : a.top - b.top))
  const merged: NormalizedRect[] = []
  for (const r of raw) {
    const last = merged[merged.length - 1]
    if (
      last &&
      Math.abs(last.top - r.top) < 0.01 &&
      Math.abs(last.height - r.height) < 0.015 &&
      r.left <= last.left + last.width + 0.015
    ) {
      const right = Math.max(last.left + last.width, r.left + r.width)
      const bottom = Math.max(last.top + last.height, r.top + r.height)
      last.left = Math.min(last.left, r.left)
      last.top = Math.min(last.top, r.top)
      last.width = right - last.left
      last.height = bottom - last.top
    } else {
      merged.push({ ...r })
    }
  }
  return merged
}

/** Renders plain text / markdown source with non-destructive inline color highlights */
function HighlightedTextSurface({
  text,
  annotations,
  flashAnnotationId,
  onClickAnnotation,
}: {
  text: string
  annotations: DocumentAnnotation[]
  flashAnnotationId: string | null
  onClickAnnotation: (ann: DocumentAnnotation, x: number, y: number) => void
}) {
  const segments = useMemo(() => {
    const withOffsets = annotations
      .filter((a) => a.textOffset && a.textOffset.end > a.textOffset.start)
      .sort((a, b) => a.textOffset!.start - b.textOffset!.start)

    if (withOffsets.length === 0) {
      return [{ text, ann: null as DocumentAnnotation | null }]
    }

    const out: Array<{ text: string; ann: DocumentAnnotation | null }> = []
    let cursor = 0
    for (const ann of withOffsets) {
      const start = Math.max(cursor, Math.min(text.length, ann.textOffset!.start))
      const end = Math.max(start, Math.min(text.length, ann.textOffset!.end))
      if (start > cursor) {
        out.push({ text: text.slice(cursor, start), ann: null })
      }
      if (end > start) {
        out.push({ text: text.slice(start, end), ann })
        cursor = end
      }
    }
    if (cursor < text.length) {
      out.push({ text: text.slice(cursor), ann: null })
    }
    return out
  }, [text, annotations])

  return (
    <div className="whitespace-pre-wrap break-words font-sans text-[15px] leading-8 text-slate-200">
      {segments.map((seg, i) => {
        if (!seg.ann) return <span key={i}>{seg.text}</span>
        const palette = HIGHLIGHT_COLORS[seg.ann.color]
        const isFlashing = flashAnnotationId === seg.ann.id
        return (
          <mark
            key={seg.ann.id}
            onClick={(e) => {
              const sel = window.getSelection()?.toString().trim()
              if (sel) return
              e.stopPropagation()
              onClickAnnotation(seg.ann!, e.clientX, e.clientY)
            }}
            style={{
              backgroundColor: palette.overlayBg,
              borderBottom: `2px solid ${palette.overlayBorder}`,
              color: '#f8fafc',
            }}
            className={`cursor-pointer rounded-sm px-0.5 transition ${
              isFlashing ? 'ring-2 ring-white' : ''
            }`}
            title={seg.ann.comment || '点击查看/修改注释颜色'}
          >
            {seg.text}
          </mark>
        )
      })}
    </div>
  )
}

export function DocumentReader({
  folderName,
  courseDiscipline = 'general',
  courseGlossary = [],
  onAddGlossaryTerm,
  activeDoc,
  isActive = true,
  localFile,
  annotations,
  settings,
  backendHealth,
  onUpdateDocument,
  onChangeAnnotations,
  onOpenSettings,
  onNotify,
}: DocumentReaderProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const textLayerRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const visualSurfaceRef = useRef<HTMLDivElement>(null)
  const textContainerRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)

  const pendingScrollRef = useRef<{ top: number; left: number } | null>(null)
  const lastKnownScrollRef = useRef<{ top: number; left: number }>({ top: 0, left: 0 })
  const isRestoringRef = useRef(true)
  const scrollSaveTimerRef = useRef<number | null>(null)

  const [pdfDoc, setPdfDoc] = useState<LoadedPdf | null>(null)
  const [numPages, setNumPages] = useState(1)
  const [pageNumber, setPageNumber] = useState(1)
  const [scale, setScale] = useState(1.0)
  const [loadingDoc, setLoadingDoc] = useState(false)
  const [docError, setDocError] = useState<string | null>(null)
  const [pdfPageHasText, setPdfPageHasText] = useState(true)
  const [autoOcrStatus, setAutoOcrStatus] = useState<string | null>(null)

  // Minimalist tool state
  const [tool, setTool] = useState<ReaderTool>('browse')
  const [activeColor, setActiveColor] = useState<HighlightColor>('yellow')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [sidebarScope, setSidebarScope] = useState<'page' | 'all'>('all')
  const [colorFilter, setColorFilter] = useState<HighlightColor | 'all'>('all')
  const [flashAnnId, setFlashAnnId] = useState<string | null>(null)

  // Popovers & region drag box (for images / scanned pages)
  const [translatePopover, setTranslatePopover] = useState<TranslatePopoverState | null>(null)
  const [annotationPopover, setAnnotationPopover] = useState<DraftAnnotationPopover | null>(null)
  const annEditorRef = useRef<MathTextareaHandle>(null)
  const [copiedTranslate, setCopiedTranslate] = useState(false)
  const [addingGlossary, setAddingGlossary] = useState(false)
  const [quickTermDraft, setQuickTermDraft] = useState('')
  const [quickTransDraft, setQuickTransDraft] = useState('')
  const [dragBox, setDragBox] = useState<DragBox | null>(null)

  // Math-aware read-aloud state inside translation popover
  const [speechState, setSpeechState] = useState<'idle' | 'loading' | 'playing'>('idle')
  const [speechTarget, setSpeechTarget] = useState<'original' | 'translated' | null>(null)
  const [speechProvider, setSpeechProvider] = useState<'neural' | 'offline' | null>(null)
  const [speechLang, setSpeechLang] = useState<SpeechLang>('en')
  const [speechRate, setSpeechRate] = useState<0.85 | 1.0>(1.0)
  const lastSpokenSourceRef = useRef<string>('')

  const preparedOriginalSpeech = useMemo(() => {
    const raw = translatePopover?.originalText?.trim() || ''
    if (!raw) return null
    return prepareTextForSpeech(raw, speechLang)
  }, [translatePopover?.originalText, speechLang])

  const stopSpeechClean = useCallback(() => {
    stopActiveSpeech()
    setSpeechState('idle')
    setSpeechTarget(null)
    setSpeechProvider(null)
  }, [])

  // Stop speech cleanly whenever popover closes, selection changes, or reader unmounts
  useEffect(() => {
    const raw = translatePopover?.originalText?.trim() || ''
    if (!raw) {
      stopActiveSpeech()
      setSpeechState('idle')
      setSpeechTarget(null)
      setSpeechProvider(null)
      lastSpokenSourceRef.current = ''
      return
    }
    if (lastSpokenSourceRef.current !== raw) {
      lastSpokenSourceRef.current = raw
      stopActiveSpeech()
      setSpeechState('idle')
      setSpeechTarget(null)
      setSpeechProvider(null)
      setSpeechLang(detectPreferredSpeechLang(raw))
    }
  }, [translatePopover?.originalText])

  useEffect(() => {
    return () => {
      stopActiveSpeech()
    }
  }, [])

  const handleToggleSpeech = useCallback(
    (target: 'original' | 'translated', overrideLang?: SpeechLang, overrideRate?: 0.85 | 1.0) => {
      if (!translatePopover) return
      const isSameActive =
        speechTarget === target &&
        (speechState === 'loading' || speechState === 'playing') &&
        overrideLang === undefined &&
        overrideRate === undefined
      if (isSameActive) {
        stopSpeechClean()
        return
      }

      const text =
        target === 'original' ? translatePopover.originalText : translatePopover.translatedText
      if (!text.trim()) return

      const useLang =
        overrideLang ?? (target === 'original' ? speechLang : detectPreferredSpeechLang(text))
      const useRate = overrideRate ?? speechRate
      setSpeechTarget(target)

      void playAcademicSpeech({
        rawText: text,
        lang: useLang,
        rate: useRate,
        onStateChange: (nextState, provider) => {
          setSpeechState(nextState)
          if (provider) setSpeechProvider(provider)
          if (nextState === 'idle') {
            setSpeechTarget(null)
            setSpeechProvider(null)
          }
        },
        onError: (msg) => {
          onNotify(msg, 'error')
        },
      })
    },
    [translatePopover, speechTarget, speechState, speechLang, speechRate, stopSpeechClean, onNotify],
  )

  const translateReqRef = useRef(0)
  const autoOcrRanRef = useRef<Set<string>>(new Set())
  const popoverDragRef = useRef<{
    target: 'translate' | 'annotate'
    startX: number
    startY: number
    origX: number
    origY: number
  } | null>(null)

  // Drag handler for both Translate popover and Annotation popover (with blur / released-button guards)
  useEffect(() => {
    const clearDrag = () => {
      popoverDragRef.current = null
      setDragBox(null)
    }
    const onMove = (e: MouseEvent) => {
      const drag = popoverDragRef.current
      if (!drag) return
      if (e.buttons === 0) {
        popoverDragRef.current = null
        return
      }
      const dx = e.clientX - drag.startX
      const dy = e.clientY - drag.startY
      const nextX = Math.max(8, Math.min(drag.origX + dx, window.innerWidth - 140))
      const nextY = Math.max(8, Math.min(drag.origY + dy, window.innerHeight - 60))
      if (drag.target === 'translate') {
        setTranslatePopover((prev) => (prev ? { ...prev, x: nextX, y: nextY } : null))
      } else {
        setAnnotationPopover((prev) => (prev ? { ...prev, x: nextX, y: nextY } : null))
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

  const pageAnnotations = useMemo(
    () => annotations.filter((a) => a.pageNumber === pageNumber),
    [annotations, pageNumber],
  )

  const sidebarAnnotations = useMemo(() => {
    return annotations
      .filter((a) => (sidebarScope === 'page' ? a.pageNumber === pageNumber : true))
      .filter((a) => (colorFilter === 'all' ? true : a.color === colorFilter))
      .sort((a, b) => a.pageNumber - b.pageNumber)
  }, [annotations, sidebarScope, pageNumber, colorFilter])

  // Escape closes popovers or returns to browse mode (active tab only)
  useEffect(() => {
    if (!isActive) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (annotationPopover) setAnnotationPopover(null)
        else if (translatePopover) setTranslatePopover(null)
        else if (tool !== 'browse') setTool('browse')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isActive, annotationPopover, translatePopover, tool])

  const latestReadingRef = useRef({
    docId: activeDoc.id,
    pageNumber,
    scale,
    remember: settings.rememberReadingState,
  })
  latestReadingRef.current = {
    docId: activeDoc.id,
    pageNumber,
    scale,
    remember: settings.rememberReadingState,
  }

  const persistCurrentReadingState = useCallback(() => {
    const cur = latestReadingRef.current
    if (!cur.remember || isRestoringRef.current) return
    const scroller = scrollContainerRef.current
    const isVisible = Boolean(scroller && scroller.offsetParent !== null)
    const scrollTop = isVisible && scroller ? Math.round(scroller.scrollTop) : lastKnownScrollRef.current.top
    const scrollLeft = isVisible && scroller ? Math.round(scroller.scrollLeft) : lastKnownScrollRef.current.left
    if (isVisible) {
      lastKnownScrollRef.current = { top: scrollTop, left: scrollLeft }
    }
    saveDocumentReadingState(cur.docId, {
      pageNumber: cur.pageNumber,
      scale: cur.scale,
      scrollTop,
      scrollLeft,
    })
  }, [])

  const applyPendingScroll = useCallback(() => {
    const pending = pendingScrollRef.current
    const scroller = scrollContainerRef.current
    if (pending && scroller) {
      requestAnimationFrame(() => {
        if (!scrollContainerRef.current) return
        scrollContainerRef.current.scrollTo({
          top: pending.top,
          left: pending.left,
          behavior: 'auto',
        })
        lastKnownScrollRef.current = { top: pending.top, left: pending.left }
        pendingScrollRef.current = null
        isRestoringRef.current = false
      })
    } else {
      isRestoringRef.current = false
    }
  }, [])

  const handleReaderScroll = useCallback(() => {
    const scroller = scrollContainerRef.current
    if (scroller && scroller.offsetParent !== null) {
      lastKnownScrollRef.current = {
        top: Math.round(scroller.scrollTop),
        left: Math.round(scroller.scrollLeft),
      }
    }
    if (!latestReadingRef.current.remember || isRestoringRef.current) return
    if (scrollSaveTimerRef.current !== null) {
      window.clearTimeout(scrollSaveTimerRef.current)
    }
    scrollSaveTimerRef.current = window.setTimeout(() => {
      scrollSaveTimerRef.current = null
      persistCurrentReadingState()
    }, 180)
  }, [persistCurrentReadingState])

  // Persist immediately whenever pageNumber or scale changes (once initial restore completes)
  useEffect(() => {
    persistCurrentReadingState()
  }, [pageNumber, scale, persistCurrentReadingState])

  // Restore scroll position when switching back to a previously hidden tab (display:none resets scrollTop in Chromium)
  useEffect(() => {
    if (!isActive || isRestoringRef.current) return
    const scroller = scrollContainerRef.current
    if (!scroller) return
    const { top, left } = lastKnownScrollRef.current
    if (top > 0 || left > 0) {
      requestAnimationFrame(() => {
        scrollContainerRef.current?.scrollTo({ top, left, behavior: 'auto' })
      })
    }
  }, [isActive])

  // Flush final reading position when closing the tab, unmounting, or exiting the app
  useEffect(() => {
    const handleBeforeUnload = () => {
      persistCurrentReadingState()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
      if (scrollSaveTimerRef.current !== null) {
        window.clearTimeout(scrollSaveTimerRef.current)
      }
      persistCurrentReadingState()
    }
  }, [persistCurrentReadingState])

  // Load document on switch (and restore last reading position if enabled in Settings)
  useEffect(() => {
    if (!activeDoc) return
    let cancelled = false
    isRestoringRef.current = true
    setDocError(null)
    setPdfDoc(null)
    setTranslatePopover(null)
    setAnnotationPopover(null)
    setAutoOcrStatus(null)

    const saved = settings.rememberReadingState ? getDocumentReadingState(activeDoc.id) : null
    const restoredScale =
      saved && Number.isFinite(saved.scale) ? Math.min(2.6, Math.max(0.5, saved.scale)) : 1.0
    setScale(restoredScale)
    pendingScrollRef.current = saved
      ? { top: Math.max(0, saved.scrollTop || 0), left: Math.max(0, saved.scrollLeft || 0) }
      : { top: 0, left: 0 }

    if (activeDoc.kind === 'pdf') {
      setLoadingDoc(true)
      const load = async () => {
        try {
          const loaded = localFile
            ? await loadPdfFromFile(localFile)
            : await loadPdfFromUrl(activeDoc.url)
          if (cancelled) return
          const targetPage = saved
            ? Math.min(Math.max(1, Math.round(saved.pageNumber || 1)), loaded.numPages)
            : 1
          setPdfDoc(loaded)
          setNumPages(loaded.numPages)
          setPageNumber(targetPage)
        } catch (err) {
          if (!cancelled) {
            setDocError(err instanceof Error ? err.message : 'PDF 加载失败')
            isRestoringRef.current = false
          }
        } finally {
          if (!cancelled) setLoadingDoc(false)
        }
      }
      load()
    } else {
      setLoadingDoc(false)
      const backendPageCount = activeDoc.extractedPages
        ? Object.keys(activeDoc.extractedPages).length
        : 1
      const total = Math.max(1, backendPageCount)
      const targetPage = saved
        ? Math.min(Math.max(1, Math.round(saved.pageNumber || 1)), total)
        : 1
      setNumPages(total)
      setPageNumber(targetPage)
      if (activeDoc.kind !== 'image') {
        requestAnimationFrame(() => {
          if (!cancelled) applyPendingScroll()
        })
      }
    }

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc.id, activeDoc.kind, activeDoc.url, activeDoc.extractedPages, localFile])

  // Render PDF page + selectable text layer + automatic OCR when a PDF page is a scan
  useEffect(() => {
    if (
      activeDoc?.kind !== 'pdf' ||
      !pdfDoc ||
      !canvasRef.current ||
      pageNumber < 1 ||
      pageNumber > numPages
    ) {
      return
    }
    let cancelled = false
    let cancelTextLayer: (() => void) | null = null

    const run = async () => {
      try {
        await renderPdfPageToCanvas(pdfDoc, pageNumber, canvasRef.current!, scale)
        if (cancelled) return
        applyPendingScroll()
        if (textLayerRef.current) {
          const tl = await renderPdfTextLayer(pdfDoc, pageNumber, textLayerRef.current, scale)
          if (cancelled) {
            tl.cancel()
            return
          }
          cancelTextLayer = tl.cancel
          setPdfPageHasText(tl.hasText)

          // Automatic background OCR ONLY if page has no embedded text layer (scanned PDF)
          const ocrKey = `${activeDoc.id}:${pageNumber}`
          if (
            !tl.hasText &&
            !activeDoc.extractedPages?.[pageNumber] &&
            !autoOcrRanRef.current.has(ocrKey)
          ) {
            autoOcrRanRef.current.add(ocrKey)
            setAutoOcrStatus('检测到扫描页，正在后台自动 OCR 识别...')
            try {
              const offscreen = await renderPdfPageOffscreen(pdfDoc, pageNumber, 2.0)
              const ocrText = await runTesseractOcr(offscreen, settings.ocrLanguage, (p) => {
                if (!cancelled) setAutoOcrStatus(`自动 OCR 识别中 (${p.progress}%)...`)
              })
              if (!cancelled && ocrText) {
                onUpdateDocument(activeDoc.id, {
                  ingestStatus: 'ready',
                  extractedPages: {
                    ...(activeDoc.extractedPages ?? {}),
                    [pageNumber]: ocrText,
                  },
                })
                setAutoOcrStatus('扫描页自动 OCR 已完成')
                setTimeout(() => setAutoOcrStatus(null), 2500)
              } else if (!cancelled) {
                setAutoOcrStatus(null)
              }
            } catch {
              if (!cancelled) setAutoOcrStatus(null)
            }
          }
        }
      } catch (err) {
        if (!cancelled) console.error('PDF render failed:', err)
      }
    }

    run()
    return () => {
      cancelled = true
      cancelTextLayer?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc?.id, activeDoc?.kind, pdfDoc, pageNumber, numPages, scale])

  const clampPopoverPos = (clientX: number, clientY: number, width = 360, height = 250) => {
    const x = Math.max(16, Math.min(clientX - width / 2, window.innerWidth - width - 16))
    const preferBelow = clientY + 18 + height < window.innerHeight - 16
    const y = preferBelow ? clientY + 18 : Math.max(66, clientY - height - 16)
    return { x, y }
  }

  /** Run cursor-selection translation */
  const runSelectionTranslate = useCallback(
    async (
      quote: string,
      rects: NormalizedRect[],
      clientX: number,
      clientY: number,
      textOffset?: { start: number; end: number },
    ) => {
      const cleaned = quote.replace(/\s+\n/g, '\n').trim()
      if (!cleaned) return
      const reqId = ++translateReqRef.current
      const { x, y } = clampPopoverPos(clientX, clientY, 370, 230)

      setAnnotationPopover(null)
      setCopiedTranslate(false)
      setTranslatePopover({
        originalText: cleaned,
        translatedText: '',
        loading: true,
        loadingLabel: '正在翻译选中内容...',
        rects,
        textOffset,
        x,
        y,
      })

      try {
        const { translatedText, usedProvider, matchedTerms } = await translateText(
          cleaned,
          settings,
          backendHealth,
          { discipline: courseDiscipline, glossary: courseGlossary, courseName: folderName },
        )
        if (translateReqRef.current !== reqId) return
        setTranslatePopover({
          originalText: cleaned,
          translatedText,
          provider: usedProvider,
          matchedTerms,
          loading: false,
          rects,
          textOffset,
          x,
          y,
        })
      } catch (err) {
        if (translateReqRef.current !== reqId) return
        setTranslatePopover({
          originalText: cleaned,
          translatedText: '',
          loading: false,
          error: err instanceof Error ? err.message : '翻译失败',
          rects,
          textOffset,
          x,
          y,
        })
      }
    },
    [settings, backendHealth],
  )

  /** Open annotation creation popover right beside selection */
  const openCreateAnnotation = (
    quote: string,
    rects: NormalizedRect[],
    clientX: number,
    clientY: number,
    textOffset?: { start: number; end: number },
    prefillComment = '',
  ) => {
    const cleaned = quote.trim()
    if (!cleaned) return
    const { x, y } = clampPopoverPos(clientX, clientY, 360, 280)
    setTranslatePopover(null)
    setAnnotationPopover({
      mode: 'create',
      quote: cleaned,
      comment: prefillComment,
      color: activeColor,
      rects,
      textOffset,
      x,
      y,
    })
  }

  /** Open existing annotation popover to change color / edit comment / delete */
  const openEditAnnotation = (ann: DocumentAnnotation, clientX: number, clientY: number) => {
    const { x, y } = clampPopoverPos(clientX, clientY, 360, 280)
    setTranslatePopover(null)
    setAnnotationPopover({
      mode: 'edit',
      existingId: ann.id,
      quote: ann.quote,
      comment: ann.comment,
      color: ann.color,
      rects: ann.rects,
      textOffset: ann.textOffset,
      x,
      y,
    })
  }

  /** Compute plain-text character offset inside textContainerRef */
  const computeTextOffset = (range: Range): { start: number; end: number } | undefined => {
    const root = textContainerRef.current
    if (!root || !root.contains(range.startContainer)) return undefined
    try {
      const pre = document.createRange()
      pre.selectNodeContents(root)
      pre.setEnd(range.startContainer, range.startOffset)
      const start = pre.toString().length
      const end = start + range.toString().length
      return end > start ? { start, end } : undefined
    } catch {
      return undefined
    }
  }

  /** Handles text selection mouseup on PDF text layer OR Text/Markdown surface */
  const handleTextSelectionMouseUp = (e: React.MouseEvent) => {
    if (tool === 'browse') return
    if (useAreaDragMode) return

    const sel = window.getSelection()
    const quote = sel?.toString().trim() ?? ''
    if (!quote || !sel || sel.rangeCount === 0) return

    const range = sel.getRangeAt(0)
    const rangeRect = range.getBoundingClientRect()
    const anchorX = rangeRect.width > 0 ? rangeRect.left + rangeRect.width / 2 : e.clientX
    const anchorY = rangeRect.height > 0 ? rangeRect.bottom : e.clientY

    let rects: NormalizedRect[] = []
    if (activeDoc?.kind === 'pdf' && visualSurfaceRef.current) {
      rects = normalizeSelectionRects(
        range.getClientRects(),
        visualSurfaceRef.current.getBoundingClientRect(),
      )
    }
    const textOffset = activeDoc?.kind !== 'pdf' ? computeTextOffset(range) : undefined

    if (tool === 'translate') {
      runSelectionTranslate(quote, rects, anchorX, anchorY, textOffset)
    } else if (tool === 'annotate') {
      openCreateAnnotation(quote, rects, anchorX, anchorY, textOffset)
    }
  }

  /** Clicking directly on an existing PDF color highlight opens its Edit/Recolor popover */
  const handlePdfSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const sel = window.getSelection()?.toString().trim()
    if (sel) return // User just finished drag-selecting text
    if (!visualSurfaceRef.current || pageAnnotations.length === 0) return

    const rect = visualSurfaceRef.current.getBoundingClientRect()
    const relX = (e.clientX - rect.left) / rect.width
    const relY = (e.clientY - rect.top) / rect.height

    const hit = pageAnnotations.find((ann) =>
      ann.rects.some(
        (r) =>
          relX >= r.left - 0.004 &&
          relX <= r.left + r.width + 0.004 &&
          relY >= r.top - 0.004 &&
          relY <= r.top + r.height + 0.004,
      ),
    )
    if (hit) {
      openEditAnnotation(hit, e.clientX, e.clientY)
    }
  }

  // Use region box drag automatically on Images or Scanned PDF pages (when no text layer exists)
  const useAreaDragMode =
    tool !== 'browse' &&
    (activeDoc?.kind === 'image' || (activeDoc?.kind === 'pdf' && !pdfPageHasText))

  const handleSurfaceMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!useAreaDragMode || !visualSurfaceRef.current) return
    const rect = visualSurfaceRef.current.getBoundingClientRect()
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width))
    const y = Math.max(0, Math.min(e.clientY - rect.top, rect.height))
    setDragBox({ startX: x, startY: y, currentX: x, currentY: y })
  }

  const handleSurfaceMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragBox || !visualSurfaceRef.current) return
    const rect = visualSurfaceRef.current.getBoundingClientRect()
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width))
    const y = Math.max(0, Math.min(e.clientY - rect.top, rect.height))
    setDragBox((prev) => (prev ? { ...prev, currentX: x, currentY: y } : null))
  }

  const handleSurfaceMouseUp = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragBox || !visualSurfaceRef.current) return
    const surfaceRect = visualSurfaceRef.current.getBoundingClientRect()
    const leftPx = Math.min(dragBox.startX, dragBox.currentX)
    const topPx = Math.min(dragBox.startY, dragBox.currentY)
    const wPx = Math.abs(dragBox.currentX - dragBox.startX)
    const hPx = Math.abs(dragBox.currentY - dragBox.startY)
    setDragBox(null)

    if (wPx < 14 || hPx < 14) return

    const normRect: NormalizedRect = {
      left: leftPx / surfaceRect.width,
      top: topPx / surfaceRect.height,
      width: wPx / surfaceRect.width,
      height: hPx / surfaceRect.height,
    }

    if (tool === 'annotate') {
      openCreateAnnotation('区域标注', [normRect], e.clientX, e.clientY)
      return
    }

    if (tool === 'translate') {
      const reqId = ++translateReqRef.current
      const { x, y } = clampPopoverPos(e.clientX, e.clientY, 370, 230)
      setTranslatePopover({
        originalText: '',
        translatedText: '',
        loading: true,
        loadingLabel: '正在自动识别选中区域...',
        rects: [normRect],
        x,
        y,
      })
      try {
        const cropCanvas = document.createElement('canvas')
        const ctx = cropCanvas.getContext('2d')
        if (!ctx) throw new Error('画布初始化失败')

        if (activeDoc?.kind === 'pdf' && canvasRef.current) {
          const src = canvasRef.current
          const rx = src.width / surfaceRect.width
          const ry = src.height / surfaceRect.height
          cropCanvas.width = Math.max(1, Math.floor(wPx * rx))
          cropCanvas.height = Math.max(1, Math.floor(hPx * ry))
          ctx.drawImage(src, leftPx * rx, topPx * ry, wPx * rx, hPx * ry, 0, 0, cropCanvas.width, cropCanvas.height)
        } else if (activeDoc?.kind === 'image' && imageRef.current) {
          const img = imageRef.current
          const rx = img.naturalWidth / surfaceRect.width
          const ry = img.naturalHeight / surfaceRect.height
          cropCanvas.width = Math.max(1, Math.floor(wPx * rx))
          cropCanvas.height = Math.max(1, Math.floor(hPx * ry))
          ctx.drawImage(img, leftPx * rx, topPx * ry, wPx * rx, hPx * ry, 0, 0, cropCanvas.width, cropCanvas.height)
        }

        const ocrText = await runTesseractOcr(cropCanvas, settings.ocrLanguage)
        if (translateReqRef.current !== reqId) return
        if (!ocrText.trim()) {
          setTranslatePopover({
            originalText: '',
            translatedText: '',
            loading: false,
            error: '该区域未识别到清晰文字，请放大页面后重试。',
            rects: [normRect],
            x,
            y,
          })
          return
        }
        const { translatedText, usedProvider, matchedTerms } = await translateText(
          ocrText,
          settings,
          backendHealth,
          { discipline: courseDiscipline, glossary: courseGlossary, courseName: folderName },
        )
        if (translateReqRef.current !== reqId) return
        setTranslatePopover({
          originalText: ocrText,
          translatedText,
          provider: usedProvider,
          matchedTerms,
          loading: false,
          rects: [normRect],
          x,
          y,
        })
      } catch (err) {
        if (translateReqRef.current !== reqId) return
        setTranslatePopover({
          originalText: '',
          translatedText: '',
          loading: false,
          error: err instanceof Error ? err.message : '区域识别翻译失败',
          rects: [normRect],
          x,
          y,
        })
      }
    }
  }

  /** Save new or edited annotation (never modifies source file) */
  const saveAnnotationPopover = () => {
    if (!activeDoc || !annotationPopover) return
    const now = new Date().toISOString()

    if (annotationPopover.mode === 'edit' && annotationPopover.existingId) {
      const next = annotations.map((a) =>
        a.id === annotationPopover.existingId
          ? {
              ...a,
              color: annotationPopover.color,
              comment: annotationPopover.comment.trim(),
              updatedAt: now,
            }
          : a,
      )
      onChangeAnnotations(activeDoc.id, next)
      onNotify('注释已更新（仅保存在页面，源文件未更改）', 'success')
    } else {
      const created: DocumentAnnotation = {
        id: `ann-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        docId: activeDoc.id,
        pageNumber,
        quote: annotationPopover.quote,
        comment: annotationPopover.comment.trim(),
        color: annotationPopover.color,
        rects: annotationPopover.rects,
        textOffset: annotationPopover.textOffset,
        createdAt: now,
        updatedAt: now,
      }
      onChangeAnnotations(activeDoc.id, [created, ...annotations])
      onNotify('已添加彩色高亮注释（源文件保持只读）', 'success')
    }

    setAnnotationPopover(null)
    window.getSelection()?.removeAllRanges()
  }

  const updateAnnotationColorDirect = (annId: string, color: HighlightColor) => {
    if (!activeDoc) return
    const next = annotations.map((a) =>
      a.id === annId ? { ...a, color, updatedAt: new Date().toISOString() } : a,
    )
    onChangeAnnotations(activeDoc.id, next)
    if (annotationPopover?.existingId === annId) {
      setAnnotationPopover((prev) => (prev ? { ...prev, color } : null))
    }
  }

  const deleteAnnotation = (annId: string) => {
    if (!activeDoc) return
    onChangeAnnotations(
      activeDoc.id,
      annotations.filter((a) => a.id !== annId),
    )
    if (annotationPopover?.existingId === annId) {
      setAnnotationPopover(null)
    }
    onNotify('已删除该条注释', 'info')
  }

  const jumpToAnnotation = (ann: DocumentAnnotation) => {
    if (ann.pageNumber !== pageNumber) {
      setPageNumber(ann.pageNumber)
    }
    setFlashAnnId(ann.id)
    setTimeout(() => setFlashAnnId((curr) => (curr === ann.id ? null : curr)), 1600)
  }

  const handleExportAnnotations = async () => {
    if (!activeDoc || annotations.length === 0) return
    const md = exportAnnotationsAsMarkdown(activeDoc.title, activeDoc.fileName, annotations)
    const res = await saveExportFile({
      fileName: `${activeDoc.title}-annotations.md`,
      content: md,
      mimeType: 'text/markdown;charset=utf-8',
      settings,
    })
    onNotify(
      res.savedPath ? `已导出至 ${res.savedPath}` : '已导出注释 Markdown',
      'success',
    )
  }

  const textBodyForCurrentDoc = useMemo(() => {
    if (!activeDoc) return ''
    if (activeDoc.extractedPages?.[pageNumber]) return activeDoc.extractedPages[pageNumber]
    if (activeDoc.rawText) return activeDoc.rawText
    return ''
  }, [activeDoc, pageNumber])

  const activeMeta = activeDoc ? getDocumentKindMeta(activeDoc.kind) : null

  return (
    <div className="relative flex h-[calc(100vh-48px)] flex-col bg-[#0c0e12]">
      {/* Minimalist Production Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/90 bg-[#111318] px-4 py-2">
        {/* Clean Course / File Breadcrumb */}
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <span className="hidden shrink-0 rounded bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-zinc-400 sm:inline">
            {folderName}
          </span>
          <span className="hidden text-zinc-600 sm:inline">/</span>
          <span className="max-w-[220px] truncate font-medium text-zinc-100 sm:max-w-xs">
            {activeDoc.title}
          </span>
          {activeMeta && (
            <span className="hidden rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400 md:inline">
              {activeMeta.label}
            </span>
          )}
        </div>

        {/* Center Minimalist 3-Mode Control: Browse | Translate | Annotate (+ Color Picker) */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-slate-800 bg-slate-900/90 p-0.5 text-xs">
            <button
              onClick={() => {
                setTool('browse')
                setTranslatePopover(null)
                setAnnotationPopover(null)
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
                tool === 'browse'
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <MousePointer2 className="h-3.5 w-3.5" />
              浏览
            </button>

            <button
              onClick={() => {
                const next = tool === 'translate' ? 'browse' : 'translate'
                setTool(next)
                setAnnotationPopover(null)
                if (next === 'translate') {
                  onNotify('翻译模式已开启：用光标选取任意文字即刻翻译', 'info')
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                tool === 'translate'
                  ? 'bg-sky-500 text-slate-950 shadow-sm shadow-sky-500/40'
                  : 'text-sky-300 hover:bg-sky-500/10'
              }`}
            >
              <Languages className="h-3.5 w-3.5" />
              翻译
            </button>

            <button
              onClick={() => {
                const next = tool === 'annotate' ? 'browse' : 'annotate'
                setTool(next)
                setTranslatePopover(null)
                if (next === 'annotate') {
                  onNotify('注释模式已开启：用光标选取文字后添加彩色高亮注释', 'info')
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                tool === 'annotate'
                  ? 'bg-amber-400 text-slate-950 shadow-sm shadow-amber-400/40'
                  : 'text-amber-300 hover:bg-amber-400/10'
              }`}
            >
              <Highlighter className="h-3.5 w-3.5" />
              注释
            </button>
          </div>

          {/* Inline Color Swatch Selector when Annotate Mode is active */}
          {tool === 'annotate' && (
            <div
              className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 px-2.5 py-1.5"
              title="选择高亮颜色"
            >
              {COLOR_ORDER.map((c) => (
                <button
                  key={c}
                  onClick={() => setActiveColor(c)}
                  style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatch }}
                  className={`h-4 w-4 rounded-full transition ${
                    activeColor === c
                      ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-slate-900'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                  title={HIGHLIGHT_COLORS[c].name}
                />
              ))}
            </div>
          )}
        </div>

        {/* Page, Zoom, and Annotations Sidebar Toggle */}
        <div className="flex items-center gap-1.5">
          {numPages > 1 && (
            <div className="flex items-center gap-0.5 rounded-xl border border-slate-800 bg-slate-900 px-1 py-1 text-xs">
              <button
                disabled={pageNumber <= 1}
                onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <input
                type="number"
                min={1}
                max={numPages}
                value={pageNumber}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  if (v >= 1 && v <= numPages) setPageNumber(v)
                }}
                className="w-9 bg-transparent text-center font-mono text-xs text-white outline-none"
              />
              <span className="pr-1 text-slate-500">/ {numPages}</span>
              <button
                disabled={pageNumber >= numPages}
                onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {(activeDoc?.kind === 'pdf' || activeDoc?.kind === 'image') && (
            <div className="hidden items-center gap-0.5 rounded-xl border border-slate-800 bg-slate-900 px-1 py-1 text-xs sm:flex">
              <button
                onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.15).toFixed(2))))}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-10 text-center font-mono text-[11px] text-slate-300">
                {Math.round(scale * 100)}%
              </span>
              <button
                onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              sidebarOpen
                ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
            }`}
            title="展开/收起注释栏"
          >
            {sidebarOpen ? (
              <PanelRightClose className="h-3.5 w-3.5" />
            ) : (
              <PanelRightOpen className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">注释</span>
            <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200">
              {annotations.length}
            </span>
          </button>
        </div>
      </div>

      {/* Minimal Active Tool Indicator */}
      {tool !== 'browse' && (
        <div
          className={`flex items-center justify-between px-4 py-1 text-[11px] ${
            tool === 'translate'
              ? 'border-b border-sky-500/20 bg-sky-950/35 text-sky-200'
              : 'border-b border-amber-500/20 bg-amber-950/30 text-amber-200'
          }`}
        >
          <span>
            {tool === 'translate'
              ? useAreaDragMode
                ? '翻译模式 · 框选区域'
                : '翻译模式 · 划词选字'
              : useAreaDragMode
                ? '注释模式 · 框选高亮'
                : '注释模式 · 划词高亮'}
          </span>
          <button
            onClick={() => setTool('browse')}
            className="rounded px-2 py-0.5 opacity-80 hover:bg-white/10 hover:opacity-100"
          >
            退出 (Esc)
          </button>
        </div>
      )}

      {/* Main Reader Surface + Collapsible Annotations Sidebar */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Document Canvas / Text Area */}
        <div
          ref={scrollContainerRef}
          onScroll={handleReaderScroll}
          onMouseUp={handleTextSelectionMouseUp}
          className="relative flex flex-1 flex-col overflow-auto p-6"
        >
          {loadingDoc ? (
            <div className="m-auto flex flex-col items-center gap-3 text-sm text-slate-400">
              <Loader2 className="h-7 w-7 animate-spin text-indigo-400" />
              正在打开文档...
            </div>
          ) : docError ? (
            <div className="m-auto max-w-md rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 text-center text-sm text-rose-300">
              {docError}
            </div>
          ) : activeDoc.kind === 'pdf' ? (
            <div
              ref={visualSurfaceRef}
              onClick={handlePdfSurfaceClick}
              onMouseDown={handleSurfaceMouseDown}
              onMouseMove={handleSurfaceMouseMove}
              onMouseUp={handleSurfaceMouseUp}
              className={`relative mx-auto my-auto select-none ${
                useAreaDragMode ? 'cursor-crosshair' : ''
              }`}
            >
              <canvas
                ref={canvasRef}
                className="block rounded-xl bg-white shadow-2xl shadow-black/75 ring-1 ring-slate-700/70"
              />

              {/* Non-Destructive In-Place Color Highlight Overlay (multiply blend keeps PDF text razor-sharp) */}
              <div className="pointer-events-none absolute inset-0 z-[6] overflow-hidden rounded-xl">
                {pageAnnotations.map((ann) => {
                  const palette = HIGHLIGHT_COLORS[ann.color]
                  const isFlashing = flashAnnId === ann.id
                  return (
                    <div key={ann.id}>
                      {ann.rects.map((r, idx) => (
                        <div
                          key={idx}
                          style={{
                            left: `${r.left * 100}%`,
                            top: `${r.top * 100}%`,
                            width: `${r.width * 100}%`,
                            height: `${r.height * 100}%`,
                            backgroundColor: palette.overlayBg,
                            borderBottom: `2px solid ${palette.overlayBorder}`,
                            mixBlendMode: 'multiply',
                          }}
                          className={`absolute rounded-[3px] transition-all duration-200 ${
                            isFlashing ? 'ring-2 ring-indigo-500' : ''
                          }`}
                        />
                      ))}
                    </div>
                  )
                })}
              </div>

              {/* Official PDF.js Selectable Text Layer */}
              <div
                ref={textLayerRef}
                className={`qs-text-layer ${tool !== 'browse' ? 'translate-active' : ''} ${
                  useAreaDragMode ? 'pointer-events-none' : ''
                }`}
              />

              {/* Subtle Interactive Pin Badges on Highlighted Annotations */}
              <div className="pointer-events-none absolute inset-0 z-[14]">
                {pageAnnotations.map((ann) => {
                  const first = ann.rects[0]
                  if (!first) return null
                  const palette = HIGHLIGHT_COLORS[ann.color]
                  return (
                    <button
                      key={`pin-${ann.id}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        openEditAnnotation(ann, e.clientX, e.clientY)
                      }}
                      style={{
                        left: `${Math.min(97, (first.left + first.width) * 100)}%`,
                        top: `${Math.max(0.5, first.top * 100 - 0.8)}%`,
                        backgroundColor: palette.swatch,
                      }}
                      className="pointer-events-auto absolute flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-slate-950 shadow-md ring-2 ring-slate-950/70 transition hover:scale-125"
                      title={ann.comment ? `注释：${ann.comment}` : '点击修改高亮颜色或添加注释'}
                    >
                      <MessageSquare className="h-2.5 w-2.5 fill-current" />
                    </button>
                  )
                })}
              </div>

              {/* Region Drag Box (for scanned PDFs) */}
              {dragBox && (
                <div
                  className="pointer-events-none absolute z-20 rounded border-2 border-dashed border-sky-400 bg-sky-400/20"
                  style={{
                    left: Math.min(dragBox.startX, dragBox.currentX),
                    top: Math.min(dragBox.startY, dragBox.currentY),
                    width: Math.abs(dragBox.currentX - dragBox.startX),
                    height: Math.abs(dragBox.currentY - dragBox.startY),
                  }}
                />
              )}
            </div>
          ) : activeDoc.kind === 'image' ? (
            <div
              ref={visualSurfaceRef}
              onClick={handlePdfSurfaceClick}
              onMouseDown={handleSurfaceMouseDown}
              onMouseMove={handleSurfaceMouseMove}
              onMouseUp={handleSurfaceMouseUp}
              className={`relative mx-auto my-auto select-none ${
                useAreaDragMode ? 'cursor-crosshair' : ''
              }`}
            >
              <img
                ref={imageRef}
                onLoad={applyPendingScroll}
                src={activeDoc.objectUrl || activeDoc.url}
                alt={activeDoc.title}
                draggable={false}
                style={{ width: `${Math.round(scale * 100)}%`, minWidth: 280 }}
                className="block max-w-full rounded-xl shadow-2xl ring-1 ring-slate-700/70"
              />
              {/* Color Highlight Overlays on Image */}
              <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-xl">
                {pageAnnotations.map((ann) => {
                  const palette = HIGHLIGHT_COLORS[ann.color]
                  return ann.rects.map((r, idx) => (
                    <div
                      key={`${ann.id}-${idx}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        openEditAnnotation(ann, e.clientX, e.clientY)
                      }}
                      style={{
                        left: `${r.left * 100}%`,
                        top: `${r.top * 100}%`,
                        width: `${r.width * 100}%`,
                        height: `${r.height * 100}%`,
                        backgroundColor: palette.overlayBg,
                        border: `2px solid ${palette.overlayBorder}`,
                      }}
                      className="pointer-events-auto absolute cursor-pointer rounded"
                    />
                  ))
                })}
              </div>
              {dragBox && (
                <div
                  className="pointer-events-none absolute z-20 rounded border-2 border-dashed border-sky-400 bg-sky-400/20"
                  style={{
                    left: Math.min(dragBox.startX, dragBox.currentX),
                    top: Math.min(dragBox.startY, dragBox.currentY),
                    width: Math.abs(dragBox.currentX - dragBox.startX),
                    height: Math.abs(dragBox.currentY - dragBox.startY),
                  }}
                />
              )}
            </div>
          ) : textBodyForCurrentDoc ? (
            /* Markdown / TXT / Backend-Parsed Office & EPUB Surface with In-Place Color Highlights */
            <div
              ref={textContainerRef}
              className="mx-auto w-full max-w-3xl cursor-text select-text rounded-2xl border border-slate-800/90 bg-slate-900/55 p-8 shadow-xl"
            >
              <HighlightedTextSurface
                text={textBodyForCurrentDoc}
                annotations={pageAnnotations}
                flashAnnotationId={flashAnnId}
                onClickAnnotation={openEditAnnotation}
              />
            </div>
          ) : (
            /* Office / EPUB waiting for Codex backend auto-ingest */
            <div className="m-auto w-full max-w-md space-y-5 rounded-3xl border border-slate-800 bg-slate-900/70 p-7 text-center shadow-2xl">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
                <KindIcon kind={activeDoc.kind} className="h-7 w-7" />
              </div>
              <div>
                <span
                  className={`inline-block rounded-lg border px-2.5 py-0.5 text-xs font-semibold ${activeMeta?.badgeClass}`}
                >
                  {activeMeta?.label}
                </span>
                <h3 className="mt-3 text-base font-bold text-white">{activeDoc.fileName}</h3>
                <p className="mt-1 text-xs text-slate-400">
                  {formatFileSize(activeDoc.sizeBytes)}
                </p>
              </div>
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-left text-xs leading-relaxed text-amber-200">
                <div className="flex items-center gap-2 font-semibold">
                  <Server className="h-4 w-4 shrink-0" />
                  需连接本地解析服务
                </div>
                <p className="mt-1.5 opacity-90">
                  Word / PPT / Excel / EPUB 文档解析需启用本地服务，请在「设置 → 本地服务连接」中检查连接状态。
                </p>
              </div>
              <button
                onClick={onOpenSettings}
                className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-white hover:bg-slate-700"
              >
                查看后端接入配置
              </button>
            </div>
          )}

          {/* Subtle Auto-OCR Background Status Pill */}
          {(autoOcrStatus || activeDoc?.ingestStatus === 'processing') && (
            <div className="pointer-events-none fixed bottom-5 left-5 z-30 inline-flex items-center gap-2 rounded-full border border-indigo-500/35 bg-slate-950/90 px-3.5 py-1.5 text-xs text-indigo-200 shadow-lg backdrop-blur">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
              <span>{autoOcrStatus || activeDoc?.ingestMessage || '导入自动识别中...'}</span>
            </div>
          )}
        </div>

        {/* Collapsible Minimalist Annotations Sidebar */}
        {sidebarOpen && (
          <aside className="flex w-80 shrink-0 flex-col border-l border-slate-800/80 bg-slate-950/90">
            <div className="space-y-2.5 border-b border-slate-800/80 p-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold tracking-wide text-white">
                  页面注释 ({annotations.length})
                </h2>
                <div className="flex items-center gap-1">
                  <button
                    onClick={(e) =>
                      openCreateAnnotation(`第 ${pageNumber} 页自由笔记`, [], e.clientX - 180, e.clientY + 12)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 hover:border-slate-700 hover:text-white"
                    title="直接记录一条当前页笔记"
                  >
                    <Plus className="h-3 w-3" />
                    记一笔
                  </button>
                  <button
                    disabled={annotations.length === 0}
                    onClick={handleExportAnnotations}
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
                    onClick={() => setSidebarScope('all')}
                    className={`rounded-md px-2 py-0.5 transition ${
                      sidebarScope === 'all' ? 'bg-slate-700 text-white' : 'text-slate-400'
                    }`}
                  >
                    全部
                  </button>
                  <button
                    onClick={() => setSidebarScope('page')}
                    className={`rounded-md px-2 py-0.5 transition ${
                      sidebarScope === 'page' ? 'bg-slate-700 text-white' : 'text-slate-400'
                    }`}
                  >
                    第 {pageNumber} 页
                  </button>
                </div>

                {/* Color filter dots */}
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setColorFilter('all')}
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
                      onClick={() => setColorFilter(colorFilter === c ? 'all' : c)}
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
                      onClick={() => jumpToAnnotation(ann)}
                      style={{ borderLeftColor: palette.swatch }}
                      className="group cursor-pointer rounded-xl border border-slate-800/90 border-l-[3px] bg-slate-900/60 p-3 transition hover:border-slate-700 hover:bg-slate-900"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-400">
                          第 {ann.pageNumber} 页
                        </span>
                        {/* Quick inline color change dots */}
                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {COLOR_ORDER.map((c) => (
                            <button
                              key={c}
                              onClick={() => updateAnnotationColorDirect(ann.id, c)}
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
                            onClick={(e) => openEditAnnotation(ann, e.clientX - 160, e.clientY)}
                            className="ml-1 rounded p-0.5 text-slate-500 hover:text-slate-100"
                            title="编辑注释内容"
                          >
                            <Edit2 className="h-3 w-3" />
                          </button>
                          <button
                            onClick={() => deleteAnnotation(ann.id)}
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
        )}
      </div>

      {/* Floating Cursor-Selection Translation Popover (Draggable) */}
      {translatePopover && (
        <div
          style={{ left: translatePopover.x, top: translatePopover.y }}
          className="fixed z-50 w-[370px] max-w-[calc(100vw-2rem)] rounded-2xl border border-sky-400/40 bg-slate-950/95 p-4 shadow-2xl shadow-black/80 backdrop-blur-xl"
        >
          <div
            onMouseDown={(e) => {
              popoverDragRef.current = {
                target: 'translate',
                startX: e.clientX,
                startY: e.clientY,
                origX: translatePopover.x,
                origY: translatePopover.y,
              }
            }}
            className="flex cursor-grab items-center justify-between border-b border-slate-800 pb-2 select-none active:cursor-grabbing"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
              <Languages className="h-4 w-4" />
              <span>划词翻译</span>
              {translatePopover.provider && (
                <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-200">
                  {translatePopover.provider}
                </span>
              )}
            </div>
            <button
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => setTranslatePopover(null)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {translatePopover.originalText && (
            <div className="mt-2.5 rounded-lg bg-slate-900/80 px-2.5 py-2">
              <div className="max-h-16 overflow-y-auto text-[11px] leading-relaxed text-slate-300">
                {translatePopover.originalText}
              </div>

              {/* Clean Read-Aloud & Math Pronunciation Controls */}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-800/80 pt-1.5 text-[10.5px]">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleToggleSpeech('original')}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium transition ${
                      speechTarget === 'original' && speechState !== 'idle'
                        ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                        : 'border-slate-700/90 bg-slate-950/80 text-slate-200 hover:border-sky-500/40 hover:text-sky-200'
                    }`}
                    title="朗读所选原文（自动识别数学符号与希腊字母读法）"
                  >
                    {speechTarget === 'original' && speechState === 'loading' ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin text-sky-400" />
                        <span>加载中...</span>
                      </>
                    ) : speechTarget === 'original' && speechState === 'playing' ? (
                      <>
                        <Square className="h-2.5 w-2.5 fill-current text-sky-300" />
                        <span>停止朗读</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3 w-3 text-sky-400" />
                        <span>朗读原文</span>
                      </>
                    )}
                  </button>

                  {/* EN / 中文 pronunciation switch (essential for self-studying math symbols) */}
                  <div className="inline-flex rounded-md border border-slate-800 bg-slate-950/90 p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => {
                        setSpeechLang('en')
                        if (speechTarget === 'original' && speechState !== 'idle') {
                          handleToggleSpeech('original', 'en')
                        }
                      }}
                      className={`rounded px-1.5 py-0.5 transition ${
                        speechLang === 'en'
                          ? 'bg-sky-500/25 text-sky-200 font-medium'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                      title="英文学术读法（如 for all, lambda, partial f with respect to x）"
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSpeechLang('zh')
                        if (speechTarget === 'original' && speechState !== 'idle') {
                          handleToggleSpeech('original', 'zh')
                        }
                      }}
                      className={`rounded px-1.5 py-0.5 transition ${
                        speechLang === 'zh'
                          ? 'bg-sky-500/25 text-sky-200 font-medium'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                      title="中文数学读法（如 对任意、拉姆达、偏导）"
                    >
                      中
                    </button>
                  </div>

                  {/* Slow / Normal speed toggle for follow-along pronunciation */}
                  <button
                    type="button"
                    onClick={() => {
                      const nextRate = speechRate === 1.0 ? 0.85 : 1.0
                      setSpeechRate(nextRate)
                      if (speechTarget === 'original' && speechState !== 'idle') {
                        handleToggleSpeech('original', speechLang, nextRate)
                      }
                    }}
                    className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] transition ${
                      speechRate === 0.85
                        ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                        : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200'
                    }`}
                    title="切换慢速跟读 (0.85x) / 常速 (1.0x)"
                  >
                    {speechRate === 0.85 ? '0.85× 慢' : '1.0×'}
                  </button>
                </div>

                {speechTarget === 'original' && speechState === 'playing' && speechProvider && (
                  <span className="text-[10px] text-emerald-400/90">
                    {speechProvider === 'neural' ? '神经语音' : '离线语音'}
                  </span>
                )}
              </div>

              {/* Automatic Math / Greek Symbol Pronunciation Guide */}
              {preparedOriginalSpeech?.hasMath && (
                <div className="mt-2 rounded-md border border-indigo-400/20 bg-indigo-950/30 px-2 py-1.5 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-indigo-300/90">
                    <span className="font-medium">
                      公式口语读法（{speechLang === 'en' ? '英文学术交流' : '中文读法'}）
                    </span>
                  </div>
                  <p className="text-[11px] leading-snug text-indigo-100/90">
                    “{preparedOriginalSpeech.displayText}”
                  </p>
                  {preparedOriginalSpeech.symbolNotes.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {preparedOriginalSpeech.symbolNotes.map((n) => (
                        <span
                          key={n.symbol}
                          className="rounded border border-indigo-400/20 bg-slate-950/70 px-1.5 py-0.5 text-[10px] text-slate-200"
                        >
                          <strong className="text-indigo-300">{n.symbol}</strong>{' '}
                          {speechLang === 'en' ? (
                            <>
                              {n.en}
                              {n.ipa ? <span className="text-slate-400"> {n.ipa}</span> : null}
                            </>
                          ) : (
                            <>
                              {n.zh}
                              <span className="text-slate-400"> ({n.en})</span>
                            </>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="mt-3 min-h-[48px]">
            {translatePopover.loading ? (
              <div className="flex items-center gap-2 py-2 text-xs text-sky-200">
                <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                <span>{translatePopover.loadingLabel || '翻译中...'}</span>
              </div>
            ) : translatePopover.error ? (
              <p className="rounded-lg bg-rose-500/10 p-2.5 text-xs text-rose-300">
                {translatePopover.error}
              </p>
            ) : (
              <div className="max-h-44 overflow-y-auto text-sm leading-relaxed text-white">
                {translatePopover.translatedText}
              </div>
            )}
          </div>

          {!translatePopover.loading &&
            !translatePopover.error &&
            translatePopover.matchedTerms &&
            translatePopover.matchedTerms.length > 0 && (
              <div className="mt-2.5 rounded-lg border border-sky-500/20 bg-sky-500/5 px-2.5 py-2">
                <div className="mb-1 text-[10px] font-medium text-sky-300/90">
                  本课专业术语对照
                </div>
                <div className="flex flex-wrap gap-1">
                  {translatePopover.matchedTerms.map((m) => (
                    <span
                      key={m.term}
                      className="rounded border border-sky-500/25 bg-slate-900/90 px-1.5 py-0.5 text-[10px] text-slate-200"
                    >
                      {m.term} → <strong className="text-sky-300">{m.translation}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}

          {addingGlossary && onAddGlossaryTerm && (
            <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 p-2 text-[11px]">
              <input
                value={quickTermDraft}
                onChange={(e) => setQuickTermDraft(e.target.value)}
                placeholder="原文术语"
                className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white outline-none"
              />
              <span className="text-slate-500">→</span>
              <input
                value={quickTransDraft}
                onChange={(e) => setQuickTransDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && quickTermDraft.trim() && quickTransDraft.trim()) {
                    onAddGlossaryTerm(quickTermDraft.trim(), quickTransDraft.trim())
                    setAddingGlossary(false)
                    setQuickTermDraft('')
                    setQuickTransDraft('')
                  }
                }}
                placeholder="精准译名"
                className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (quickTermDraft.trim() && quickTransDraft.trim()) {
                    onAddGlossaryTerm(quickTermDraft.trim(), quickTransDraft.trim())
                    setAddingGlossary(false)
                    setQuickTermDraft('')
                    setQuickTransDraft('')
                  }
                }}
                className="shrink-0 rounded bg-sky-500 px-2 py-1 font-medium text-slate-950 hover:bg-sky-400"
              >
                保存
              </button>
            </div>
          )}

          {!translatePopover.loading && !translatePopover.error && translatePopover.translatedText && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5 text-[11px]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleSpeech('translated')}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 transition ${
                    speechTarget === 'translated' && speechState !== 'idle'
                      ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:text-white'
                  }`}
                  title="朗读译文"
                >
                  {speechTarget === 'translated' && speechState === 'loading' ? (
                    <Loader2 className="h-3 w-3 animate-spin text-sky-400" />
                  ) : speechTarget === 'translated' && speechState === 'playing' ? (
                    <Square className="h-2.5 w-2.5 fill-current text-sky-300" />
                  ) : (
                    <Volume2 className="h-3 w-3" />
                  )}
                  <span>读译文</span>
                </button>
                <button
                  onClick={async () => {
                    await navigator.clipboard.writeText(translatePopover.translatedText)
                    setCopiedTranslate(true)
                    setTimeout(() => setCopiedTranslate(false), 1500)
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-slate-200 hover:text-white"
                >
                  {copiedTranslate ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      已复制
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      复制
                    </>
                  )}
                </button>
                {onAddGlossaryTerm && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingGlossary((v) => !v)
                      if (!addingGlossary && translatePopover.originalText.length <= 40) {
                        setQuickTermDraft(translatePopover.originalText)
                        setQuickTransDraft(translatePopover.translatedText)
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-sky-300 hover:bg-sky-500/20"
                    title="将术语收录到本课术语表，仅影响本课程"
                  >
                    <Plus className="h-3 w-3" />
                    记术语
                  </button>
                )}
              </div>

              <button
                onClick={() =>
                  openCreateAnnotation(
                    translatePopover.originalText,
                    translatePopover.rects,
                    translatePopover.x + 180,
                    translatePopover.y,
                    translatePopover.textOffset,
                    translatePopover.translatedText,
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 font-medium text-amber-200 hover:bg-amber-400/25"
              >
                <Highlighter className="h-3 w-3" />
                存为原位注释
              </button>
            </div>
          )}
        </div>
      )}

      {/* Floating Annotation Create / Edit / Recolor Popover (Draggable) */}
      {annotationPopover && (
        <div
          style={{
            left: annotationPopover.x,
            top: Math.min(annotationPopover.y, Math.max(16, window.innerHeight - 360)),
          }}
          className="fixed z-50 max-h-[85vh] w-[360px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-950/95 p-4 shadow-2xl shadow-black/85 backdrop-blur-xl"
        >
          <div
            onMouseDown={(e) => {
              popoverDragRef.current = {
                target: 'annotate',
                startX: e.clientX,
                startY: e.clientY,
                origX: annotationPopover.x,
                origY: annotationPopover.y,
              }
            }}
            className="flex cursor-grab items-center justify-between border-b border-slate-800 pb-2.5 select-none active:cursor-grabbing"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Highlighter
                className="h-4 w-4"
                style={{ color: HIGHLIGHT_COLORS[annotationPopover.color].swatch }}
              />
              <span>{annotationPopover.mode === 'edit' ? '编辑注释与颜色' : '添加原位高亮注释'}</span>
            </div>
            <button
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => setAnnotationPopover(null)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-2.5 line-clamp-2 rounded-lg bg-slate-900/90 px-2.5 py-1.5 text-[11px] italic text-slate-400">
            “{annotationPopover.quote}”
          </p>

          {/* Highlight Color Swatches */}
          <div className="mt-3 flex items-center justify-between">
            <span className="text-[11px] text-slate-400">高亮颜色：</span>
            <div className="flex items-center gap-2">
              {COLOR_ORDER.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setAnnotationPopover((prev) => (prev ? { ...prev, color: c } : null))
                    setActiveColor(c)
                    if (annotationPopover.mode === 'edit' && annotationPopover.existingId) {
                      updateAnnotationColorDirect(annotationPopover.existingId, c)
                    }
                  }}
                  style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatch }}
                  className={`h-5 w-5 rounded-full transition ${
                    annotationPopover.color === c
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
                onClick={() => annEditorRef.current?.openFormulaModal()}
                className="inline-flex items-center gap-1 rounded-md border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/20"
                title="打开可视化 LaTeX 公式盒 (Ctrl+M)"
              >
                <Sigma className="h-3 w-3" />
                公式盒
              </button>
              <button
                type="button"
                onClick={() => annEditorRef.current?.openSymbolPicker()}
                className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
                title="中文/英文搜索 LaTeX 符号（也可直接敲 /）"
              >
                / 符号
              </button>
            </div>
            <span className="text-[10px] text-slate-500">支持 / 搜符号 · ;a 空格</span>
          </div>

          <MathEnhancedTextarea
            ref={annEditorRef}
            autoFocus
            compact
            rows={3}
            value={annotationPopover.comment}
            onChange={(next) =>
              setAnnotationPopover((prev) => (prev ? { ...prev, comment: next } : null))
            }
            pickerPlacement="top"
            placeholder="输入注释内容（输 / 搜符号、;a 空格、Ctrl+M 公式盒，留空仅保留高亮）..."
            containerClassName="mt-2"
            className="max-h-44 w-full rounded-xl border border-slate-800 bg-slate-900 p-2.5 text-xs leading-relaxed text-white focus-within:border-indigo-500"
          />

          <div className="mt-3 flex items-center justify-between gap-2">
            {annotationPopover.mode === 'edit' && annotationPopover.existingId ? (
              <button
                type="button"
                onClick={() => deleteAnnotation(annotationPopover.existingId!)}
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
                onClick={() => setAnnotationPopover(null)}
                className="rounded-lg border border-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
              >
                取消
              </button>
              <button
                type="button"
                onClick={saveAnnotationPopover}
                className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                保存注释
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
