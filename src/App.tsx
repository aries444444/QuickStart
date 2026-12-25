import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import {
  BookMarked,
  BookOpen,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  LayoutDashboard,
  Presentation,
  Settings,
  Sparkles,
  StickyNote,
  Upload,
  X,
} from 'lucide-react'
import {
  checkBackendHealth,
  fetchAnnotationsFromBackend,
  saveAnnotationsToBackend,
} from './api/client'
import { CreateCourseModal, SUPPORTED_EXTENSIONS } from './components/CreateCourseModal'
import { DashboardView } from './components/DashboardView'
import { MusicBoxButton } from './components/MusicBoxPopover'
import {
  hasSeenOnboarding,
  markOnboardingSeen,
  OnboardingModal,
} from './components/OnboardingModal'

const DocumentReader = lazy(() =>
  import('./components/DocumentReader').then((m) => ({ default: m.DocumentReader })),
)
const FloatingNotePad = lazy(() =>
  import('./components/FloatingNotePad').then((m) => ({ default: m.FloatingNotePad })),
)
const LibraryView = lazy(() =>
  import('./components/LibraryView').then((m) => ({ default: m.LibraryView })),
)
const ManualView = lazy(() =>
  import('./components/ManualView').then((m) => ({ default: m.ManualView })),
)
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView })),
)
const StudentAgentDock = lazy(() =>
  import('./components/StudentAgentDock').then((m) => ({ default: m.StudentAgentDock })),
)
import { indexCourseFolderSilently } from './lib/courseIndexer'
import { recordDailyActivityEvent } from './lib/learnerTelemetry'
import { detectDocumentKind } from './lib/documents'
import {
  createSubfolderInState,
  deleteSubfolderInState,
  getBaseName,
  getParentSubPath,
  moveDocumentsInState,
  moveSubfolderInState,
  normalizeSubPath,
  renameSubfolderInState,
  resolveUniqueName,
  type DocMetaPatch,
} from './lib/folderHierarchy'
import { convertDocumentFileToPdf, convertOfficeToPdf } from './lib/convertToPdf'
import { getDesktopBridge, syncDownloadDirToDesktop } from './lib/export'
import {
  deleteUploadedDocuments,
  loadAllNoteSketches,
  loadAllUploadedDocuments,
  saveUploadedDocument,
  updateUploadedDocumentMeta,
} from './lib/localDb'
import { consolidateLearnerMemories } from './lib/learnerMemory'
import {
  clearWorkspaceSession,
  getDocumentReadingState,
  loadAnnotationsMap,
  loadCourseNotes,
  loadDocOverrides,
  loadFolders,
  loadSettings,
  loadWorkspaceSession,
  saveAnnotationsMap,
  saveCourseNotes,
  saveDocOverrides,
  saveDocumentReadingState,
  saveFolders,
  saveSettings,
  saveWorkspaceSession,
  slugify,
  type DocOverride,
} from './lib/storage'
import { runAutoIngestOnImport } from './services/ingest'
import type {
  AppSettings,
  BackendHealth,
  CourseFolder,
  CourseNote,
  DocumentAnnotation,
  DocumentItem,
  DocumentKind,
  OpenDocumentTab,
} from './types'

type ActiveView =
  | { type: 'dashboard' }
  | { type: 'library' }
  | { type: 'manual' }
  | { type: 'settings' }
  | { type: 'doc'; docId: string }

interface ToastMessage {
  id: number
  text: string
  type: 'info' | 'success' | 'error'
}

const DEFAULT_COURSE_FOLDER: CourseFolder = {
  id: 'course-mth107',
  name: 'MTH107',
  createdAt: '2026-12-14T00:00:00.000Z',
}

function TabKindIcon({ kind }: { kind: DocumentKind }) {
  switch (kind) {
    case 'image':
      return <ImageIcon className="h-3.5 w-3.5 shrink-0 text-amber-400/80" />
    case 'xlsx':
      return <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
    case 'pptx':
      return <Presentation className="h-3.5 w-3.5 shrink-0 text-orange-400/80" />
    case 'markdown':
    case 'text':
      return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-400/80" />
    case 'epub':
      return <BookOpen className="h-3.5 w-3.5 shrink-0 text-violet-400/80" />
    default:
      return <FileText className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
  }
}

export function App() {
  // Dashboard is the top-level gateway
  const [activeView, setActiveView] = useState<ActiveView>({ type: 'dashboard' })
  const [createCourseOpen, setCreateCourseOpen] = useState(false)
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(() => !hasSeenOnboarding())
  const [floatingPadOpen, setFloatingPadOpen] = useState(false)
  const [agentDockOpen, setAgentDockOpen] = useState(false)
  const [agentDockPinned, setAgentDockPinned] = useState(true)

  const toggleAgentDock = useCallback(() => {
    setAgentDockOpen((prev) => !prev)
  }, [])

  const dismissOnboarding = useCallback(() => {
    markOnboardingSeen()
    setOnboardingOpen(false)
  }, [])
  const [floatingNoteId, setFloatingNoteId] = useState<string | null>(null)
  const [floatingPadTab, setFloatingPadTab] = useState<'text' | 'draw'>('text')

  const toggleFloatingPad = useCallback(() => {
    setFloatingPadOpen((prev) => {
      if (!prev) {
        setFloatingNoteId(null)
        setFloatingPadTab('text')
      }
      return !prev
    })
  }, [])

  const openNoteInFloatingPad = useCallback((noteId: string, tab: 'text' | 'draw' = 'text') => {
    setFloatingNoteId(noteId)
    setFloatingPadTab(tab)
    setFloatingPadOpen(true)
  }, [])

  // Global Alt+N (Quick-Note when reading a document) & Alt+A (AI Tutor Dock) hotkeys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'n') {
        if (activeView.type === 'doc' || floatingPadOpen) {
          e.preventDefault()
          toggleFloatingPad()
        }
      } else if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.repeat &&
        e.key.toLowerCase() === 'a'
      ) {
        e.preventDefault()
        toggleAgentDock()
      } else if (e.key === 'Escape') {
        setGlobalDragging(false)
      }
    }
    const clearDrag = () => setGlobalDragging(false)
    window.addEventListener('keydown', onKey)
    window.addEventListener('blur', clearDrag)
    window.addEventListener('dragend', clearDrag)
    window.addEventListener('drop', clearDrag)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', clearDrag)
      window.removeEventListener('dragend', clearDrag)
      window.removeEventListener('drop', clearDrag)
    }
  }, [activeView.type, floatingPadOpen, toggleFloatingPad, toggleAgentDock])

  const [folders, setFolders] = useState<CourseFolder[]>(() => {
    const saved = loadFolders()
    return saved !== null ? saved : [DEFAULT_COURSE_FOLDER]
  })
  const [activeFolderId, setActiveFolderId] = useState<string>(() => {
    const saved = loadFolders()
    if (saved && saved.length > 0) return saved[0].id
    return saved === null ? DEFAULT_COURSE_FOLDER.id : ''
  })
  const [courseNotes, setCourseNotes] = useState<CourseNote[]>(() => {
    const saved = loadFolders()
    const initFolders = saved !== null ? saved : [DEFAULT_COURSE_FOLDER]
    return loadCourseNotes(initFolders)
  })

  const [docOverrides, setDocOverrides] = useState<Record<string, DocOverride>>(() =>
    loadDocOverrides(),
  )
  const [documents, setDocuments] = useState<DocumentItem[]>([])
  const [openTabs, setOpenTabs] = useState<OpenDocumentTab[]>([])
  const [localFileMap, setLocalFileMap] = useState<Record<string, File>>({})
  const [sessionHydrated, setSessionHydrated] = useState(false)

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings())

  useEffect(() => {
    const theme = settings.theme === 'light' ? 'light' : 'dark'
    document.documentElement.dataset.theme = theme
    void getDesktopBridge()?.setTheme?.(theme)
  }, [settings.theme])

  useEffect(() => {
    void getDesktopBridge()?.setCloseToTray?.(Boolean(settings.closeToTray))
  }, [settings.closeToTray])
  const [annotationsMap, setAnnotationsMap] = useState<Record<string, DocumentAnnotation[]>>(() =>
    loadAnnotationsMap(),
  )
  const [backendHealth, setBackendHealth] = useState<BackendHealth>({
    online: false,
    checkedAt: new Date().toISOString(),
  })
  const [checkingHealth, setCheckingHealth] = useState(false)
  const [globalDragging, setGlobalDragging] = useState(false)
  const [toast, setToast] = useState<ToastMessage | null>(null)

  const openTabIds = useMemo(() => new Set(openTabs.map((t) => t.docId)), [openTabs])

  const notify = useCallback((text: string, type: 'info' | 'success' | 'error' = 'info') => {
    const id = Date.now()
    setToast({ id, text, type })
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr))
    }, 3200)
  }, [])

  const refreshBackendHealth = useCallback(
    async (url?: string) => {
      setCheckingHealth(true)
      try {
        const res = await checkBackendHealth(url ?? settings.backendUrl)
        setBackendHealth(res)
        return res
      } finally {
        setCheckingHealth(false)
      }
    },
    [settings.backendUrl],
  )

  useEffect(() => {
    const init = async () => {
      const overrides = loadDocOverrides()
      const savedFolders = loadFolders()
      const validFolderIds = new Set(
        (savedFolders !== null ? savedFolders : [DEFAULT_COURSE_FOLDER]).map((f) => f.id),
      )

      let bundledDocs: DocumentItem[] = []
      try {
        const res = await fetch('pdfs/manifest.json')
        if (res.ok) {
          const rawList = (await res.json()) as Array<{
            id: string
            title: string
            fileName: string
            url: string
            sizeBytes: number
          }>
          bundledDocs = rawList
            .filter((item) => !overrides[item.id]?.deleted)
            .map((item) => {
              const ov = overrides[item.id]
              const targetFolderId =
                ov?.folderId && validFolderIds.has(ov.folderId)
                  ? ov.folderId
                  : DEFAULT_COURSE_FOLDER.id
              return {
                id: item.id,
                folderId: targetFolderId,
                subPath: ov?.subPath || '',
                title: ov?.title || item.title,
                fileName: item.fileName,
                kind: detectDocumentKind(item.fileName),
                url: item.url,
                sizeBytes: item.sizeBytes,
                ingestStatus: 'ready' as const,
              }
            })
            .filter((item) => validFolderIds.has(item.folderId))
        }
      } catch {
        // Ignore if manifest missing
      }

      // Restore all user-imported files & folders persisted in IndexedDB
      const restored = await loadAllUploadedDocuments()
      const validRestoredDocs = restored.docs
        .filter((d) => validFolderIds.has(d.folderId) && !overrides[d.id]?.deleted)
        .map((d) => ({
          ...d,
          title: overrides[d.id]?.title || d.title,
          folderId:
            overrides[d.id]?.folderId && validFolderIds.has(overrides[d.id]!.folderId!)
              ? overrides[d.id]!.folderId!
              : d.folderId,
          subPath: overrides[d.id]?.subPath ?? d.subPath ?? '',
        }))

      const allDocs = [...validRestoredDocs, ...bundledDocs]
      setLocalFileMap(restored.fileMap)
      setDocuments(allDocs)

      // Hydrate offloaded note sketches from IndexedDB and migrate any legacy inline PNGs
      const idbSketches = await loadAllNoteSketches()
      setCourseNotes((prev) => {
        let needsMigrate = false
        let changed = false
        const hydrated = prev.map((n) => {
          if (n.sketchDataUrl && n.sketchDataUrl.startsWith('data:')) {
            needsMigrate = true
            return n
          }
          if (!n.sketchDataUrl && idbSketches[n.id]) {
            changed = true
            return { ...n, sketchDataUrl: idbSketches[n.id] }
          }
          return n
        })
        if (needsMigrate) {
          saveCourseNotes(hydrated)
        }
        return changed ? hydrated : prev
      })

      // Run lightweight sleep-time memory consolidation once on startup
      consolidateLearnerMemories()

      if (settings.rememberReadingState) {
        const savedSession = loadWorkspaceSession()
        if (savedSession) {
          if (savedSession.activeFolderId && validFolderIds.has(savedSession.activeFolderId)) {
            setActiveFolderId(savedSession.activeFolderId)
          }
          const docMap = new Map(allDocs.map((d) => [d.id, d]))
          const restoredTabs: OpenDocumentTab[] = []
          for (const docId of savedSession.openTabDocIds) {
            const doc = docMap.get(docId)
            if (doc) {
              restoredTabs.push({ docId: doc.id, title: doc.title, kind: doc.kind })
            }
          }
          if (restoredTabs.length > 0) {
            setOpenTabs(restoredTabs)
          }
          if (savedSession.activeView.type === 'doc') {
            const targetDoc = docMap.get(savedSession.activeView.docId)
            if (targetDoc) {
              if (!restoredTabs.some((t) => t.docId === targetDoc.id)) {
                setOpenTabs((prev) => [
                  ...prev,
                  { docId: targetDoc.id, title: targetDoc.title, kind: targetDoc.kind },
                ])
              }
              setActiveView({ type: 'doc', docId: targetDoc.id })
            }
          } else {
            setActiveView(savedSession.activeView)
          }
        }
      }
      setSessionHydrated(true)

      if (settings.preferBackend) {
        checkBackendHealth(settings.backendUrl).then(setBackendHealth)
      }
      syncDownloadDirToDesktop(settings.downloadDir)
    }
    init()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!sessionHydrated) return
    if (!settings.rememberReadingState) {
      clearWorkspaceSession()
      return
    }
    saveWorkspaceSession({
      activeView,
      activeFolderId,
      openTabDocIds: openTabs.map((t) => t.docId),
    })
  }, [sessionHydrated, settings.rememberReadingState, activeView, activeFolderId, openTabs])

  const currentDocId = activeView.type === 'doc' ? activeView.docId : null
  useEffect(() => {
    if (!currentDocId || !backendHealth.online || !backendHealth.capabilities?.annotationsStorage) {
      return
    }
    fetchAnnotationsFromBackend(settings, currentDocId)
      .then((remote) => {
        if (remote.length > 0) {
          setAnnotationsMap((prev) => {
            const next = { ...prev, [currentDocId]: remote }
            saveAnnotationsMap(next)
            return next
          })
        }
      })
      .catch(() => {
        // Keep local copy
      })
  }, [currentDocId, backendHealth.online, backendHealth.capabilities?.annotationsStorage, settings])

  const updateSettings = (next: AppSettings) => {
    setSettings(next)
    saveSettings(next)
    syncDownloadDirToDesktop(next.downloadDir)
    if (
      next.aiApiBaseUrl !== settings.aiApiBaseUrl ||
      next.aiModel !== settings.aiModel ||
      next.aiApiKey !== settings.aiApiKey
    ) {
      window.dispatchEvent(
        new CustomEvent('qs-api-config-updated', {
          detail: {
            baseUrl: next.aiApiBaseUrl,
            model: next.aiModel,
            apiKey: next.aiApiKey,
          },
        }),
      )
    }
  }

  const updateDocument = useCallback((docId: string, patch: Partial<DocumentItem>) => {
    setDocuments((prev) => prev.map((d) => (d.id === docId ? { ...d, ...patch } : d)))
    updateUploadedDocumentMeta(docId, patch)
  }, [])

  const patchDocOverrides = (patches: Record<string, Partial<DocOverride>>) => {
    setDocOverrides((prev) => {
      const next = { ...prev }
      for (const [id, p] of Object.entries(patches)) {
        next[id] = { ...(next[id] ?? {}), ...p }
      }
      saveDocOverrides(next)
      return next
    })
  }

  const handleChangeAnnotations = useCallback(
    (docId: string, nextList: DocumentAnnotation[]) => {
      setAnnotationsMap((prev) => {
        const prevCount = prev[docId]?.length ?? 0
        if (nextList.length > prevCount) {
          recordDailyActivityEvent('annotations', nextList.length - prevCount)
        }
        const next = { ...prev, [docId]: nextList }
        saveAnnotationsMap(next)
        return next
      })
      if (backendHealth.online && backendHealth.capabilities?.annotationsStorage) {
        saveAnnotationsToBackend(settings, docId, nextList).catch(() => {
          // Local copy persisted
        })
      }
    },
    [backendHealth, settings],
  )

  const handleImportFiles = async (
    folderId: string,
    files: FileList | File[],
    options?: { baseSubPath?: string; stripRootFolder?: boolean },
  ) => {
    const rawFiles = Array.from(files)
    const validFiles = rawFiles.filter((f) => {
      const ext = f.name.toLowerCase().split('.').pop() ?? ''
      return SUPPORTED_EXTENSIONS.has(ext)
    })

    if (validFiles.length === 0) {
      notify('未检测到支持的文档格式', 'info')
      return
    }

    const baseSub = (options?.baseSubPath || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    const stripRoot = Boolean(options?.stripRootFolder)

    const created: Array<{ item: DocumentItem; file: File }> = []
    const newMap: Record<string, File> = {}
    const discoveredSubfolders = new Set<string>()

    for (const file of validFiles) {
      const kind = detectDocumentKind(file.name)
      const baseTitle = file.name.replace(/\.[^.]+$/, '')
      const id = `local-${slugify(baseTitle)}-${Date.now()}-${Math.floor(Math.random() * 10000)}`
      const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || ''
      newMap[id] = file

      // Preserve exact original subfolder structure!
      let derivedSub = ''
      if (relPath) {
        const parts = relPath.replace(/\\/g, '/').split('/').filter(Boolean)
        if (parts.length > 1) {
          const dirParts = stripRoot ? parts.slice(1, -1) : parts.slice(0, -1)
          derivedSub = dirParts.join('/')
        }
      }
      const finalSubPath = [baseSub, derivedSub].filter(Boolean).join('/')
      if (finalSubPath) discoveredSubfolders.add(finalSubPath)

      const item: DocumentItem = {
        id,
        folderId,
        subPath: finalSubPath,
        title: baseTitle,
        fileName: file.name,
        relativePath: relPath || undefined,
        kind,
        url: '',
        objectUrl: kind === 'image' ? URL.createObjectURL(file) : undefined,
        sizeBytes: file.size,
        isLocalUpload: true,
        ingestStatus: 'processing',
        ingestMessage: '自动解析中...',
      }
      created.push({ item, file })
    }

    if (discoveredSubfolders.size > 0) {
      setFolders((prev) => {
        const next = prev.map((f) => {
          if (f.id !== folderId) return f
          const merged = Array.from(new Set([...(f.subfolders ?? []), ...discoveredSubfolders]))
          return { ...f, subfolders: merged }
        })
        saveFolders(next)
        return next
      })
    }

    setLocalFileMap((prev) => ({ ...prev, ...newMap }))
    setDocuments((prev) => [...created.map((c) => c.item), ...prev])
    notify(
      discoveredSubfolders.size > 0
        ? `已导入 ${created.length} 份文件（保留原目录架构并持久保存）`
        : `已导入 ${created.length} 份文件（已持久保存）`,
      'success',
    )

    // Persist uploaded binaries + metadata to IndexedDB so closing QuickStart never loses them
    for (const { item, file } of created) {
      await saveUploadedDocument(item, file)
    }

    for (const { item, file } of created) {
      // Built-in Office (PPT/Word/Excel) -> PDF conversion so all PDF tools work seamlessly!
      if (item.kind === 'pptx' || item.kind === 'docx' || item.kind === 'xlsx') {
        updateDocument(item.id, {
          ingestStatus: 'processing',
          ingestMessage: '正在内置转换为 PDF...',
        })
        try {
          const conv = await convertOfficeToPdf(file, item.kind)
          if (conv.pdfFile) {
            const upgraded: DocumentItem = {
              ...item,
              kind: 'pdf',
              fileName: conv.pdfFile.name,
              sizeBytes: conv.pdfFile.size,
              ingestStatus: 'ready',
              ingestMessage: `已内置转为 PDF（${conv.engine}）`,
            }
            setLocalFileMap((prev) => ({ ...prev, [item.id]: conv.pdfFile! }))
            updateDocument(item.id, upgraded)
            await saveUploadedDocument(upgraded, conv.pdfFile)
            continue
          }
          if (conv.fallbackText) {
            updateDocument(item.id, {
              kind: 'markdown',
              rawText: conv.fallbackText,
              extractedPages: { 1: conv.fallbackText },
              ingestStatus: 'ready',
              ingestMessage: conv.note || `已提取内容（${conv.engine}）`,
            })
            continue
          }
        } catch {
          // Fall through to standard ingest below
        }
      }

      const result = await runAutoIngestOnImport(item, file, settings, backendHealth, (msg) => {
        updateDocument(item.id, { ingestStatus: 'processing', ingestMessage: msg })
      })
      updateDocument(item.id, result)
    }
  }

  const handleConvertDocToPdf = async (doc: DocumentItem) => {
    const file = localFileMap[doc.id]
    if (!file) {
      notify('仅支持对本地导入的文件执行内置转 PDF', 'info')
      return
    }
    notify(`正在将「${doc.title}」转换为 PDF...`, 'info')
    try {
      const conv = await convertDocumentFileToPdf(file, doc.kind)
      if (!conv.pdfFile) {
        notify(conv.note || '已打开浏览器打印导出 PDF 窗口', 'info')
        return
      }
      const newId = `local-${slugify(doc.title)}-pdf-${Date.now()}`
      const newItem: DocumentItem = {
        id: newId,
        folderId: doc.folderId,
        subPath: doc.subPath || '',
        title: `${doc.title} (PDF)`,
        fileName: conv.pdfFile.name,
        kind: 'pdf',
        url: '',
        sizeBytes: conv.pdfFile.size,
        isLocalUpload: true,
        ingestStatus: 'ready',
        ingestMessage: `内置转换完成（${conv.engine}）`,
      }
      setLocalFileMap((prev) => ({ ...prev, [newId]: conv.pdfFile! }))
      setDocuments((prev) => [newItem, ...prev])
      await saveUploadedDocument(newItem, conv.pdfFile)
      notify(`已生成 PDF 副本「${newItem.title}」（${conv.engine}）`, 'success')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'PDF 转换失败', 'error')
    }
  }

  const handleAddGlossaryTerm = useCallback(
    (folderId: string, term: string, translation: string) => {
      const cleanTerm = term.trim()
      const cleanTrans = translation.trim()
      if (!cleanTerm || !cleanTrans) return
      setFolders((prev) => {
        const next = prev.map((f) => {
          if (f.id !== folderId) return f
          const list = f.glossary ?? []
          const existsIdx = list.findIndex(
            (g) => g.term.toLowerCase() === cleanTerm.toLowerCase(),
          )
          const updated =
            existsIdx >= 0
              ? list.map((g, i) =>
                  i === existsIdx ? { ...g, term: cleanTerm, translation: cleanTrans } : g,
                )
              : [
                  {
                    id: `gl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                    term: cleanTerm,
                    translation: cleanTrans,
                  },
                  ...list,
                ]
          return { ...f, glossary: updated, updatedAt: new Date().toISOString() }
        })
        saveFolders(next)
        return next
      })
      notify(`已将「${cleanTerm} → ${cleanTrans}」加入本课术语表`, 'success')
    },
    [notify],
  )

  const handleCreateCourseSubmit = async ({
    name,
    description,
    discipline,
    files,
  }: {
    name: string
    description: string
    discipline: CourseFolder['discipline']
    files: File[]
  }) => {
    const folder: CourseFolder = {
      id: `course-${slugify(name)}-${Date.now()}`,
      name,
      description: description || undefined,
      discipline: discipline || 'general',
      note: '',
      subfolders: [],
      createdAt: new Date().toISOString(),
    }
    setFolders((prev) => {
      const next = [...prev, folder]
      saveFolders(next)
      return next
    })
    setActiveFolderId(folder.id)
    setActiveView({ type: 'library' })

    if (files.length > 0) {
      await handleImportFiles(folder.id, files, { baseSubPath: '', stripRootFolder: true })
    } else {
      notify(`已创建课程「${name}」`, 'success')
    }
  }

  const persistDocMetaPatches = (patches: Record<string, DocMetaPatch>) => {
    const entries = Object.entries(patches)
    if (entries.length === 0) return
    patchDocOverrides(patches)
    for (const [docId, patch] of entries) {
      void updateUploadedDocumentMeta(docId, patch)
    }
  }

  const handleCreateSubfolder = (
    folderId: string,
    fullSubPath: string,
  ): { ok: true; createdPath: string } | { ok: false; error: string } => {
    const clean = normalizeSubPath(fullSubPath)
    const parent = getParentSubPath(clean)
    const name = getBaseName(clean)
    const res = createSubfolderInState(folders, documents, folderId, parent, name)
    if (!res.ok) {
      notify(res.error, 'error')
      return res
    }
    setFolders(res.folders)
    saveFolders(res.folders)
    notify(`已新建文件夹「${getBaseName(res.createdPath)}」`, 'success')
    return { ok: true, createdPath: res.createdPath }
  }

  const handleRenameSubfolder = (
    folderId: string,
    oldSubPath: string,
    newSubPathOrName: string,
  ): { ok: true; newSubPath: string } | { ok: false; error: string } => {
    const nextName = getBaseName(newSubPathOrName)
    const res = renameSubfolderInState(folders, documents, folderId, oldSubPath, nextName)
    if (!res.ok) {
      notify(res.error, 'error')
      return res
    }
    setFolders(res.folders)
    saveFolders(res.folders)
    setDocuments(res.documents)
    persistDocMetaPatches(res.docPatches)
    notify('已重命名文件夹', 'success')
    return { ok: true, newSubPath: res.newSubPath }
  }

  const handleMoveSubfolder = (
    sourceFolderId: string,
    sourceSubPath: string,
    targetFolderId: string,
    targetParentSubPath: string,
  ): { ok: true; newSubPath: string } | { ok: false; error: string } => {
    const res = moveSubfolderInState(
      folders,
      documents,
      sourceFolderId,
      sourceSubPath,
      targetFolderId,
      targetParentSubPath,
    )
    if (!res.ok) {
      notify(res.error, 'error')
      return res
    }
    setFolders(res.folders)
    saveFolders(res.folders)
    setDocuments(res.documents)
    persistDocMetaPatches(res.docPatches)
    const targetName = folders.find((f) => f.id === targetFolderId)?.name ?? '目标课程'
    const locLabel = res.newSubPath ? `${targetName}/${res.newSubPath}` : targetName
    notify(`已移动文件夹至「${locLabel}」`, 'success')
    return { ok: true, newSubPath: res.newSubPath }
  }

  const handleDeleteSubfolder = (folderId: string, targetSubPath: string): boolean => {
    const res = deleteSubfolderInState(folders, documents, folderId, targetSubPath)
    if (!res.ok) {
      notify(res.error, 'error')
      return false
    }
    setFolders(res.folders)
    saveFolders(res.folders)
    if (res.removedDocIds.length > 0) {
      handleDeleteDocs(res.removedDocIds)
    } else {
      notify('已删除文件夹', 'info')
    }
    return true
  }

  const handleUpdateFolder = (folderId: string, patch: Partial<CourseFolder>) => {
    setFolders((prev) => {
      const next = prev.map((f) =>
        f.id === folderId ? { ...f, ...patch, updatedAt: new Date().toISOString() } : f,
      )
      saveFolders(next)
      return next
    })
  }

  const handleDeleteFolder = (folderId: string) => {
    const remaining = folders.filter((f) => f.id !== folderId)
    const deletedDocs = documents.filter((d) => d.folderId === folderId)
    const deletedDocIds = new Set(deletedDocs.map((d) => d.id))

    const overridePatch: Record<string, Partial<DocOverride>> = {}
    const uploadedToDelete: string[] = []
    for (const d of deletedDocs) {
      if (!d.isLocalUpload) overridePatch[d.id] = { deleted: true }
      else uploadedToDelete.push(d.id)
    }
    if (Object.keys(overridePatch).length > 0) patchDocOverrides(overridePatch)
    if (uploadedToDelete.length > 0) deleteUploadedDocuments(uploadedToDelete)

    setFolders(remaining)
    saveFolders(remaining)
    setCourseNotes((prev) => {
      const next = prev.filter((n) => n.folderId !== folderId)
      saveCourseNotes(next)
      return next
    })
    if (activeFolderId === folderId) {
      setActiveFolderId(remaining[0]?.id ?? '')
    }
    setDocuments((prev) => prev.filter((d) => d.folderId !== folderId))
    setOpenTabs((prev) => prev.filter((t) => !deletedDocIds.has(t.docId)))
    if (activeView.type === 'doc' && deletedDocIds.has(activeView.docId)) {
      setActiveView({ type: 'library' })
    }
    notify('已删除课程文件夹', 'info')
  }

  const handleOpenDoc = useCallback((doc: DocumentItem) => {
    setOpenTabs((prev) => {
      if (prev.some((t) => t.docId === doc.id)) return prev
      return [...prev, { docId: doc.id, title: doc.title, kind: doc.kind }]
    })
    setActiveView({ type: 'doc', docId: doc.id })
  }, [])

  const handleCloseTab = useCallback((docId: string) => {
    setOpenTabs((prev) => {
      const idx = prev.findIndex((t) => t.docId === docId)
      const next = prev.filter((t) => t.docId !== docId)
      setActiveView((curr) => {
        if (curr.type !== 'doc' || curr.docId !== docId) return curr
        if (next.length === 0) return { type: 'library' }
        const fallback = next[Math.min(idx, next.length - 1)]
        return { type: 'doc', docId: fallback.docId }
      })
      return next
    })
  }, [])

  const handleRenameDoc = (docId: string, title: string) => {
    const clean = title.trim()
    if (!clean) return
    setDocuments((prev) => prev.map((d) => (d.id === docId ? { ...d, title: clean } : d)))
    setOpenTabs((prev) => prev.map((t) => (t.docId === docId ? { ...t, title: clean } : t)))
    persistDocMetaPatches({ [docId]: { title: clean } })
    notify('已重命名', 'success')
  }

  const handleMoveDocs = (docIds: string[], targetFolderId: string, targetSubPath = '') => {
    const res = moveDocumentsInState(folders, documents, docIds, targetFolderId, targetSubPath)
    if (!res.ok) {
      notify(res.error, 'error')
      return
    }
    setFolders(res.folders)
    saveFolders(res.folders)
    setDocuments(res.documents)
    persistDocMetaPatches(res.docPatches)
    const targetName = folders.find((f) => f.id === targetFolderId)?.name ?? '目标课程'
    const cleanSub = normalizeSubPath(targetSubPath)
    const locLabel = cleanSub ? `${targetName}/${cleanSub}` : targetName
    notify(`已移动 ${docIds.length} 个文件至「${locLabel}」`, 'success')
  }

  const handleCreateBlankDoc = async (
    folderId: string,
    subPath: string,
    desiredTitle: string,
    kind: 'markdown' | 'text' = 'markdown',
    initialContent = '',
  ): Promise<DocumentItem | null> => {
    const cleanSub = normalizeSubPath(subPath)
    const siblingTitles = documents
      .filter((d) => d.folderId === folderId && normalizeSubPath(d.subPath) === cleanSub)
      .map((d) => d.title)
    const baseName = desiredTitle.trim() || (kind === 'markdown' ? '新建文档' : '新建文本文档')
    const uniqueTitle = resolveUniqueName(siblingTitles, baseName)
    const ext = kind === 'markdown' ? '.md' : '.txt'
    const fileName = uniqueTitle.toLowerCase().endsWith(ext) ? uniqueTitle : `${uniqueTitle}${ext}`
    const mime = kind === 'markdown' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8'
    const file = new File([initialContent], fileName, { type: mime })
    const objectUrl = URL.createObjectURL(file)
    const docId = `local-${Date.now()}-${Math.floor(Math.random() * 10000)}`
    const doc: DocumentItem = {
      id: docId,
      folderId,
      subPath: cleanSub,
      title: uniqueTitle,
      fileName,
      kind,
      url: objectUrl,
      objectUrl,
      sizeBytes: file.size,
      isLocalUpload: true,
      rawText: initialContent,
      extractedPages: { 1: initialContent },
      ingestStatus: 'ready',
      ingestMessage: '就绪',
    }
    await saveUploadedDocument(doc, file)
    setLocalFileMap((prev) => ({ ...prev, [docId]: file }))
    setDocuments((prev) => [doc, ...prev])
    if (cleanSub) {
      setFolders((prev) => {
        const next = prev.map((f) =>
          f.id === folderId
            ? { ...f, subfolders: Array.from(new Set([...(f.subfolders ?? []), cleanSub])) }
            : f,
        )
        saveFolders(next)
        return next
      })
    }
    handleOpenDoc(doc)
    notify(`已新建「${fileName}」`, 'success')
    return doc
  }

  const handleDuplicateDocs = async (
    docIds: string[],
    targetFolderId: string,
    targetSubPath = '',
  ) => {
    const cleanSub = normalizeSubPath(targetSubPath)
    const existingTitles = documents
      .filter((d) => d.folderId === targetFolderId && normalizeSubPath(d.subPath) === cleanSub)
      .map((d) => d.title)
    const newDocs: DocumentItem[] = []
    const newFiles: Record<string, File> = {}

    for (const id of docIds) {
      const src = documents.find((d) => d.id === id)
      if (!src) continue
      const uniqueTitle = resolveUniqueName(existingTitles, src.title)
      existingTitles.push(uniqueTitle)
      const extMatch = /\.[^.]+$/.exec(src.fileName)
      const ext = extMatch ? extMatch[0] : src.kind === 'markdown' ? '.md' : ''
      const fileName = uniqueTitle.endsWith(ext) ? uniqueTitle : `${uniqueTitle}${ext}`

      let file: File | null = localFileMap[src.id] ?? null
      if (file) {
        file = new File([file], fileName, { type: file.type || 'application/octet-stream' })
      } else if (src.rawText !== undefined) {
        file = new File([src.rawText], fileName, { type: 'text/plain;charset=utf-8' })
      } else if (src.url) {
        try {
          const resp = await fetch(src.url)
          if (resp.ok) {
            const blob = await resp.blob()
            file = new File([blob], fileName, { type: blob.type || 'application/octet-stream' })
          }
        } catch {
          // Ignore fetch failure
        }
      }
      if (!file) continue

      const newId = `local-${Date.now()}-${Math.floor(Math.random() * 100000)}`
      const objectUrl = URL.createObjectURL(file)
      const cloned: DocumentItem = {
        ...src,
        id: newId,
        folderId: targetFolderId,
        subPath: cleanSub,
        title: uniqueTitle,
        fileName,
        url: objectUrl,
        objectUrl,
        sizeBytes: file.size,
        isLocalUpload: true,
      }
      await saveUploadedDocument(cloned, file)
      newDocs.push(cloned)
      newFiles[newId] = file
    }

    if (newDocs.length > 0) {
      setLocalFileMap((prev) => ({ ...prev, ...newFiles }))
      setDocuments((prev) => [...newDocs, ...prev])
      if (cleanSub) {
        setFolders((prev) => {
          const next = prev.map((f) =>
            f.id === targetFolderId
              ? { ...f, subfolders: Array.from(new Set([...(f.subfolders ?? []), cleanSub])) }
              : f,
          )
          saveFolders(next)
          return next
        })
      }
      notify(`已粘贴 ${newDocs.length} 个文件副本`, 'success')
    }
  }

  const handleSaveTextDocContent = useCallback(
    (docId: string, content: string) => {
      const target = documents.find((d) => d.id === docId)
      const sizeBytes = new Blob([content]).size
      const patch: Partial<DocumentItem> = {
        rawText: content,
        extractedPages: { 1: content },
        sizeBytes,
        ingestStatus: 'ready',
      }
      setDocuments((prev) => prev.map((d) => (d.id === docId ? { ...d, ...patch } : d)))
      if (target) {
        const mime =
          target.kind === 'markdown' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8'
        const updatedFile = new File([content], target.fileName, { type: mime })
        setLocalFileMap((prev) => ({ ...prev, [docId]: updatedFile }))
        void saveUploadedDocument({ ...target, ...patch }, updatedFile)
      } else {
        void updateUploadedDocumentMeta(docId, patch)
      }
    },
    [documents],
  )

  const handleDeleteDocs = (docIds: string[]) => {
    const idSet = new Set(docIds)
    const patches: Record<string, Partial<DocOverride>> = {}
    const uploadedToDelete: string[] = []
    for (const id of docIds) {
      const doc = documents.find((d) => d.id === id)
      if (doc && !doc.isLocalUpload) patches[id] = { deleted: true }
      else if (doc?.isLocalUpload) uploadedToDelete.push(id)
    }
    if (Object.keys(patches).length > 0) patchDocOverrides(patches)
    if (uploadedToDelete.length > 0) deleteUploadedDocuments(uploadedToDelete)

    setDocuments((prev) => prev.filter((d) => !idSet.has(d.id)))
    setOpenTabs((prev) => {
      const next = prev.filter((t) => !idSet.has(t.docId))
      setActiveView((curr) => {
        if (curr.type === 'doc' && idSet.has(curr.docId)) {
          return next.length > 0 ? { type: 'doc', docId: next[0].docId } : { type: 'library' }
        }
        return curr
      })
      return next
    })
    notify(`已删除 ${docIds.length} 条文件记录`, 'info')
  }

  const handleEnterModule = (moduleId: string) => {
    if (moduleId === 'library') setActiveView({ type: 'library' })
    else if (moduleId === 'manual') setActiveView({ type: 'manual' })
    else if (moduleId === 'settings') setActiveView({ type: 'settings' })
  }

  const handleCreateNote = useCallback(
    (folderId: string, title?: string, initialContent = ''): CourseNote => {
      const now = new Date().toISOString()
      const existingCount = courseNotes.filter((n) => n.folderId === folderId).length
      const folderName = folders.find((f) => f.id === folderId)?.name
      const defaultTitle = folderName
        ? `${folderName} 笔记 ${existingCount + 1}`
        : `未命名笔记 ${existingCount + 1}`
      const note: CourseNote = {
        id: `note-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        folderId,
        title: title?.trim() || defaultTitle,
        content: initialContent,
        createdAt: now,
        updatedAt: now,
      }
      setCourseNotes((prev) => {
        const next = [note, ...prev]
        saveCourseNotes(next)
        return next
      })
      recordDailyActivityEvent('notes', 1)
      return note
    },
    [courseNotes, folders],
  )

  const handleUpdateNote = useCallback(
    (
      noteId: string,
      patch: Partial<Pick<CourseNote, 'title' | 'content' | 'sketchDataUrl' | 'folderId'>>,
    ) => {
      const now = new Date().toISOString()
      setCourseNotes((prev) => {
        const next = prev.map((n) => (n.id === noteId ? { ...n, ...patch, updatedAt: now } : n))
        saveCourseNotes(next)
        return next
      })
    },
    [],
  )

  const handleMoveNotes = useCallback(
    (noteIds: string[], targetFolderId: string) => {
      const idSet = new Set(noteIds)
      const now = new Date().toISOString()
      setCourseNotes((prev) => {
        const next = prev.map((n) =>
          idSet.has(n.id) ? { ...n, folderId: targetFolderId, updatedAt: now } : n,
        )
        saveCourseNotes(next)
        return next
      })
      const targetName = folders.find((f) => f.id === targetFolderId)?.name ?? '目标课程'
      notify(`已移动 ${noteIds.length} 篇笔记至「${targetName}」`, 'success')
    },
    [folders, notify],
  )

  const handleDeleteNotes = useCallback(
    (noteIds: string[]) => {
      const idSet = new Set(noteIds)
      setCourseNotes((prev) => {
        const next = prev.filter((n) => !idSet.has(n.id))
        saveCourseNotes(next)
        return next
      })
      setFloatingNoteId((curr) => (curr && idSet.has(curr) ? null : curr))
      notify(`已删除 ${noteIds.length} 篇笔记`, 'info')
    },
    [notify],
  )

  const getFolderName = (folderId: string) =>
    folders.find((f) => f.id === folderId)?.name ?? '学习笔记'

  const currentOpenDoc =
    activeView.type === 'doc' ? (documents.find((d) => d.id === activeView.docId) ?? null) : null
  const currentActiveFolder =
    folders.find((f) => f.id === (currentOpenDoc?.folderId || activeFolderId)) ?? null

  void docOverrides

  const handleSaveAgentToNewNote = useCallback(
    (payload: { title: string; content: string; folderId: string }) => {
      const targetFolderId = payload.folderId || activeFolderId || folders[0]?.id
      if (!targetFolderId) {
        notify('请先创建一个课程文件夹', 'info')
        return
      }
      const created = handleCreateNote(targetFolderId, payload.title, payload.content)
      notify(`已存为新笔记「${created.title}」`, 'success')
    },
    [activeFolderId, folders, handleCreateNote, notify],
  )

  const handleSaveAgentToPageAnnotation = useCallback(
    (payload: { docId: string; pageNumber: number; quote: string; comment: string }) => {
      const now = new Date().toISOString()
      const newAnn: DocumentAnnotation = {
        id: `ann-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        docId: payload.docId,
        pageNumber: payload.pageNumber,
        quote: payload.quote,
        comment: payload.comment,
        color: 'blue',
        rects: [],
        createdAt: now,
        updatedAt: now,
      }
      const prevList = annotationsMap[payload.docId] ?? []
      handleChangeAnnotations(payload.docId, [...prevList, newAnn])
      notify(`已钉到第 ${payload.pageNumber} 页批注`, 'success')
    },
    [annotationsMap, handleChangeAnnotations, notify],
  )

  const handleJumpToDocPage = useCallback(
    (docId: string, pageNumber: number) => {
      const targetDoc = documents.find((d) => d.id === docId)
      if (!targetDoc) return
      const existing = getDocumentReadingState(docId)
      saveDocumentReadingState(docId, {
        pageNumber: Math.max(1, Math.round(pageNumber)),
        scale: existing?.scale ?? 1.0,
        scrollTop: 0,
        scrollLeft: 0,
      })
      handleOpenDoc(targetDoc)
      requestAnimationFrame(() => {
        window.dispatchEvent(
          new CustomEvent('qs-jump-to-page', {
            detail: { docId, pageNumber: Math.max(1, Math.round(pageNumber)) },
          }),
        )
      })
    },
    [documents, handleOpenDoc],
  )

  const handleUpdateDocumentPages = useCallback(
    (docId: string, extractedPages: Record<number, string>) => {
      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, extractedPages } : d)),
      )
    },
    [],
  )

  // Silent background full-course PDF text extraction so unopened PDFs are searchable by Hybrid RAG & Agent tools
  useEffect(() => {
    const targetFolderId = currentActiveFolder?.id
    if (!targetFolderId || documents.length === 0) return
    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      void indexCourseFolderSilently({
        folderId: targetFolderId,
        documents,
        localFileMap,
        onDocExtracted: handleUpdateDocumentPages,
        signal: ctrl.signal,
      })
    }, 1200)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [currentActiveFolder?.id, documents.length, localFileMap, handleUpdateDocumentPages])

  const toastBanner = toast ? (
    <div
      className={`fixed bottom-4 right-4 z-50 flex max-w-sm items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium shadow-xl backdrop-blur ${
        toast.type === 'success'
          ? 'border-emerald-500/30 bg-zinc-900/95 text-emerald-300'
          : toast.type === 'error'
            ? 'border-rose-500/30 bg-zinc-900/95 text-rose-300'
            : 'border-zinc-700 bg-zinc-900/95 text-zinc-200'
      }`}
    >
      <span className="flex-1 break-words leading-relaxed">{toast.text}</span>
      <button
        type="button"
        onClick={() => setToast(null)}
        className="mt-0.5 shrink-0 rounded p-0.5 opacity-70 transition hover:bg-white/10 hover:opacity-100"
        title="关闭提示"
        aria-label="关闭提示"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  ) : null

  // Render Dashboard when on 'dashboard'
  if (activeView.type === 'dashboard') {
    return (
      <>
        <div className="flex min-h-screen min-w-0 bg-[#0c0e12]">
          <div className="min-w-0 flex-1">
            <DashboardView
              folders={folders}
              documents={documents}
              notes={courseNotes}
              annotationsMap={annotationsMap}
              onEnterModule={handleEnterModule}
              onOpenFolderDirect={(folderId) => {
                setActiveFolderId(folderId)
                setActiveView({ type: 'library' })
              }}
            />
          </div>
          {agentDockOpen && (
            <Suspense fallback={null}>
              <StudentAgentDock
                open={agentDockOpen}
                pinned={true}
                allowPin={false}
                fullHeight
                onTogglePin={() => setAgentDockPinned((p) => !p)}
                onClose={() => setAgentDockOpen(false)}
                activeFolder={currentActiveFolder}
                documents={documents}
                notes={courseNotes}
                annotationsMap={annotationsMap}
                activeDoc={null}
                qsSettings={settings}
                onSyncApiSettings={(cfg) => {
                  const next: AppSettings = {
                    ...settings,
                    aiApiBaseUrl: cfg.baseUrl,
                    aiModel: cfg.model,
                    aiApiKey: cfg.apiKey,
                  }
                  setSettings(next)
                  saveSettings(next)
                }}
                onSaveToNewNote={handleSaveAgentToNewNote}
                onJumpToPage={handleJumpToDocPage}
                onUpdateDocumentPages={handleUpdateDocumentPages}
                onNotify={notify}
              />
            </Suspense>
          )}
        </div>
        <OnboardingModal
          open={onboardingOpen}
          onDismiss={dismissOnboarding}
          onOpenManual={() => setActiveView({ type: 'manual' })}
        />
        {toastBanner}
      </>
    )
  }

  return (
    <div
      className="relative flex min-h-screen flex-col bg-[#0c0e12] text-zinc-100"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setGlobalDragging(true)
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setGlobalDragging(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setGlobalDragging(false)
        if (activeFolderId && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          handleImportFiles(activeFolderId, e.dataTransfer.files)
        }
      }}
    >
      {/* Global Drag Overlay (pointer-events-none so it can never block clicks if drag is cancelled) */}
      {globalDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-zinc-500 bg-zinc-900/95 px-10 py-8 text-center">
            <Upload className="h-7 w-7 text-zinc-200" />
            <p className="text-sm font-semibold text-white">
              添加到「{getFolderName(activeFolderId)}」
            </p>
          </div>
        </div>
      )}

      {/* Top Production Bar: Dashboard Valve + Learning Notes Tab (+ Open Doc Tabs) | Parallel Manual & Settings */}
      <header
        className={`qs-titlebar-drag sticky top-0 z-30 flex h-12 items-end justify-between border-b border-zinc-800/90 bg-[#090b0f] pt-1.5 ${
          getDesktopBridge()?.isDesktop
            ? getDesktopBridge()?.platform === 'darwin'
              ? 'pl-[80px] pr-3'
              : 'pl-3 pr-[144px]'
            : 'px-3'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-end gap-1 overflow-x-auto">
          {/* Return to Dashboard */}
          <button
            onClick={() => setActiveView({ type: 'dashboard' })}
            className="mb-1.5 mr-1 flex shrink-0 items-center gap-1.5 rounded-md border border-zinc-800/80 bg-zinc-900/70 px-2.5 py-1 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 hover:text-white"
            title="返回 Dashboard"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Dashboard</span>
          </button>

          {/* Learning Notes / Library Tab */}
          <button
            onClick={() => setActiveView({ type: 'library' })}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-t-lg border border-b-0 px-3 py-2 text-xs font-medium transition ${
              activeView.type === 'library'
                ? 'border-zinc-800 bg-[#0c0e12] text-zinc-100'
                : 'border-transparent text-zinc-400 hover:bg-zinc-900/70 hover:text-zinc-200'
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>学习笔记</span>
          </button>

          {/* Open Document Process Tabs */}
          {openTabs.map((tab) => {
            const isActive = activeView.type === 'doc' && activeView.docId === tab.docId
            return (
              <div
                key={tab.docId}
                onClick={() => setActiveView({ type: 'doc', docId: tab.docId })}
                onMouseDown={(e) => {
                  if (e.button === 1) {
                    e.preventDefault()
                    handleCloseTab(tab.docId)
                  }
                }}
                className={`qs-titlebar-no-drag group flex max-w-[200px] shrink-0 cursor-pointer items-center gap-2 rounded-t-lg border border-b-0 px-3 py-2 text-xs transition ${
                  isActive
                    ? 'border-zinc-800 bg-[#111318] text-zinc-100'
                    : 'border-transparent bg-transparent text-zinc-400 hover:bg-zinc-900/70 hover:text-zinc-200'
                }`}
                title={tab.title}
              >
                <TabKindIcon kind={tab.kind} />
                <span className="truncate font-medium">{tab.title}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleCloseTab(tab.docId)
                  }}
                  className="ml-0.5 rounded p-0.5 text-zinc-500 opacity-70 transition hover:bg-zinc-700/80 hover:text-zinc-100 group-hover:opacity-100"
                  title="关闭标签页"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )
          })}
        </div>

        {/* Right Parallel Core Modules: MusicBox | AI Tutor | QuickNote | Manual | Settings */}
        <div className="mb-1.5 ml-2 flex shrink-0 items-center gap-1.5">
          <MusicBoxButton />

          <button
            onClick={toggleAgentDock}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              agentDockOpen
                ? 'border-blue-400/50 bg-blue-500/15 text-blue-200'
                : 'border-zinc-800/90 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
            }`}
            title="打开/收起 AI 导师学习面板 (Alt+A)"
          >
            <Sparkles className="h-3.5 w-3.5 text-blue-400" />
            <span className="hidden sm:inline">AI 导师</span>
          </button>

          {activeView.type === 'doc' && (
            <button
              onClick={toggleFloatingPad}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                floatingPadOpen
                  ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                  : 'border-zinc-800/90 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
              }`}
              title="打开/关闭随手记浮窗 (Alt+N)"
            >
              <StickyNote className="h-3.5 w-3.5 text-amber-300" />
              <span className="hidden sm:inline">随手记</span>
            </button>
          )}

          <button
            onClick={() => setActiveView({ type: 'manual' })}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              activeView.type === 'manual'
                ? 'border-zinc-700 bg-zinc-800 text-zinc-100'
                : 'border-zinc-800/90 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">使用手册</span>
          </button>

          <button
            onClick={() => setActiveView({ type: 'settings' })}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              activeView.type === 'settings'
                ? 'border-zinc-700 bg-zinc-800 text-zinc-100'
                : 'border-zinc-800/90 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">设置</span>
          </button>
        </div>
      </header>

      {/* Main Content + Optional Non-Intrusive Student Agent Dock */}
      <div className="relative flex flex-1 min-w-0">
        <main className="relative min-w-0 flex-1">
        <Suspense
          fallback={
            <div className="flex h-[calc(100vh-48px)] items-center justify-center text-xs text-zinc-500">
              正在加载工作区...
            </div>
          }
        >
          {activeView.type === 'library' && (
          <LibraryView
            folders={folders}
            activeFolderId={activeFolderId}
            documents={documents}
            notes={courseNotes}
            openTabIds={openTabIds}
            annotationsMap={annotationsMap}
            settings={settings}
            onSelectFolder={setActiveFolderId}
            onOpenCreateCourseModal={() => setCreateCourseOpen(true)}
            onUpdateFolder={handleUpdateFolder}
            onDeleteFolder={handleDeleteFolder}
            onCreateSubfolder={handleCreateSubfolder}
            onRenameSubfolder={handleRenameSubfolder}
            onMoveSubfolder={handleMoveSubfolder}
            onDeleteSubfolder={handleDeleteSubfolder}
            onCreateBlankDoc={handleCreateBlankDoc}
            onDuplicateDocs={handleDuplicateDocs}
            onOpenDoc={handleOpenDoc}
            onRenameDoc={handleRenameDoc}
            onMoveDocs={handleMoveDocs}
            onDeleteDocs={handleDeleteDocs}
            onConvertDocToPdf={handleConvertDocToPdf}
            onImportFiles={handleImportFiles}
            onCreateNote={handleCreateNote}
            onUpdateNote={handleUpdateNote}
            onMoveNotes={handleMoveNotes}
            onDeleteNotes={handleDeleteNotes}
            onOpenNoteInFloatingPad={openNoteInFloatingPad}
            onNotify={notify}
          />
        )}

        {activeView.type === 'manual' && (
          <ManualView onReopenOnboarding={() => setOnboardingOpen(true)} />
        )}

        {activeView.type === 'settings' && (
          <SettingsView
            settings={settings}
            backendHealth={backendHealth}
            onUpdateSettings={updateSettings}
            onCheckHealth={async () => {
              const res = await refreshBackendHealth()
              notify(
                res.online ? `已连接本地后端 (${settings.backendUrl})` : '未检测到本地后端',
                res.online ? 'success' : 'info',
              )
            }}
            isCheckingHealth={checkingHealth}
          />
        )}

        {openTabs.map((tab) => {
          const doc = documents.find((d) => d.id === tab.docId)
          if (!doc) return null
          const docFolder = folders.find((f) => f.id === doc.folderId)
          const isVisible = activeView.type === 'doc' && activeView.docId === tab.docId
          return (
            <div key={tab.docId} className={isVisible ? 'block' : 'hidden'}>
              <DocumentReader
                folderName={docFolder?.name ?? '学习笔记'}
                courseDiscipline={docFolder?.discipline ?? 'general'}
                courseGlossary={docFolder?.glossary ?? []}
                onAddGlossaryTerm={(term, translation) =>
                  handleAddGlossaryTerm(doc.folderId, term, translation)
                }
                activeDoc={doc}
                isActive={isVisible}
                localFile={localFileMap[doc.id]}
                annotations={annotationsMap[doc.id] ?? []}
                settings={settings}
                backendHealth={backendHealth}
                onUpdateDocument={updateDocument}
                onSaveTextDocContent={handleSaveTextDocContent}
                onChangeAnnotations={handleChangeAnnotations}
                onOpenSettings={() => setActiveView({ type: 'settings' })}
                onNotify={notify}
              />
            </div>
          )
        })}
        </Suspense>
      </main>
      {agentDockOpen && (
        <Suspense fallback={null}>
          <StudentAgentDock
            open={agentDockOpen}
            pinned={agentDockPinned}
            onTogglePin={() => setAgentDockPinned((p) => !p)}
            onClose={() => setAgentDockOpen(false)}
            activeFolder={currentActiveFolder}
            documents={documents}
            notes={courseNotes}
            annotationsMap={annotationsMap}
            activeDoc={currentOpenDoc}
            qsSettings={settings}
            onSyncApiSettings={(cfg) => {
              const next: AppSettings = {
                ...settings,
                aiApiBaseUrl: cfg.baseUrl,
                aiModel: cfg.model,
                aiApiKey: cfg.apiKey,
              }
              setSettings(next)
              saveSettings(next)
            }}
            onSaveToNewNote={handleSaveAgentToNewNote}
            onSaveToPageAnnotation={handleSaveAgentToPageAnnotation}
            onJumpToPage={handleJumpToDocPage}
            onUpdateDocumentPages={handleUpdateDocumentPages}
            onNotify={notify}
          />
        </Suspense>
      )}
      </div>

      {/* Course Creation Modal (inside Learning Notes module) */}
      <CreateCourseModal
        open={createCourseOpen}
        onClose={() => setCreateCourseOpen(false)}
        onSubmit={handleCreateCourseSubmit}
      />

      {/* Global Floating Quick-Note & Pen Sketchpad */}
      {floatingPadOpen && (
        <Suspense fallback={null}>
          <FloatingNotePad
            open={floatingPadOpen}
            settings={settings}
            folders={folders}
            activeFolderId={activeFolderId}
            notes={courseNotes}
            selectedNoteId={floatingNoteId}
            initialTab={floatingPadTab}
            onSelectNote={setFloatingNoteId}
            onCreateNote={handleCreateNote}
            onUpdateNote={handleUpdateNote}
            onDeleteNote={(id) => handleDeleteNotes([id])}
            onClose={() => setFloatingPadOpen(false)}
            onNotify={notify}
          />
        </Suspense>
      )}

      {/* First-Run Dismissible Onboarding Guide */}
      <OnboardingModal
        open={onboardingOpen}
        onDismiss={dismissOnboarding}
        onOpenManual={() => setActiveView({ type: 'manual' })}
      />

      {/* Minimal Dismissible Toast */}
      {toastBanner}
    </div>
  )
}

export default App
