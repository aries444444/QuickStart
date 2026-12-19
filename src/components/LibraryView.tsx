import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bold,
  BookOpen,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Download,
  Edit2,
  FileCode2,
  FileOutput,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  FolderTree,
  FolderUp,
  Heading2,
  Highlighter,
  Image as ImageIcon,
  Italic,
  Languages,
  List,
  Loader2,
  NotebookPen,
  Pen,
  Plus,
  Presentation,
  Quote,
  Scissors,
  Search,
  Sigma,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react'
import {
  ACCEPTED_MIME_STRING,
  formatFileSize,
  getDocumentKindMeta,
} from '../lib/documents'
import { exportNoteAsPdf } from '../lib/convertToPdf'
import { saveExportFile } from '../lib/export'
import {
  buildFolderTree,
  collectAllSubfolders,
  compareNaturalZh,
  getBaseName,
  getParentSubPath,
  isSameOrDescendantPath,
  joinSubPath,
  normalizeSubPath,
  remapPathAfterSubfolderDelete,
  remapPathAfterSubfolderRename,
  resolveUniqueName,
  type FolderTreeNode,
} from '../lib/folderHierarchy'
import { BUILTIN_DISCIPLINE_GLOSSARY, COURSE_DISCIPLINES, getDisciplineMeta } from '../lib/glossary'
import { HIGHLIGHT_COLORS } from '../lib/storage'
import { MathEnhancedTextarea, type MathTextareaHandle } from './MathEnhancedTextarea'
import type {
  AppSettings,
  CourseDiscipline,
  CourseFolder,
  CourseNote,
  DocumentAnnotation,
  DocumentItem,
  DocumentKind,
} from '../types'

interface LibraryViewProps {
  folders: CourseFolder[]
  activeFolderId: string
  documents: DocumentItem[]
  notes: CourseNote[]
  openTabIds: Set<string>
  annotationsMap: Record<string, DocumentAnnotation[]>
  settings: AppSettings
  onSelectFolder: (folderId: string) => void
  onOpenCreateCourseModal: () => void
  onUpdateFolder: (folderId: string, patch: Partial<CourseFolder>) => void
  onDeleteFolder: (folderId: string) => void
  onCreateSubfolder: (
    folderId: string,
    fullSubPath: string,
  ) => { ok: true; createdPath: string } | { ok: false; error: string }
  onRenameSubfolder: (
    folderId: string,
    oldSubPath: string,
    newSubPath: string,
  ) => { ok: true; newSubPath: string } | { ok: false; error: string }
  onMoveSubfolder: (
    sourceFolderId: string,
    sourceSubPath: string,
    targetFolderId: string,
    targetParentSubPath: string,
  ) => { ok: true; newSubPath: string } | { ok: false; error: string }
  onDeleteSubfolder: (folderId: string, targetSubPath: string) => boolean
  onCreateBlankDoc: (
    folderId: string,
    subPath: string,
    title: string,
    kind?: 'markdown' | 'text',
    initialContent?: string,
  ) => Promise<DocumentItem | null>
  onDuplicateDocs: (docIds: string[], targetFolderId: string, targetSubPath?: string) => Promise<void>
  onOpenDoc: (item: DocumentItem) => void
  onRenameDoc: (docId: string, title: string) => void
  onMoveDocs: (docIds: string[], targetFolderId: string, targetSubPath?: string) => void
  onDeleteDocs: (docIds: string[]) => void
  onConvertDocToPdf: (doc: DocumentItem) => void
  onImportFiles: (
    folderId: string,
    files: FileList | File[],
    options?: { baseSubPath?: string; stripRootFolder?: boolean },
  ) => void
  onCreateNote: (folderId: string, title?: string, initialContent?: string) => CourseNote
  onUpdateNote: (
    noteId: string,
    patch: Partial<Pick<CourseNote, 'title' | 'content' | 'sketchDataUrl' | 'folderId'>>,
  ) => void
  onMoveNotes: (noteIds: string[], targetFolderId: string) => void
  onDeleteNotes: (noteIds: string[]) => void
  onOpenNoteInFloatingPad: (noteId: string, initialTab?: 'text' | 'draw') => void
  onNotify: (msg: string, type?: 'info' | 'success' | 'error') => void
}

const EXPLORER_DRAG_MIME = 'application/x-qs-explorer'

interface ExplorerClipboard {
  mode: 'cut' | 'copy'
  folderId: string
  docIds: string[]
  subPaths: string[]
}

interface ExplorerContextMenu {
  x: number
  y: number
  target:
    | { kind: 'blank' }
    | { kind: 'subfolder'; fullPath: string; name: string; fileCount: number }
    | { kind: 'doc'; doc: DocumentItem }
}

function FormatIcon({ kind, className }: { kind: DocumentKind; className?: string }) {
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

function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch {
    return ''
  }
}

export function LibraryView({
  folders,
  activeFolderId,
  documents,
  notes,
  openTabIds,
  annotationsMap,
  settings,
  onSelectFolder,
  onOpenCreateCourseModal,
  onUpdateFolder,
  onDeleteFolder,
  onCreateSubfolder,
  onRenameSubfolder,
  onMoveSubfolder,
  onDeleteSubfolder,
  onCreateBlankDoc,
  onDuplicateDocs,
  onOpenDoc,
  onRenameDoc,
  onMoveDocs,
  onDeleteDocs,
  onConvertDocToPdf,
  onImportFiles,
  onCreateNote,
  onUpdateNote,
  onMoveNotes,
  onDeleteNotes,
  onOpenNoteInFloatingPad,
  onNotify,
}: LibraryViewProps) {
  const [subTab, setSubTab] = useState<'files' | 'note'>('files')
  const [currentSubPath, setCurrentSubPath] = useState('')
  const [viewMode, setViewMode] = useState<'tree' | 'flat'>('tree')
  const [query, setQuery] = useState('')
  const [kindFilter, setKindFilter] = useState<string>('ALL')
  const [sortBy, setSortBy] = useState<'name' | 'annotations' | 'size'>('name')
  const [isDragging, setIsDragging] = useState(false)

  // Windows Explorer navigation history, tree expansion, clipboard, context menu & dropdowns
  const [navHistory, setNavHistory] = useState<Array<{ folderId: string; subPath: string }>>(() =>
    activeFolderId ? [{ folderId: activeFolderId, subPath: '' }] : [],
  )
  const [navIndex, setNavIndex] = useState(0)
  const [expandedTreeKeys, setExpandedTreeKeys] = useState<Set<string>>(() =>
    activeFolderId ? new Set([`course:${activeFolderId}`]) : new Set(),
  )
  const [selectedSubPaths, setSelectedSubPaths] = useState<Set<string>>(new Set())
  const [clipboard, setClipboard] = useState<ExplorerClipboard | null>(null)
  const [dragOverKey, setDragOverKey] = useState<string | null>(null)
  const [ctxMenu, setCtxMenu] = useState<ExplorerContextMenu | null>(null)
  const [newMenuOpen, setNewMenuOpen] = useState(false)
  const [importMenuOpen, setImportMenuOpen] = useState(false)
  const [creatingDocKind, setCreatingDocKind] = useState<'markdown' | 'text' | null>(null)
  const [newDocName, setNewDocName] = useState('')
  const [pendingDelete, setPendingDelete] = useState<
    | { kind: 'course'; folder: CourseFolder }
    | {
        kind: 'subfolder'
        folderId: string
        fullPath: string
        name: string
        fileCount: number
        subCount: number
      }
    | { kind: 'items'; folderId: string; docIds: string[]; subPaths: string[]; title?: string }
    | { kind: 'notes'; noteIds: string[]; title?: string }
    | null
  >(null)

  // Course notes management state
  const [noteQuery, setNoteQuery] = useState('')
  const [noteSortBy, setNoteSortBy] = useState<'updated' | 'title' | 'created'>('updated')
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<string>>(new Set())
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null)
  const [renamingNoteId, setRenamingNoteId] = useState<string | null>(null)
  const [renamingNoteTitle, setRenamingNoteTitle] = useState('')
  const [movingNoteId, setMovingNoteId] = useState<string | null>(null)
  const [noteViewMode, setNoteViewMode] = useState<'rich' | 'source'>('rich')
  const noteEditorRef = useRef<MathTextareaHandle>(null)

  // Subfolder inline creation / rename
  const [creatingSubfolder, setCreatingSubfolder] = useState(false)
  const [newSubfolderName, setNewSubfolderName] = useState('')
  const [editingSubfolderPath, setEditingSubfolderPath] = useState<string | null>(null)
  const [editingSubfolderName, setEditingSubfolderName] = useState('')

  // File selection & inline editing
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [editingDocId, setEditingDocId] = useState<string | null>(null)
  const [editingDocTitle, setEditingDocTitle] = useState('')
  const [movingDocId, setMovingDocId] = useState<string | null>(null)

  // Course editing / glossary modal
  const [editingFolder, setEditingFolder] = useState(false)
  const [folderNameDraft, setFolderNameDraft] = useState('')
  const [folderDescDraft, setFolderDescDraft] = useState('')
  const [glossaryModalOpen, setGlossaryModalOpen] = useState(false)
  const [newGlossaryTerm, setNewGlossaryTerm] = useState('')
  const [newGlossaryTrans, setNewGlossaryTrans] = useState('')
  const [exportingNotePdf, setExportingNotePdf] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)

  const activeFolder = folders.find((f) => f.id === activeFolderId) ?? folders[0] ?? null
  const folderDocs = useMemo(
    () => (activeFolder ? documents.filter((d) => d.folderId === activeFolder.id) : []),
    [activeFolder, documents],
  )
  const folderNotes = useMemo(
    () => (activeFolder ? notes.filter((n) => n.folderId === activeFolder.id) : []),
    [activeFolder, notes],
  )

  // Precompute recursive folder tree for every course (left Explorer navigation pane)
  const courseTrees = useMemo(() => {
    const map = new Map<string, FolderTreeNode[]>()
    for (const f of folders) {
      map.set(f.id, buildFolderTree(f, documents))
    }
    return map
  }, [folders, documents])

  const filteredNotes = useMemo(() => {
    const q = noteQuery.trim().toLowerCase()
    return folderNotes
      .filter((n) => {
        if (!q) return true
        return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
      })
      .sort((a, b) => {
        if (noteSortBy === 'title') return a.title.localeCompare(b.title, 'zh-CN')
        if (noteSortBy === 'created') return b.createdAt.localeCompare(a.createdAt)
        return b.updatedAt.localeCompare(a.updatedAt)
      })
  }, [folderNotes, noteQuery, noteSortBy])

  const activeNote = useMemo(
    () => folderNotes.find((n) => n.id === activeNoteId) ?? null,
    [activeNoteId, folderNotes],
  )

  const allFilteredNotesSelected =
    filteredNotes.length > 0 && filteredNotes.every((n) => selectedNoteIds.has(n.id))

  const toggleSelectAllNotes = () => {
    if (allFilteredNotesSelected) setSelectedNoteIds(new Set())
    else setSelectedNoteIds(new Set(filteredNotes.map((n) => n.id)))
  }

  const toggleSelectOneNote = (noteId: string) => {
    setSelectedNoteIds((prev) => {
      const next = new Set(prev)
      if (next.has(noteId)) next.delete(noteId)
      else next.add(noteId)
      return next
    })
  }

  const commitNoteRename = (noteId: string) => {
    const trimmed = renamingNoteTitle.trim()
    if (trimmed) onUpdateNote(noteId, { title: trimmed })
    setRenamingNoteId(null)
  }

  const insertNoteFormat = (prefix: string, suffix = '', placeholder = '') => {
    noteEditorRef.current?.insertFormat(prefix, suffix, placeholder)
  }

  // Compute all known subfolder paths inside the active course (using tested folderHierarchy engine)
  const allSubfolderPaths = useMemo(
    () => (activeFolder ? collectAllSubfolders(activeFolder, folderDocs) : []),
    [activeFolder, folderDocs],
  )

  // Direct child subfolders of `currentSubPath`
  const directChildFolders = useMemo(() => {
    if (viewMode === 'flat' || query.trim() || kindFilter !== 'ALL') return []
    const prefix = normalizeSubPath(currentSubPath)
    const children: Array<{ name: string; fullPath: string; fileCount: number; subCount: number }> =
      []

    for (const fullPath of allSubfolderPaths) {
      if (getParentSubPath(fullPath) !== prefix) continue
      const name = getBaseName(fullPath)
      const fileCount = folderDocs.filter((d) =>
        isSameOrDescendantPath(normalizeSubPath(d.subPath), fullPath),
      ).length
      const subCount = allSubfolderPaths.filter(
        (sp) => sp !== fullPath && isSameOrDescendantPath(sp, fullPath),
      ).length
      children.push({ name, fullPath, fileCount, subCount })
    }
    return children.sort((a, b) => compareNaturalZh(a.name, b.name))
  }, [allSubfolderPaths, currentSubPath, folderDocs, kindFilter, query, viewMode])

  const kindOptions = ['ALL', ...Array.from(new Set(folderDocs.map((d) => d.kind)))]

  // Files visible in current directory (or across entire course when searching / flat mode)
  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase()
    const isFilteringGlobally = viewMode === 'flat' || Boolean(q) || kindFilter !== 'ALL'
    const curr = normalizeSubPath(currentSubPath)

    return folderDocs
      .filter((doc) => {
        if (!isFilteringGlobally && normalizeSubPath(doc.subPath) !== curr) return false
        const matchKind = kindFilter === 'ALL' || doc.kind === kindFilter
        const matchQuery =
          !q ||
          doc.title.toLowerCase().includes(q) ||
          doc.fileName.toLowerCase().includes(q) ||
          normalizeSubPath(doc.subPath).toLowerCase().includes(q)
        return matchKind && matchQuery
      })
      .sort((a, b) => {
        if (sortBy === 'annotations') {
          return (annotationsMap[b.id]?.length ?? 0) - (annotationsMap[a.id]?.length ?? 0)
        }
        if (sortBy === 'size') return b.sizeBytes - a.sizeBytes
        return compareNaturalZh(a.title, b.title)
      })
  }, [annotationsMap, currentSubPath, folderDocs, kindFilter, query, sortBy, viewMode])

  const breadcrumbSegments = useMemo(() => {
    const clean = normalizeSubPath(currentSubPath)
    if (!clean) return []
    const parts = clean.split('/')
    return parts.map((name, idx) => ({
      name,
      path: parts.slice(0, idx + 1).join('/'),
    }))
  }, [currentSubPath])

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set())
    setSelectedSubPaths(new Set())
  }, [])

  const expandAncestorsInTree = useCallback((folderId: string, subPath: string) => {
    setExpandedTreeKeys((prev) => {
      const next = new Set(prev)
      next.add(`course:${folderId}`)
      const clean = normalizeSubPath(subPath)
      if (clean) {
        const parts = clean.split('/')
        for (let i = 1; i <= parts.length; i++) {
          next.add(`sub:${folderId}:${parts.slice(0, i).join('/')}`)
        }
      }
      return next
    })
  }, [])

  const navigateTo = useCallback(
    (targetFolderId: string, targetSubPath: string, opts?: { pushHistory?: boolean }) => {
      const clean = normalizeSubPath(targetSubPath)
      if (targetFolderId !== activeFolder?.id) {
        onSelectFolder(targetFolderId)
        setKindFilter('ALL')
        setSelectedNoteIds(new Set())
        setActiveNoteId(null)
        setEditingFolder(false)
      }
      setSubTab('files')
      setViewMode('tree')
      setCurrentSubPath(clean)
      clearSelection()
      setCreatingSubfolder(false)
      setCreatingDocKind(null)
      expandAncestorsInTree(targetFolderId, clean)

      if (opts?.pushHistory !== false) {
        setNavHistory((prev) => {
          const curr = prev[navIndex]
          if (curr && curr.folderId === targetFolderId && curr.subPath === clean) return prev
          const truncated = prev.slice(0, navIndex + 1)
          const next = [...truncated, { folderId: targetFolderId, subPath: clean }].slice(-40)
          setNavIndex(next.length - 1)
          return next
        })
      }
    },
    [activeFolder?.id, clearSelection, expandAncestorsInTree, navIndex, onSelectFolder],
  )

  const canGoBack = navIndex > 0
  const canGoForward = navIndex < navHistory.length - 1
  const canGoUp = normalizeSubPath(currentSubPath).length > 0

  const goBack = useCallback(() => {
    if (navIndex <= 0) return
    const target = navHistory[navIndex - 1]
    if (!target) return
    setNavIndex(navIndex - 1)
    navigateTo(target.folderId, target.subPath, { pushHistory: false })
  }, [navHistory, navIndex, navigateTo])

  const goForward = useCallback(() => {
    if (navIndex >= navHistory.length - 1) return
    const target = navHistory[navIndex + 1]
    if (!target) return
    setNavIndex(navIndex + 1)
    navigateTo(target.folderId, target.subPath, { pushHistory: false })
  }, [navHistory, navIndex, navigateTo])

  const goUp = useCallback(() => {
    if (!activeFolder || !canGoUp) return
    navigateTo(activeFolder.id, getParentSubPath(currentSubPath))
  }, [activeFolder, canGoUp, currentSubPath, navigateTo])

  const totalSelectedCount = selectedIds.size + selectedSubPaths.size
  const allFilteredSelected =
    filteredDocs.length > 0 && filteredDocs.every((d) => selectedIds.has(d.id))

  const toggleSelectAll = () => {
    if (allFilteredSelected && selectedSubPaths.size === directChildFolders.length) {
      clearSelection()
    } else {
      setSelectedIds(new Set(filteredDocs.map((d) => d.id)))
      setSelectedSubPaths(new Set(directChildFolders.map((s) => s.fullPath)))
    }
  }

  const toggleSelectOne = (docId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(docId)) next.delete(docId)
      else next.add(docId)
      return next
    })
  }

  const toggleSelectSubfolder = (fullPath: string) => {
    setSelectedSubPaths((prev) => {
      const next = new Set(prev)
      if (next.has(fullPath)) next.delete(fullPath)
      else next.add(fullPath)
      return next
    })
  }

  const startEditFolder = () => {
    if (!activeFolder) return
    setFolderNameDraft(activeFolder.name)
    setFolderDescDraft(activeFolder.description || '')
    setEditingFolder(true)
  }

  const saveEditFolder = () => {
    if (!activeFolder) return
    const trimmed = folderNameDraft.trim()
    if (!trimmed) return
    onUpdateFolder(activeFolder.id, {
      name: trimmed,
      description: folderDescDraft.trim(),
    })
    setEditingFolder(false)
  }

  const startCreateSubfolder = useCallback(() => {
    if (!activeFolder) return
    const existingNames = directChildFolders.map((c) => c.name)
    setSubTab('files')
    setViewMode('tree')
    setCreatingDocKind(null)
    setNewMenuOpen(false)
    setNewSubfolderName(resolveUniqueName(existingNames, '新建文件夹'))
    setCreatingSubfolder(true)
  }, [activeFolder, directChildFolders])

  const commitCreateSubfolder = () => {
    if (!activeFolder) return
    const cleanName = newSubfolderName.trim()
    if (!cleanName) {
      setCreatingSubfolder(false)
      return
    }
    const fullPath = joinSubPath(currentSubPath, cleanName)
    const res = onCreateSubfolder(activeFolder.id, fullPath)
    if (res.ok) {
      expandAncestorsInTree(activeFolder.id, currentSubPath)
      setNewSubfolderName('')
      setCreatingSubfolder(false)
    }
  }

  const startCreateBlankDoc = useCallback(
    (kind: 'markdown' | 'text') => {
      if (!activeFolder) return
      const existingTitles = filteredDocs.map((d) => d.title)
      const base = kind === 'markdown' ? '新建文档' : '新建文本文档'
      setSubTab('files')
      setViewMode('tree')
      setCreatingSubfolder(false)
      setNewMenuOpen(false)
      setNewDocName(resolveUniqueName(existingTitles, base))
      setCreatingDocKind(kind)
    },
    [activeFolder, filteredDocs],
  )

  const commitCreateBlankDoc = async () => {
    if (!activeFolder || !creatingDocKind) return
    const title = newDocName.trim()
    const kind = creatingDocKind
    setCreatingDocKind(null)
    setNewDocName('')
    if (!title) return
    await onCreateBlankDoc(activeFolder.id, currentSubPath, title, kind, '')
  }

  const commitRenameSubfolder = (oldFullPath: string) => {
    if (!activeFolder) return
    const cleanName = editingSubfolderName.trim()
    if (cleanName) {
      const res = onRenameSubfolder(activeFolder.id, oldFullPath, cleanName)
      if (res.ok) {
        setCurrentSubPath((prev) => remapPathAfterSubfolderRename(prev, oldFullPath, res.newSubPath))
        setSelectedSubPaths((prev) => {
          if (!prev.has(oldFullPath)) return prev
          const next = new Set(prev)
          next.delete(oldFullPath)
          next.add(res.newSubPath)
          return next
        })
        setEditingSubfolderPath(null)
      }
      return
    }
    setEditingSubfolderPath(null)
  }

  const requestDeleteSubfolder = useCallback(
    (folderId: string, fullPath: string, name: string, fileCount: number, subCount: number) => {
      setPendingDelete({ kind: 'subfolder', folderId, fullPath, name, fileCount, subCount })
    },
    [],
  )

  const requestDeleteItems = useCallback(
    (folderId: string, docIds: string[], subPaths: string[], singleTitle?: string) => {
      if (docIds.length === 0 && subPaths.length === 0) return
      if (subPaths.length === 1 && docIds.length === 0) {
        const p = subPaths[0]
        const sub = directChildFolders.find((c) => c.fullPath === p)
        setPendingDelete({
          kind: 'subfolder',
          folderId,
          fullPath: p,
          name: sub?.name ?? getBaseName(p),
          fileCount: sub?.fileCount ?? 0,
          subCount: sub?.subCount ?? 0,
        })
        return
      }
      setPendingDelete({
        kind: 'items',
        folderId,
        docIds,
        subPaths,
        title: singleTitle,
      })
    },
    [directChildFolders],
  )

  const requestDeleteNotes = useCallback((noteIds: string[], singleTitle?: string) => {
    if (noteIds.length === 0) return
    setPendingDelete({ kind: 'notes', noteIds, title: singleTitle })
  }, [])

  const commitDocRename = (docId: string) => {
    const trimmed = editingDocTitle.trim()
    if (trimmed) onRenameDoc(docId, trimmed)
    setEditingDocId(null)
  }

  // Cut / Copy / Paste Clipboard (Windows Explorer semantics)
  const handleCutSelection = useCallback(
    (override?: { docIds?: string[]; subPaths?: string[] }) => {
      if (!activeFolder) return
      const docIds = override?.docIds ?? Array.from(selectedIds)
      const subPaths = override?.subPaths ?? Array.from(selectedSubPaths)
      if (docIds.length === 0 && subPaths.length === 0) return
      setClipboard({ mode: 'cut', folderId: activeFolder.id, docIds, subPaths })
      onNotify(`已剪切 ${docIds.length + subPaths.length} 项，前往目标目录按 Ctrl+V 粘贴`, 'info')
    },
    [activeFolder, onNotify, selectedIds, selectedSubPaths],
  )

  const handleCopySelection = useCallback(
    (override?: { docIds?: string[] }) => {
      if (!activeFolder) return
      const docIds = override?.docIds ?? Array.from(selectedIds)
      if (docIds.length === 0) {
        if (selectedSubPaths.size > 0) {
          onNotify('文件夹请使用剪切 (Ctrl+X) 或拖拽移动', 'info')
        }
        return
      }
      setClipboard({ mode: 'copy', folderId: activeFolder.id, docIds, subPaths: [] })
      onNotify(`已复制 ${docIds.length} 个文件，按 Ctrl+V 粘贴副本`, 'info')
    },
    [activeFolder, onNotify, selectedIds, selectedSubPaths.size],
  )

  const handlePasteClipboard = useCallback(async () => {
    if (!activeFolder || !clipboard) return
    const targetSub = normalizeSubPath(currentSubPath)
    if (clipboard.mode === 'copy') {
      if (clipboard.docIds.length > 0) {
        await onDuplicateDocs(clipboard.docIds, activeFolder.id, targetSub)
      }
      return
    }
    // Cut -> Move
    let movedAny = false
    for (const sp of clipboard.subPaths) {
      const res = onMoveSubfolder(clipboard.folderId, sp, activeFolder.id, targetSub)
      if (res.ok) {
        movedAny = true
        if (clipboard.folderId === activeFolder.id) {
          setCurrentSubPath((prev) => remapPathAfterSubfolderRename(prev, sp, res.newSubPath))
        }
      }
    }
    if (clipboard.docIds.length > 0) {
      onMoveDocs(clipboard.docIds, activeFolder.id, targetSub)
      movedAny = true
    }
    if (movedAny) {
      setClipboard(null)
      clearSelection()
    }
  }, [
    activeFolder,
    clearSelection,
    clipboard,
    currentSubPath,
    onDuplicateDocs,
    onMoveDocs,
    onMoveSubfolder,
  ])

  // Internal Drag-and-Drop onto any folder row, breadcrumb segment, or left tree node
  const handleDropOnTarget = useCallback(
    (targetFolderId: string, targetSubPath: string, dt: DataTransfer) => {
      setDragOverKey(null)
      setIsDragging(false)
      const raw = dt.getData(EXPLORER_DRAG_MIME)
      if (raw) {
        try {
          const payload = JSON.parse(raw) as
            | { kind: 'docs'; docIds: string[] }
            | { kind: 'subfolder'; sourceFolderId: string; sourceSubPath: string }
          if (payload.kind === 'docs' && payload.docIds.length > 0) {
            onMoveDocs(payload.docIds, targetFolderId, targetSubPath)
            clearSelection()
          } else if (payload.kind === 'subfolder') {
            const res = onMoveSubfolder(
              payload.sourceFolderId,
              payload.sourceSubPath,
              targetFolderId,
              targetSubPath,
            )
            if (res.ok && payload.sourceFolderId === activeFolder?.id) {
              setCurrentSubPath((prev) =>
                remapPathAfterSubfolderRename(prev, payload.sourceSubPath, res.newSubPath),
              )
              clearSelection()
            }
          }
          return
        } catch {
          // Ignore malformed internal drag payload
        }
      }
      if (dt.files && dt.files.length > 0) {
        onImportFiles(targetFolderId, dt.files, {
          baseSubPath: targetSubPath,
          stripRootFolder: false,
        })
      }
    },
    [activeFolder?.id, clearSelection, onImportFiles, onMoveDocs, onMoveSubfolder],
  )

  // Close floating menus on outside click or Escape
  useEffect(() => {
    if (!ctxMenu && !newMenuOpen && !importMenuOpen) return
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (!target?.closest('[data-explorer-menu]')) {
        setCtxMenu(null)
        setNewMenuOpen(false)
        setImportMenuOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCtxMenu(null)
        setNewMenuOpen(false)
        setImportMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [ctxMenu, importMenuOpen, newMenuOpen])

  useEffect(() => {
    if (!pendingDelete) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingDelete(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pendingDelete])

  // Windows Explorer Keyboard Shortcuts (active in Files tab when not typing in inputs)
  useEffect(() => {
    if (subTab !== 'files' || !activeFolder) return
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null
      const inInput =
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.isContentEditable)
      if (inInput) return

      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault()
        goBack()
        return
      }
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault()
        goForward()
        return
      }
      if ((e.altKey && e.key === 'ArrowUp') || (!e.ctrlKey && !e.metaKey && e.key === 'Backspace')) {
        if (canGoUp) {
          e.preventDefault()
          goUp()
        }
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        startCreateSubfolder()
        return
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'x') {
        if (selectedIds.size > 0 || selectedSubPaths.size > 0) {
          e.preventDefault()
          handleCutSelection()
        }
        return
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'c') {
        if (selectedIds.size > 0 || selectedSubPaths.size > 0) {
          e.preventDefault()
          handleCopySelection()
        }
        return
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'v') {
        if (clipboard) {
          e.preventDefault()
          void handlePasteClipboard()
        }
        return
      }
      if (e.key === 'F2') {
        if (selectedSubPaths.size === 1 && selectedIds.size === 0) {
          e.preventDefault()
          const targetPath = Array.from(selectedSubPaths)[0]
          setEditingSubfolderPath(targetPath)
          setEditingSubfolderName(getBaseName(targetPath))
        } else if (selectedIds.size === 1 && selectedSubPaths.size === 0) {
          e.preventDefault()
          const docId = Array.from(selectedIds)[0]
          const doc = filteredDocs.find((d) => d.id === docId)
          if (doc) {
            setEditingDocId(doc.id)
            setEditingDocTitle(doc.title)
          }
        }
        return
      }
      if (e.key === 'Enter') {
        if (selectedSubPaths.size === 1 && selectedIds.size === 0) {
          e.preventDefault()
          navigateTo(activeFolder.id, Array.from(selectedSubPaths)[0])
        } else if (selectedIds.size === 1 && selectedSubPaths.size === 0) {
          const doc = filteredDocs.find((d) => d.id === Array.from(selectedIds)[0])
          if (doc) {
            e.preventDefault()
            onOpenDoc(doc)
          }
        }
        return
      }
      if (e.key === 'Delete') {
        if (pendingDelete) return
        if (selectedSubPaths.size > 0 || selectedIds.size > 0) {
          e.preventDefault()
          const singleDocTitle =
            selectedIds.size === 1 && selectedSubPaths.size === 0
              ? filteredDocs.find((d) => d.id === Array.from(selectedIds)[0])?.title
              : undefined
          requestDeleteItems(
            activeFolder.id,
            Array.from(selectedIds),
            Array.from(selectedSubPaths),
            singleDocTitle,
          )
        }
        return
      }
      if (e.key === 'Escape') {
        if (pendingDelete) {
          setPendingDelete(null)
          return
        }
        setClipboard(null)
        clearSelection()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    activeFolder,
    canGoUp,
    clearSelection,
    clipboard,
    filteredDocs,
    goBack,
    goForward,
    goUp,
    handleCopySelection,
    handleCutSelection,
    handlePasteClipboard,
    navigateTo,
    onOpenDoc,
    pendingDelete,
    requestDeleteItems,
    selectedIds,
    selectedSubPaths,
    startCreateSubfolder,
    subTab,
  ])

  const buildCourseAnnotationsMarkdown = (): string | null => {
    if (!activeFolder) return null
    const sections: string[] = []
    for (const doc of folderDocs) {
      const anns = annotationsMap[doc.id] ?? []
      if (anns.length === 0) continue
      const pathPrefix = doc.subPath ? `${doc.subPath}/` : ''
      sections.push(`## ${pathPrefix}${doc.title}`)
      for (const a of [...anns].sort((x, y) => x.pageNumber - y.pageNumber)) {
        const colorLabel = HIGHLIGHT_COLORS[a.color]?.name ?? a.color
        sections.push(`- [第 ${a.pageNumber} 页 · ${colorLabel}] > ${a.quote.replace(/\n+/g, ' ')}`)
        if (a.comment.trim()) sections.push(`  - 注释：${a.comment.trim()}`)
      }
      sections.push('')
    }
    if (sections.length === 0) return null
    return `# ${activeFolder.name} — 注释汇总\n\n${sections.join('\n')}`
  }

  const compileAnnotationsAsNewNote = () => {
    if (!activeFolder) return
    const md = buildCourseAnnotationsMarkdown()
    if (!md) return
    const dateTag = new Date().toISOString().slice(5, 10)
    const created = onCreateNote(activeFolder.id, `${activeFolder.name} 注释汇总 (${dateTag})`, md)
    setActiveNoteId(created.id)
    onNotify('已汇总本课注释为新笔记', 'success')
  }

  const appendAnnotationsToActiveNote = () => {
    if (!activeNote) return
    const md = buildCourseAnnotationsMarkdown()
    if (!md) return
    const existing = activeNote.content.trim()
    const next = existing ? `${existing}\n\n---\n\n${md}` : md
    onUpdateNote(activeNote.id, { content: next })
    onNotify('已将本课注释追加到当前笔记', 'success')
  }

  const exportSingleNote = async (note: CourseNote) => {
    const content = note.content || `# ${note.title}\n`
    const res = await saveExportFile({
      fileName: `${note.title}.md`,
      content,
      mimeType: 'text/markdown;charset=utf-8',
      settings,
    })
    onNotify(res.savedPath ? `已导出至 ${res.savedPath}` : `已导出「${note.title}」`, 'success')
  }

  const handleExportSingleNotePdf = async (note: CourseNote) => {
    setExportingNotePdf(true)
    try {
      const res = await exportNoteAsPdf(note.title, note.content || `# ${note.title}\n`, settings)
      onNotify(
        res.savedPath
          ? `PDF 已导出至 ${res.savedPath}`
          : `已生成 PDF（${res.engine}）`,
        'success',
      )
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'PDF 导出失败', 'error')
    } finally {
      setExportingNotePdf(false)
    }
  }

  const handleAddCourseGlossaryEntry = () => {
    if (!activeFolder) return
    const term = newGlossaryTerm.trim()
    const translation = newGlossaryTrans.trim()
    if (!term || !translation) return
    const prev = activeFolder.glossary ?? []
    const next = [
      { id: `gl-${Date.now()}-${Math.floor(Math.random() * 1000)}`, term, translation },
      ...prev.filter((g) => g.term.toLowerCase() !== term.toLowerCase()),
    ]
    onUpdateFolder(activeFolder.id, { glossary: next })
    setNewGlossaryTerm('')
    setNewGlossaryTrans('')
    onNotify(`已添加本课术语「${term} → ${translation}」`, 'success')
  }

  const handleRemoveCourseGlossaryEntry = (id: string) => {
    if (!activeFolder) return
    const next = (activeFolder.glossary ?? []).filter((g) => g.id !== id)
    onUpdateFolder(activeFolder.id, { glossary: next })
  }

  const courseTotalAnnotations = folderDocs.reduce(
    (sum, doc) => sum + (annotationsMap[doc.id]?.length ?? 0),
    0,
  )

  return (
    <div className="flex h-[calc(100vh-48px)] overflow-hidden bg-[#0c0e12]">
      {/* Left Course Folders Sidebar */}
      <aside className="flex w-64 shrink-0 flex-col border-r border-zinc-800/90 bg-[#0f1117]">
        <div className="flex items-center justify-between border-b border-zinc-800/80 px-3.5 py-3">
          <span className="text-xs font-semibold tracking-wide text-zinc-300">课程文件夹</span>
          <button
            onClick={onOpenCreateCourseModal}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-100 transition hover:border-zinc-600 hover:bg-zinc-800"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            新建课程
          </button>
        </div>

        <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
          {folders.length === 0 ? (
            <div className="p-4 text-center text-xs text-zinc-500">暂无课程</div>
          ) : (
            folders.map((folder) => {
              const isActiveCourse = activeFolder?.id === folder.id
              const isCourseRootActive = isActiveCourse && !normalizeSubPath(currentSubPath)
              const count = documents.filter((d) => d.folderId === folder.id).length
              const treeNodes = courseTrees.get(folder.id) ?? []
              const courseTreeKey = `course:${folder.id}`
              const isExpanded = expandedTreeKeys.has(courseTreeKey)
              const isDropTarget = dragOverKey === courseTreeKey

              return (
                <div key={folder.id} className="space-y-0.5">
                  <div
                    onClick={() => navigateTo(folder.id, '')}
                    onDragOver={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      setDragOverKey(courseTreeKey)
                    }}
                    onDragLeave={() => {
                      setDragOverKey((k) => (k === courseTreeKey ? null : k))
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      handleDropOnTarget(folder.id, '', e.dataTransfer)
                    }}
                    className={`group flex cursor-pointer items-center justify-between gap-1.5 rounded-lg px-1.5 py-1.5 text-xs transition ${
                      isDropTarget
                        ? 'bg-blue-500/15 text-blue-200 ring-1 ring-blue-500/50'
                        : isCourseRootActive
                          ? 'bg-zinc-800/90 text-zinc-100'
                          : isActiveCourse
                            ? 'bg-zinc-900/70 text-zinc-200'
                            : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setExpandedTreeKeys((prev) => {
                            const next = new Set(prev)
                            if (next.has(courseTreeKey)) next.delete(courseTreeKey)
                            else next.add(courseTreeKey)
                            return next
                          })
                        }}
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 ${
                          treeNodes.length === 0 ? 'invisible' : ''
                        }`}
                        title={isExpanded ? '折叠子目录' : '展开子目录'}
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-3 w-3" />
                        ) : (
                          <ChevronRight className="h-3 w-3" />
                        )}
                      </button>
                      {isActiveCourse ? (
                        <FolderOpen className="h-4 w-4 shrink-0 text-amber-300/90" />
                      ) : (
                        <Folder className="h-4 w-4 shrink-0 text-zinc-500" />
                      )}
                      <span className="truncate font-medium">{folder.name}</span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <span className="rounded bg-zinc-900/90 px-1.5 py-0.5 text-[10px] text-zinc-500">
                        {count}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setPendingDelete({ kind: 'course', folder })
                        }}
                        className="rounded p-1 text-zinc-500 opacity-0 transition group-hover:opacity-100 hover:bg-rose-500/15 hover:text-rose-300"
                        title={`删除课程「${folder.name}」`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && treeNodes.length > 0 && (
                    <SubfolderTreeBranch
                      folderId={folder.id}
                      nodes={treeNodes}
                      activeFolderId={activeFolder?.id ?? ''}
                      currentSubPath={normalizeSubPath(currentSubPath)}
                      expandedKeys={expandedTreeKeys}
                      dragOverKey={dragOverKey}
                      onToggleExpand={(key) => {
                        setExpandedTreeKeys((prev) => {
                          const next = new Set(prev)
                          if (next.has(key)) next.delete(key)
                          else next.add(key)
                          return next
                        })
                      }}
                      onNavigate={(subPath) => navigateTo(folder.id, subPath)}
                      onDragOverKey={setDragOverKey}
                      onDropTarget={(targetSubPath, dt) =>
                        handleDropOnTarget(folder.id, targetSubPath, dt)
                      }
                    />
                  )}
                </div>
              )
            })
          )}
        </div>

        <div className="border-t border-zinc-800/80 px-3.5 py-2.5 text-[11px] text-zinc-500">
          {folders.length} 个课程，{documents.length} 个文件，{notes.length} 篇笔记
        </div>
      </aside>

      {/* Right Main Course Workspace */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setIsDragging(false)
          if (activeFolder && e.dataTransfer.files.length > 0) {
            onImportFiles(activeFolder.id, e.dataTransfer.files, {
              baseSubPath: currentSubPath,
              stripRootFolder: false,
            })
          }
        }}
        className={`flex min-w-0 flex-1 flex-col overflow-hidden transition ${
          isDragging ? 'bg-blue-500/5 ring-2 ring-inset ring-blue-500/40' : ''
        }`}
      >
        {activeFolder ? (
          <>
            {/* Course Folder Header */}
            <div className="border-b border-zinc-800/90 px-6 py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                {editingFolder ? (
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <input
                      autoFocus
                      value={folderNameDraft}
                      onChange={(e) => setFolderNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveEditFolder()
                        if (e.key === 'Escape') setEditingFolder(false)
                      }}
                      placeholder="课程名称"
                      className="rounded-lg border border-zinc-600 bg-zinc-950 px-2.5 py-1.5 text-sm font-semibold text-white outline-none"
                    />
                    <input
                      value={folderDescDraft}
                      onChange={(e) => setFolderDescDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveEditFolder()
                        if (e.key === 'Escape') setEditingFolder(false)
                      }}
                      placeholder="课程备注（可选）"
                      className="min-w-[200px] flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 outline-none focus:border-zinc-600"
                    />
                    <button
                      onClick={saveEditFolder}
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 hover:bg-white"
                    >
                      <Check className="h-3.5 w-3.5" />
                      保存
                    </button>
                    <button
                      onClick={() => setEditingFolder(false)}
                      className="rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <FolderOpen className="h-4 w-4 text-zinc-400" />
                      <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
                        {activeFolder.name}
                      </h1>
                      <button
                        onClick={startEditFolder}
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                      >
                        <Edit2 className="h-3 w-3" />
                        编辑
                      </button>
                      <select
                        value={activeFolder.discipline ?? 'general'}
                        onChange={(e) => {
                          const disc = e.target.value as CourseDiscipline
                          onUpdateFolder(activeFolder.id, { discipline: disc })
                          onNotify(
                            disc === 'general'
                              ? '本课已切回通用学科'
                              : `本课学科已设为「${getDisciplineMeta(disc).label}」，已启用对应术语翻译与学科参考文档`,
                            'success',
                          )
                        }}
                        className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-300 outline-none hover:border-zinc-700"
                        title="按课程独立设置翻译学科，不同课程互不干扰"
                      >
                        {COURSE_DISCIPLINES.map((d) => (
                          <option key={d.id} value={d.id}>
                            学科：{d.label}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => setGlossaryModalOpen(true)}
                        className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] text-sky-300 hover:bg-sky-500/20"
                        title="管理本课程专属翻译术语表（含学科内置词库与自定义术语）"
                      >
                        <Languages className="h-3 w-3" />
                        术语表 ({(activeFolder.glossary?.length ?? 0)})
                      </button>
                      <button
                        onClick={() => setPendingDelete({ kind: 'course', folder: activeFolder })}
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-400 hover:border-rose-500/40 hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                        删除课程
                      </button>
                    </div>
                    {activeFolder.description && (
                      <p className="mt-1 text-xs text-zinc-500">{activeFolder.description}</p>
                    )}
                  </div>
                )}

                {/* Windows 11 Explorer Style Single-Entry New / Import Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  {/* Single-Entry "新建" Dropdown */}
                  <div className="relative" data-explorer-menu>
                    <button
                      type="button"
                      onClick={() => {
                        setNewMenuOpen((v) => !v)
                        setImportMenuOpen(false)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      新建
                      <ChevronDown className="h-3 w-3 opacity-70" />
                    </button>

                    {newMenuOpen && (
                      <div className="absolute right-0 top-full z-30 mt-1.5 w-48 rounded-xl border border-zinc-800 bg-[#12151e] p-1 shadow-2xl">
                        <button
                          type="button"
                          onClick={startCreateSubfolder}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-zinc-800"
                        >
                          <span className="inline-flex items-center gap-2">
                            <FolderPlus className="h-3.5 w-3.5 text-amber-300" />
                            文件夹
                          </span>
                          <span className="font-mono text-[10px] text-zinc-500">Ctrl+Shift+N</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startCreateBlankDoc('markdown')}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-zinc-800"
                        >
                          <FileCode2 className="h-3.5 w-3.5 text-sky-400" />
                          Markdown 文档 (.md)
                        </button>
                        <button
                          type="button"
                          onClick={() => startCreateBlankDoc('text')}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-zinc-800"
                        >
                          <FileText className="h-3.5 w-3.5 text-zinc-400" />
                          文本文档 (.txt)
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Single-Entry "导入" Dropdown */}
                  <div className="relative" data-explorer-menu>
                    <button
                      type="button"
                      onClick={() => {
                        setImportMenuOpen((v) => !v)
                        setNewMenuOpen(false)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800"
                    >
                      <FolderUp className="h-3.5 w-3.5 text-zinc-400" />
                      导入
                      <ChevronDown className="h-3 w-3 opacity-70" />
                    </button>

                    {importMenuOpen && (
                      <div className="absolute right-0 top-full z-30 mt-1.5 w-40 rounded-xl border border-zinc-800 bg-[#12151e] p-1 shadow-2xl">
                        <button
                          type="button"
                          onClick={() => {
                            setImportMenuOpen(false)
                            fileInputRef.current?.click()
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-zinc-800"
                        >
                          <FilePlus2 className="h-3.5 w-3.5 text-zinc-400" />
                          导入本地文件
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setImportMenuOpen(false)
                            folderInputRef.current?.click()
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-zinc-800"
                        >
                          <FolderUp className="h-3.5 w-3.5 text-zinc-400" />
                          导入整个文件夹
                        </button>
                      </div>
                    )}
                  </div>

                  {clipboard && (
                    <button
                      type="button"
                      onClick={() => void handlePasteClipboard()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-500/10 px-2.5 py-1.5 text-xs font-medium text-blue-300 transition hover:bg-blue-500/20"
                      title="粘贴到当前目录 (Ctrl+V)"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      粘贴 ({clipboard.docIds.length + clipboard.subPaths.length})
                    </button>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_MIME_STRING}
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        onImportFiles(activeFolder.id, e.target.files, {
                          baseSubPath: currentSubPath,
                          stripRootFolder: false,
                        })
                        e.target.value = ''
                      }
                    }}
                  />
                  <input
                    ref={folderInputRef}
                    type="file"
                    multiple
                    webkitdirectory=""
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        onImportFiles(activeFolder.id, e.target.files, {
                          baseSubPath: currentSubPath,
                          stripRootFolder: false,
                        })
                        e.target.value = ''
                      }
                    }}
                  />
                </div>
              </div>

              {/* Sub-View Tabs */}
              <div className="mt-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setSubTab('files')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                      subTab === 'files'
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    文件资料 ({folderDocs.length})
                  </button>
                  <button
                    onClick={() => setSubTab('note')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                      subTab === 'note'
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                    }`}
                  >
                    <NotebookPen className="h-3.5 w-3.5" />
                    课程笔记 ({folderNotes.length})
                  </button>
                </div>

                {subTab === 'files' && (
                  <div className="flex rounded-md border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]">
                    <button
                      onClick={() => setViewMode('tree')}
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition ${
                        viewMode === 'tree' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                      title="按原文件夹层级浏览"
                    >
                      <FolderTree className="h-3 w-3" />
                      目录视图
                    </button>
                    <button
                      onClick={() => setViewMode('flat')}
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition ${
                        viewMode === 'flat' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                      title="平铺展开全部层级文件"
                    >
                      <List className="h-3 w-3" />
                      全部展开
                    </button>
                  </div>
                )}
              </div>
            </div>

            {subTab === 'files' ? (
              <>
                {/* Windows Explorer Address Bar (Back / Forward / Up + Droppable Breadcrumbs) */}
                {viewMode === 'tree' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/70 bg-[#101319] px-6 py-2 text-xs">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <div className="mr-1 flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          disabled={!canGoBack}
                          onClick={goBack}
                          className="rounded p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-25 disabled:hover:bg-transparent"
                          title="后退 (Alt+←)"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!canGoForward}
                          onClick={goForward}
                          className="rounded p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-25 disabled:hover:bg-transparent"
                          title="前进 (Alt+→)"
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!canGoUp}
                          onClick={goUp}
                          className="rounded p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-25 disabled:hover:bg-transparent"
                          title="返回上一级 (Backspace)"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1 rounded-lg border border-zinc-800/80 bg-zinc-950/70 px-2.5 py-1">
                        <button
                          type="button"
                          onClick={() => navigateTo(activeFolder.id, '')}
                          onDragOver={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            setDragOverKey('crumb:root')
                          }}
                          onDragLeave={() =>
                            setDragOverKey((k) => (k === 'crumb:root' ? null : k))
                          }
                          onDrop={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            handleDropOnTarget(activeFolder.id, '', e.dataTransfer)
                          }}
                          className={`rounded px-1.5 py-0.5 font-medium transition ${
                            dragOverKey === 'crumb:root'
                              ? 'bg-blue-500/20 text-blue-200 ring-1 ring-blue-500/50'
                              : !currentSubPath
                                ? 'text-zinc-100'
                                : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100'
                          }`}
                        >
                          {activeFolder.name}
                        </button>
                        {breadcrumbSegments.map((seg, i) => {
                          const crumbKey = `crumb:${seg.path}`
                          return (
                            <span key={seg.path} className="inline-flex items-center gap-1">
                              <ChevronRight className="h-3 w-3 text-zinc-600" />
                              <button
                                type="button"
                                onClick={() => navigateTo(activeFolder.id, seg.path)}
                                onDragOver={(e) => {
                                  e.preventDefault()
                                  e.stopPropagation()
                                  setDragOverKey(crumbKey)
                                }}
                                onDragLeave={() =>
                                  setDragOverKey((k) => (k === crumbKey ? null : k))
                                }
                                onDrop={(e) => {
                                  e.preventDefault()
                                  e.stopPropagation()
                                  handleDropOnTarget(activeFolder.id, seg.path, e.dataTransfer)
                                }}
                                className={`rounded px-1.5 py-0.5 font-medium transition ${
                                  dragOverKey === crumbKey
                                    ? 'bg-blue-500/20 text-blue-200 ring-1 ring-blue-500/50'
                                    : i === breadcrumbSegments.length - 1
                                      ? 'text-zinc-100'
                                      : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100'
                                }`}
                              >
                                {seg.name}
                              </button>
                            </span>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Search, Filter, Sort & Batch Actions Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/70 bg-[#0e1015] px-6 py-2.5">
                  {totalSelectedCount > 0 ? (
                    <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-zinc-200">
                        已选中 {totalSelectedCount} 项
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCutSelection()}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200 hover:border-zinc-700 hover:bg-zinc-800"
                          title="剪切 (Ctrl+X)"
                        >
                          <Scissors className="h-3.5 w-3.5" />
                          剪切
                        </button>
                        {selectedIds.size > 0 && selectedSubPaths.size === 0 && (
                          <button
                            type="button"
                            onClick={() => handleCopySelection()}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200 hover:border-zinc-700 hover:bg-zinc-800"
                            title="复制 (Ctrl+C)"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            复制
                          </button>
                        )}
                        {selectedIds.size > 0 && selectedSubPaths.size === 0 && (
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              if (!e.target.value) return
                              const [targetFolderId, targetSubPath] = e.target.value.split('::')
                              onMoveDocs(Array.from(selectedIds), targetFolderId, targetSubPath || '')
                              clearSelection()
                              e.target.value = ''
                            }}
                            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200 outline-none"
                          >
                            <option value="" disabled>
                              移动到...
                            </option>
                            <optgroup label={`当前课程 (${activeFolder.name})`}>
                              <option value={`${activeFolder.id}::`}>/ (根目录)</option>
                              {allSubfolderPaths.map((sp) => (
                                <option key={sp} value={`${activeFolder.id}::${sp}`}>
                                  / {sp}
                                </option>
                              ))}
                            </optgroup>
                            {folders.length > 1 && (
                              <optgroup label="其他课程">
                                {folders
                                  .filter((f) => f.id !== activeFolder.id)
                                  .map((f) => (
                                    <option key={f.id} value={`${f.id}::`}>
                                      → {f.name}
                                    </option>
                                  ))}
                              </optgroup>
                            )}
                          </select>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            const singleDocTitle =
                              selectedIds.size === 1 && selectedSubPaths.size === 0
                                ? filteredDocs.find((d) => d.id === Array.from(selectedIds)[0])
                                    ?.title
                                : undefined
                            requestDeleteItems(
                              activeFolder.id,
                              Array.from(selectedIds),
                              Array.from(selectedSubPaths),
                              singleDocTitle,
                            )
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          删除
                        </button>
                        <button
                          type="button"
                          onClick={clearSelection}
                          className="rounded-lg px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200"
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="relative max-w-xs flex-1">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                        <input
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder={`搜索 ${activeFolder.name}...`}
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-zinc-600"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex flex-wrap gap-1">
                          {kindOptions.map((k) => {
                            const label =
                              k === 'ALL'
                                ? `全部 (${folderDocs.length})`
                                : getDocumentKindMeta(k as DocumentKind).label
                            return (
                              <button
                                key={k}
                                onClick={() => setKindFilter(k)}
                                className={`rounded-md px-2 py-1 text-xs font-medium transition ${
                                  kindFilter === k
                                    ? 'bg-zinc-800 text-zinc-100'
                                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                                }`}
                              >
                                {label}
                              </button>
                            )
                          })}
                        </div>

                        <select
                          value={sortBy}
                          onChange={(e) =>
                            setSortBy(e.target.value as 'name' | 'annotations' | 'size')
                          }
                          className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-400 outline-none"
                        >
                          <option value="name">按名称</option>
                          <option value="annotations">按注释数</option>
                          <option value="size">按大小</option>
                        </select>
                      </div>
                    </>
                  )}
                </div>

                {/* Hierarchical Subfolders + Files Table (Windows Explorer Canvas) */}
                <div
                  className="flex-1 overflow-y-auto px-6 py-4"
                  onClick={() => clearSelection()}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    setCtxMenu({ x: e.clientX, y: e.clientY, target: { kind: 'blank' } })
                  }}
                >
                  {directChildFolders.length === 0 &&
                  filteredDocs.length === 0 &&
                  !creatingSubfolder &&
                  !creatingDocKind ? (
                    <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 p-8 text-center">
                      <FolderOpen className="h-7 w-7 text-zinc-600" />
                      <p className="text-xs text-zinc-400">
                        {query.trim() || kindFilter !== 'ALL'
                          ? '无匹配结果'
                          : '此文件夹为空，右键或点击「新建 / 导入」添加内容'}
                      </p>
                    </div>
                  ) : (
                    <div
                      className="overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-950/60"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="grid grid-cols-12 items-center border-b border-zinc-800/80 bg-zinc-900/50 px-4 py-2 text-[11px] font-medium text-zinc-500">
                        <div className="col-span-6 flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={
                              totalSelectedCount > 0 &&
                              allFilteredSelected &&
                              selectedSubPaths.size === directChildFolders.length
                            }
                            onChange={toggleSelectAll}
                            className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-950"
                            title="全选当前目录"
                          />
                          <span>名称</span>
                        </div>
                        <div className="col-span-1">类型</div>
                        <div className="col-span-2">状态 / 数量</div>
                        <div className="col-span-3 text-right">大小 / 操作</div>
                      </div>

                      <div className="divide-y divide-zinc-800/60">
                        {/* Inline New Folder Row */}
                        {creatingSubfolder && (
                          <div className="grid grid-cols-12 items-center bg-blue-500/10 px-4 py-2 text-xs">
                            <div className="col-span-9 flex items-center gap-3 pr-3">
                              <span className="h-3.5 w-3.5 shrink-0" />
                              <FolderPlus className="h-4 w-4 shrink-0 text-amber-300" />
                              <input
                                autoFocus
                                onFocus={(e) => e.currentTarget.select()}
                                value={newSubfolderName}
                                onChange={(e) => setNewSubfolderName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitCreateSubfolder()
                                  if (e.key === 'Escape') setCreatingSubfolder(false)
                                }}
                                placeholder="输入文件夹名称..."
                                className="min-w-0 flex-1 rounded border border-zinc-600 bg-zinc-950 px-2 py-1 text-xs text-white outline-none"
                              />
                            </div>
                            <div className="col-span-3 flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={commitCreateSubfolder}
                                className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-950 hover:bg-white"
                              >
                                确定
                              </button>
                              <button
                                type="button"
                                onClick={() => setCreatingSubfolder(false)}
                                className="rounded px-2 py-0.5 text-[11px] text-zinc-400 hover:text-zinc-200"
                              >
                                取消
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Inline New Blank Document Row */}
                        {creatingDocKind && (
                          <div className="grid grid-cols-12 items-center bg-blue-500/10 px-4 py-2 text-xs">
                            <div className="col-span-9 flex items-center gap-3 pr-3">
                              <span className="h-3.5 w-3.5 shrink-0" />
                              {creatingDocKind === 'markdown' ? (
                                <FileCode2 className="h-4 w-4 shrink-0 text-sky-400" />
                              ) : (
                                <FileText className="h-4 w-4 shrink-0 text-zinc-400" />
                              )}
                              <input
                                autoFocus
                                onFocus={(e) => e.currentTarget.select()}
                                value={newDocName}
                                onChange={(e) => setNewDocName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void commitCreateBlankDoc()
                                  if (e.key === 'Escape') setCreatingDocKind(null)
                                }}
                                placeholder={
                                  creatingDocKind === 'markdown'
                                    ? '输入 Markdown 文档名称...'
                                    : '输入文本文档名称...'
                                }
                                className="min-w-0 flex-1 rounded border border-zinc-600 bg-zinc-950 px-2 py-1 text-xs text-white outline-none"
                              />
                              <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                                {creatingDocKind === 'markdown' ? '.md' : '.txt'}
                              </span>
                            </div>
                            <div className="col-span-3 flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => void commitCreateBlankDoc()}
                                className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-950 hover:bg-white"
                              >
                                创建
                              </button>
                              <button
                                type="button"
                                onClick={() => setCreatingDocKind(null)}
                                className="rounded px-2 py-0.5 text-[11px] text-zinc-400 hover:text-zinc-200"
                              >
                                取消
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Subfolder Rows (Draggable, Droppable, Selectable, Double-Click to Open) */}
                        {directChildFolders.map((sub) => {
                          const isRenamingSub = editingSubfolderPath === sub.fullPath
                          const isSelectedSub = selectedSubPaths.has(sub.fullPath)
                          const isCutSub =
                            clipboard?.mode === 'cut' &&
                            clipboard.folderId === activeFolder.id &&
                            clipboard.subPaths.includes(sub.fullPath)
                          const rowDropKey = `row:${sub.fullPath}`
                          const isDropTarget = dragOverKey === rowDropKey

                          return (
                            <div
                              key={`sub-${sub.fullPath}`}
                              draggable={!isRenamingSub}
                              onDragStart={(e) => {
                                e.stopPropagation()
                                e.dataTransfer.setData(
                                  EXPLORER_DRAG_MIME,
                                  JSON.stringify({
                                    kind: 'subfolder',
                                    sourceFolderId: activeFolder.id,
                                    sourceSubPath: sub.fullPath,
                                  }),
                                )
                                e.dataTransfer.effectAllowed = 'move'
                              }}
                              onDragOver={(e) => {
                                e.preventDefault()
                                e.stopPropagation()
                                setDragOverKey(rowDropKey)
                              }}
                              onDragLeave={() =>
                                setDragOverKey((k) => (k === rowDropKey ? null : k))
                              }
                              onDrop={(e) => {
                                e.preventDefault()
                                e.stopPropagation()
                                handleDropOnTarget(activeFolder.id, sub.fullPath, e.dataTransfer)
                              }}
                              onClick={(e) => {
                                if (isRenamingSub) return
                                if (e.ctrlKey || e.metaKey) {
                                  toggleSelectSubfolder(sub.fullPath)
                                } else {
                                  setSelectedIds(new Set())
                                  setSelectedSubPaths(new Set([sub.fullPath]))
                                }
                              }}
                              onDoubleClick={() => {
                                if (!isRenamingSub) navigateTo(activeFolder.id, sub.fullPath)
                              }}
                              onContextMenu={(e) => {
                                e.preventDefault()
                                e.stopPropagation()
                                if (!selectedSubPaths.has(sub.fullPath)) {
                                  setSelectedIds(new Set())
                                  setSelectedSubPaths(new Set([sub.fullPath]))
                                }
                                setCtxMenu({
                                  x: e.clientX,
                                  y: e.clientY,
                                  target: {
                                    kind: 'subfolder',
                                    fullPath: sub.fullPath,
                                    name: sub.name,
                                    fileCount: sub.fileCount,
                                  },
                                })
                              }}
                              className={`grid cursor-pointer select-none grid-cols-12 items-center px-4 py-2.5 text-xs transition ${
                                isDropTarget
                                  ? 'bg-blue-500/15 ring-1 ring-inset ring-blue-500/60'
                                  : isSelectedSub
                                    ? 'bg-zinc-800/85'
                                    : 'bg-zinc-900/20 hover:bg-zinc-900/75'
                              } ${isCutSub ? 'opacity-50' : ''}`}
                            >
                              <div className="col-span-6 flex min-w-0 items-center gap-3 pr-3">
                                <input
                                  type="checkbox"
                                  checked={isSelectedSub}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={() => toggleSelectSubfolder(sub.fullPath)}
                                  className="h-3.5 w-3.5 shrink-0 rounded border-zinc-700 bg-zinc-950"
                                />
                                <Folder className="h-4 w-4 shrink-0 text-amber-300/85" />
                                {isRenamingSub ? (
                                  <div
                                    className="flex min-w-0 flex-1 items-center gap-1"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <input
                                      autoFocus
                                      onFocus={(e) => e.currentTarget.select()}
                                      value={editingSubfolderName}
                                      onChange={(e) => setEditingSubfolderName(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') commitRenameSubfolder(sub.fullPath)
                                        if (e.key === 'Escape') setEditingSubfolderPath(null)
                                      }}
                                      className="min-w-0 flex-1 rounded border border-zinc-600 bg-zinc-950 px-2 py-0.5 text-xs text-white outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => commitRenameSubfolder(sub.fullPath)}
                                      className="rounded p-1 text-emerald-400 hover:bg-zinc-800"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingSubfolderPath(null)}
                                      className="rounded p-1 text-zinc-400 hover:bg-zinc-800"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <span className="truncate font-medium text-zinc-100">
                                    {sub.name}
                                  </span>
                                )}
                              </div>

                              <div className="col-span-1">
                                <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
                                  文件夹
                                </span>
                              </div>

                              <div className="col-span-2 text-[11px] text-zinc-400">
                                {sub.subCount > 0
                                  ? `${sub.subCount} 个目录，${sub.fileCount} 个文件`
                                  : `${sub.fileCount} 个文件`}
                              </div>

                              <div
                                className="col-span-3 flex items-center justify-end gap-1"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => navigateTo(activeFolder.id, sub.fullPath)}
                                  className="rounded px-1.5 py-0.5 text-[11px] text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                                  title="打开文件夹（也可双击）"
                                >
                                  打开
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingSubfolderPath(sub.fullPath)
                                    setEditingSubfolderName(sub.name)
                                  }}
                                  className="rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-100"
                                  title="重命名 (F2)"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    requestDeleteSubfolder(
                                      activeFolder.id,
                                      sub.fullPath,
                                      sub.name,
                                      sub.fileCount,
                                      sub.subCount,
                                    )
                                  }
                                  className="rounded p-1 text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                                  title="删除 (Delete)"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          )
                        })}

                        {/* File Rows (Draggable, Selectable, Double-Click to Open, Right-Click Menu) */}
                        {filteredDocs.map((doc) => {
                          const meta = getDocumentKindMeta(doc.kind)
                          const annCount = annotationsMap[doc.id]?.length ?? 0
                          const isOpen = openTabIds.has(doc.id)
                          const isChecked = selectedIds.has(doc.id)
                          const isRenaming = editingDocId === doc.id
                          const isMoving = movingDocId === doc.id
                          const docSub = normalizeSubPath(doc.subPath)
                          const isCutDoc =
                            clipboard?.mode === 'cut' && clipboard.docIds.includes(doc.id)

                          return (
                            <div
                              key={doc.id}
                              draggable={!isRenaming && !isMoving}
                              onDragStart={(e) => {
                                e.stopPropagation()
                                const dragIds =
                                  selectedIds.has(doc.id) && selectedIds.size > 1
                                    ? Array.from(selectedIds)
                                    : [doc.id]
                                e.dataTransfer.setData(
                                  EXPLORER_DRAG_MIME,
                                  JSON.stringify({ kind: 'docs', docIds: dragIds }),
                                )
                                e.dataTransfer.effectAllowed = 'move'
                              }}
                              onClick={(e) => {
                                if (isRenaming || isMoving) return
                                if (e.ctrlKey || e.metaKey) {
                                  toggleSelectOne(doc.id)
                                } else {
                                  setSelectedSubPaths(new Set())
                                  setSelectedIds(new Set([doc.id]))
                                }
                              }}
                              onDoubleClick={() => {
                                if (!isRenaming && !isMoving) onOpenDoc(doc)
                              }}
                              onContextMenu={(e) => {
                                e.preventDefault()
                                e.stopPropagation()
                                if (!selectedIds.has(doc.id)) {
                                  setSelectedSubPaths(new Set())
                                  setSelectedIds(new Set([doc.id]))
                                }
                                setCtxMenu({
                                  x: e.clientX,
                                  y: e.clientY,
                                  target: { kind: 'doc', doc },
                                })
                              }}
                              className={`grid cursor-pointer select-none grid-cols-12 items-center px-4 py-2.5 text-xs transition ${
                                isChecked ? 'bg-zinc-800/85' : 'hover:bg-zinc-900/65'
                              } ${isCutDoc ? 'opacity-50' : ''}`}
                            >
                              <div className="col-span-6 flex min-w-0 items-center gap-3 pr-3">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={() => toggleSelectOne(doc.id)}
                                  className="h-3.5 w-3.5 shrink-0 rounded border-zinc-700 bg-zinc-950"
                                />
                                <FormatIcon
                                  kind={doc.kind}
                                  className="h-4 w-4 shrink-0 text-zinc-400"
                                />
                                {isRenaming ? (
                                  <div
                                    className="flex min-w-0 flex-1 items-center gap-1"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <input
                                      autoFocus
                                      onFocus={(e) => e.currentTarget.select()}
                                      value={editingDocTitle}
                                      onChange={(e) => setEditingDocTitle(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') commitDocRename(doc.id)
                                        if (e.key === 'Escape') setEditingDocId(null)
                                      }}
                                      className="min-w-0 flex-1 rounded border border-zinc-600 bg-zinc-950 px-2 py-0.5 text-xs text-white outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => commitDocRename(doc.id)}
                                      className="rounded p-1 text-emerald-400 hover:bg-zinc-800"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingDocId(null)}
                                      className="rounded p-1 text-zinc-400 hover:bg-zinc-800"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="truncate font-medium text-zinc-100">
                                        {doc.title}
                                      </span>
                                      {isOpen && (
                                        <span className="shrink-0 rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] text-blue-300">
                                          已打开
                                        </span>
                                      )}
                                    </div>
                                    {docSub &&
                                      (viewMode === 'flat' ||
                                        query.trim() ||
                                        kindFilter !== 'ALL') && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            setQuery('')
                                            setKindFilter('ALL')
                                            navigateTo(activeFolder.id, docSub)
                                          }}
                                          className="mt-0.5 inline-flex items-center gap-1 truncate text-[10px] text-zinc-500 hover:text-zinc-300"
                                        >
                                          <Folder className="h-2.5 w-2.5" />
                                          {docSub}
                                        </button>
                                      )}
                                  </div>
                                )}
                              </div>

                              <div className="col-span-1">
                                <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300">
                                  {meta.label}
                                </span>
                              </div>

                              <div className="col-span-2 flex items-center gap-2.5 text-[11px]">
                                {doc.ingestStatus === 'processing' ? (
                                  <span className="inline-flex items-center gap-1 text-blue-400">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    识别中
                                  </span>
                                ) : doc.ingestStatus === 'needs-backend' ? (
                                  <span className="text-amber-400">待连后端</span>
                                ) : (
                                  <span className="text-emerald-400/90">就绪</span>
                                )}
                                {annCount > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-amber-300">
                                    <Highlighter className="h-3 w-3" />
                                    {annCount}
                                  </span>
                                )}
                              </div>

                              <div
                                className="col-span-3 flex items-center justify-end gap-1 text-[11px]"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span className="mr-1.5 hidden whitespace-nowrap font-mono text-zinc-500 sm:inline">
                                  {formatFileSize(doc.sizeBytes)}
                                </span>

                                {isMoving ? (
                                  <select
                                    autoFocus
                                    defaultValue=""
                                    onBlur={() => setMovingDocId(null)}
                                    onChange={(e) => {
                                      if (e.target.value) {
                                        const [targetFolderId, targetSubPath] =
                                          e.target.value.split('::')
                                        onMoveDocs([doc.id], targetFolderId, targetSubPath || '')
                                      }
                                      setMovingDocId(null)
                                    }}
                                    className="rounded border border-zinc-600 bg-zinc-950 px-1.5 py-0.5 text-[11px] text-zinc-100 outline-none"
                                  >
                                    <option value="" disabled>
                                      移至目录...
                                    </option>
                                    <optgroup label={`当前课程 (${activeFolder.name})`}>
                                      <option value={`${activeFolder.id}::`}>/ (根目录)</option>
                                      {allSubfolderPaths.map((sp) => (
                                        <option key={sp} value={`${activeFolder.id}::${sp}`}>
                                          / {sp}
                                        </option>
                                      ))}
                                    </optgroup>
                                    {folders.length > 1 && (
                                      <optgroup label="其他课程">
                                        {folders
                                          .filter((f) => f.id !== activeFolder.id)
                                          .map((f) => (
                                            <option key={f.id} value={`${f.id}::`}>
                                              → {f.name}
                                            </option>
                                          ))}
                                      </optgroup>
                                    )}
                                  </select>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => onOpenDoc(doc)}
                                      className="shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                                      title="打开文档（也可双击）"
                                    >
                                      打开
                                    </button>
                                    {doc.kind !== 'pdf' && doc.isLocalUpload && (
                                      <button
                                        type="button"
                                        onClick={() => onConvertDocToPdf(doc)}
                                        className="rounded p-1 text-sky-400/85 transition hover:bg-sky-500/15 hover:text-sky-200"
                                        title="转为 PDF 副本"
                                      >
                                        <FileOutput className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingDocId(doc.id)
                                        setEditingDocTitle(doc.title)
                                      }}
                                      className="rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-100"
                                      title="重命名 (F2)"
                                    >
                                      <Edit2 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setMovingDocId(doc.id)}
                                      className="rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-100"
                                      title="移动"
                                    >
                                      <FolderInput className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        requestDeleteItems(activeFolder.id, [doc.id], [], doc.title)
                                      }
                                      className="rounded p-1 text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                                      title="删除 (Delete)"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Windows Explorer Bottom Status Bar */}
                <div className="flex items-center justify-between border-t border-zinc-800/80 bg-[#0e1015] px-6 py-1.5 text-[11px] text-zinc-500">
                  <span>
                    {directChildFolders.length} 个文件夹，{filteredDocs.length} 个文件
                    {totalSelectedCount > 0 ? `（已选 ${totalSelectedCount} 项）` : ''}
                  </span>
                  <span className="hidden sm:inline">
                    {clipboard
                      ? `${clipboard.mode === 'cut' ? '已剪切' : '已复制'} ${clipboard.docIds.length + clipboard.subPaths.length} 项，Ctrl+V 粘贴，Esc 取消`
                      : '双击打开，拖拽移动，右键更多操作，F2 重命名'}
                  </span>
                </div>
              </>
            ) : activeNote ? (
              /* Full-Page Editor for Selected Course Note */
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-[#0e1015] px-6 py-2.5 text-xs">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveNoteId(null)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-300 hover:border-zinc-700 hover:text-white"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      笔记列表
                    </button>
                    <input
                      value={activeNote.title}
                      onChange={(e) => onUpdateNote(activeNote.id, { title: e.target.value })}
                      placeholder="输入笔记标题..."
                      className="min-w-[160px] flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-zinc-100 outline-none focus:border-zinc-700 focus:bg-zinc-950"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenNoteInFloatingPad(activeNote.id, 'text')}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-400/10 px-2.5 py-1 text-xs font-medium text-amber-200 hover:bg-amber-400/20"
                      title="在随手记浮窗中打开这篇笔记，边看文档边继续写或画"
                    >
                      <StickyNote className="h-3.5 w-3.5" />
                      浮窗继续
                    </button>
                    <button
                      type="button"
                      disabled={courseTotalAnnotations === 0}
                      onClick={appendAnnotationsToActiveNote}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
                    >
                      <Highlighter className="h-3.5 w-3.5 text-zinc-400" />
                      追加本课注释 ({courseTotalAnnotations})
                    </button>
                    <button
                      type="button"
                      onClick={() => exportSingleNote(activeNote)}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 hover:text-white"
                    >
                      <Download className="h-3.5 w-3.5" />
                      导出 .md
                    </button>
                    <button
                      type="button"
                      disabled={exportingNotePdf}
                      onClick={() => handleExportSingleNotePdf(activeNote)}
                      className="inline-flex items-center gap-1 rounded-md border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-300 hover:bg-sky-500/20 disabled:opacity-40"
                      title="内置渲染含 LaTeX 公式的规整 PDF 并导出"
                    >
                      <FileOutput className="h-3.5 w-3.5" />
                      {exportingNotePdf ? '生成中...' : '导出 PDF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => requestDeleteNotes([activeNote.id], activeNote.title)}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-400 hover:border-rose-500/40 hover:text-rose-300"
                      title="删除此笔记"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Markdown & LaTeX Formatting Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/60 bg-[#11141b] px-6 py-1.5">
                  <div className="flex flex-wrap items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => insertNoteFormat('## ', '', '标题')}
                      className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                      title="标题"
                    >
                      <Heading2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertNoteFormat('**', '**', '加粗')}
                      className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                      title="加粗"
                    >
                      <Bold className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertNoteFormat('*', '*', '斜体')}
                      className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                      title="斜体"
                    >
                      <Italic className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertNoteFormat('- ', '', '要点')}
                      className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                      title="无序列表"
                    >
                      <List className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertNoteFormat('- [ ] ', '', '待办事项')}
                      className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                      title="待办复选框"
                    >
                      <CheckSquare className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertNoteFormat('> ', '', '引用')}
                      className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                      title="引用"
                    >
                      <Quote className="h-3.5 w-3.5" />
                    </button>

                    <span className="mx-1 h-4 w-px bg-zinc-800" />

                    <button
                      type="button"
                      onClick={() => {
                        if (noteViewMode === 'source') setNoteViewMode('rich')
                        setTimeout(() => noteEditorRef.current?.openFormulaModal(), 0)
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/20"
                      title="打开可视化 LaTeX 公式编辑器 (Ctrl+M)"
                    >
                      <Sigma className="h-3 w-3" />
                      公式盒
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (noteViewMode === 'source') setNoteViewMode('rich')
                        setTimeout(() => noteEditorRef.current?.openSymbolPicker(), 0)
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
                      title="中文/英文搜索 LaTeX 符号（也可直接在正文中输入 /）"
                    >
                      / 符号
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                    <div className="flex rounded-md border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setNoteViewMode('rich')}
                        className={`rounded px-2 py-0.5 font-medium transition ${
                          noteViewMode === 'rich'
                            ? 'bg-zinc-800 text-zinc-100'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                        title="所见即所得，插入公式直接原位渲染"
                      >
                        文档
                      </button>
                      <button
                        type="button"
                        onClick={() => setNoteViewMode('source')}
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition ${
                          noteViewMode === 'source'
                            ? 'bg-zinc-800 text-zinc-100'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                        title="查看或直接编辑 Markdown / LaTeX 源码"
                      >
                        <FileCode2 className="h-3 w-3" />
                        源码
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenNoteInFloatingPad(activeNote.id, 'draw')}
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                    >
                      <Pen className="h-3 w-3" />
                      {activeNote.sketchDataUrl ? '编辑画板' : '画板'}
                    </button>
                    <span className="hidden lg:inline">
                      {activeNote.content.trim().length} 字，更新于 {formatShortTime(activeNote.updatedAt)}
                    </span>
                  </div>
                </div>

                {/* WYSIWYG Rich Document Editor (with optional raw Markdown source view) + Optional Sketch */}
                <div className="flex min-h-0 flex-1 overflow-hidden">
                  {noteViewMode === 'rich' ? (
                    <MathEnhancedTextarea
                      ref={noteEditorRef}
                      value={activeNote.content}
                      onChange={(next) => onUpdateNote(activeNote.id, { content: next })}
                      pickerPlacement="inset-top"
                      placeholder="开始写笔记（输 / 搜符号，Ctrl+M 插公式，点击公式可直接修改）"
                      containerClassName="min-h-0 flex-1"
                      className="h-full flex-1 bg-[#0c0e12] px-8 py-6 font-sans text-sm text-zinc-200"
                    />
                  ) : (
                    <textarea
                      value={activeNote.content}
                      onChange={(e) => onUpdateNote(activeNote.id, { content: e.target.value })}
                      placeholder="Markdown / LaTeX 源码"
                      className="h-full flex-1 resize-none bg-[#0b0d12] px-8 py-6 font-mono text-xs leading-7 text-zinc-300 placeholder-zinc-600 outline-none"
                    />
                  )}
                  {activeNote.sketchDataUrl && (
                    <aside className="flex w-64 shrink-0 flex-col border-l border-zinc-800/80 bg-[#0f1218] p-4">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-medium text-zinc-300">关联手写画板</span>
                        <button
                          type="button"
                          onClick={() => onOpenNoteInFloatingPad(activeNote.id, 'draw')}
                          className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-200 hover:bg-zinc-800"
                        >
                          浮窗绘制
                        </button>
                      </div>
                      <div
                        onClick={() => onOpenNoteInFloatingPad(activeNote.id, 'draw')}
                        className="cursor-pointer overflow-hidden rounded-lg border border-zinc-800 bg-[#0c0e12] p-2 transition hover:border-zinc-600"
                        title="点击在浮窗画板中继续绘制"
                      >
                        <img
                          src={activeNote.sketchDataUrl}
                          alt="关联画板"
                          className="w-full rounded object-contain"
                        />
                      </div>
                    </aside>
                  )}
                </div>
              </div>
            ) : (
              /* Multi-Note Management View (mirrors Course Documents Management) */
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/70 bg-[#0e1015] px-6 py-2.5">
                  {selectedNoteIds.size > 0 ? (
                    <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-zinc-200">
                        已选中 {selectedNoteIds.size} 篇笔记
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {folders.length > 1 && (
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              if (!e.target.value) return
                              onMoveNotes(Array.from(selectedNoteIds), e.target.value)
                              setSelectedNoteIds(new Set())
                              e.target.value = ''
                            }}
                            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200 outline-none"
                          >
                            <option value="" disabled>
                              移动到其他课程...
                            </option>
                            {folders
                              .filter((f) => f.id !== activeFolder.id)
                              .map((f) => (
                                <option key={f.id} value={f.id}>
                                  → {f.name}
                                </option>
                              ))}
                          </select>
                        )}
                        <button
                          onClick={() => requestDeleteNotes(Array.from(selectedNoteIds))}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          批量删除
                        </button>
                        <button
                          onClick={() => setSelectedNoteIds(new Set())}
                          className="rounded-lg px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200"
                        >
                          取消选择
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="relative max-w-xs flex-1">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                        <input
                          value={noteQuery}
                          onChange={(e) => setNoteQuery(e.target.value)}
                          placeholder={`搜索 ${activeFolder.name} 的笔记...`}
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-zinc-600"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={noteSortBy}
                          onChange={(e) =>
                            setNoteSortBy(e.target.value as 'updated' | 'title' | 'created')
                          }
                          className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-400 outline-none"
                        >
                          <option value="updated">按最近更新</option>
                          <option value="title">按标题</option>
                          <option value="created">按创建时间</option>
                        </select>

                        <button
                          type="button"
                          disabled={courseTotalAnnotations === 0}
                          onClick={compileAnnotationsAsNewNote}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-40"
                        >
                          <Highlighter className="h-3.5 w-3.5 text-zinc-400" />
                          汇总注释 ({courseTotalAnnotations})
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const created = onCreateNote(activeFolder.id)
                            setActiveNoteId(created.id)
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          新建笔记
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {/* Notes Table */}
                <div className="flex-1 overflow-y-auto px-6 py-4">
                  {filteredNotes.length === 0 ? (
                    <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 p-8 text-center">
                      <NotebookPen className="h-7 w-7 text-zinc-600" />
                      <p className="text-xs text-zinc-400">
                        {folderNotes.length === 0
                          ? `「${activeFolder.name}」还没有课程笔记`
                          : '无匹配笔记'}
                      </p>
                      {folderNotes.length === 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const created = onCreateNote(activeFolder.id)
                            setActiveNoteId(created.id)
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-medium text-zinc-950 hover:bg-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          新建第一篇笔记
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-950/60">
                      <div className="grid grid-cols-12 items-center border-b border-zinc-800/80 bg-zinc-900/50 px-4 py-2 text-[11px] font-medium text-zinc-500">
                        <div className="col-span-6 flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={allFilteredNotesSelected}
                            onChange={toggleSelectAllNotes}
                            className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-950"
                            title="全选当前笔记"
                          />
                          <span>笔记标题</span>
                        </div>
                        <div className="col-span-2">内容</div>
                        <div className="col-span-2">更新时间</div>
                        <div className="col-span-2 text-right">操作</div>
                      </div>

                      <div className="divide-y divide-zinc-800/60">
                        {filteredNotes.map((note) => {
                          const isChecked = selectedNoteIds.has(note.id)
                          const isRenaming = renamingNoteId === note.id
                          const isMoving = movingNoteId === note.id
                          const preview = note.content.replace(/[#>*`\-\s]+/g, ' ').trim()

                          return (
                            <div
                              key={note.id}
                              onClick={() => {
                                if (!isRenaming && !isMoving) setActiveNoteId(note.id)
                              }}
                              className={`grid cursor-pointer grid-cols-12 items-center px-4 py-2.5 text-xs transition ${
                                isChecked ? 'bg-zinc-900/90' : 'hover:bg-zinc-900/65'
                              }`}
                            >
                              <div className="col-span-6 flex min-w-0 items-center gap-3 pr-3">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={() => toggleSelectOneNote(note.id)}
                                  className="h-3.5 w-3.5 shrink-0 rounded border-zinc-700 bg-zinc-950"
                                />
                                <NotebookPen className="h-4 w-4 shrink-0 text-amber-300/85" />
                                {isRenaming ? (
                                  <div
                                    className="flex min-w-0 flex-1 items-center gap-1"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <input
                                      autoFocus
                                      value={renamingNoteTitle}
                                      onChange={(e) => setRenamingNoteTitle(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') commitNoteRename(note.id)
                                        if (e.key === 'Escape') setRenamingNoteId(null)
                                      }}
                                      className="min-w-0 flex-1 rounded border border-zinc-600 bg-zinc-950 px-2 py-0.5 text-xs text-white outline-none"
                                    />
                                    <button
                                      onClick={() => commitNoteRename(note.id)}
                                      className="rounded p-1 text-emerald-400 hover:bg-zinc-800"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      onClick={() => setRenamingNoteId(null)}
                                      className="rounded p-1 text-zinc-400 hover:bg-zinc-800"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="truncate font-medium text-zinc-100">
                                        {note.title}
                                      </span>
                                      {note.sketchDataUrl && (
                                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                                          <Pen className="h-2.5 w-2.5" />
                                          画板
                                        </span>
                                      )}
                                    </div>
                                    {preview && (
                                      <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                                        {preview}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>

                              <div className="col-span-2 text-[11px] text-zinc-400">
                                {note.content.trim().length > 0
                                  ? `${note.content.trim().length} 字`
                                  : note.sketchDataUrl
                                    ? '手写草图'
                                    : '空白笔记'}
                              </div>

                              <div className="col-span-2 font-mono text-[11px] text-zinc-500">
                                {formatShortTime(note.updatedAt)}
                              </div>

                              <div
                                className="col-span-2 flex items-center justify-end gap-1"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {isMoving ? (
                                  <select
                                    autoFocus
                                    defaultValue=""
                                    onBlur={() => setMovingNoteId(null)}
                                    onChange={(e) => {
                                      if (e.target.value) {
                                        onMoveNotes([note.id], e.target.value)
                                      }
                                      setMovingNoteId(null)
                                    }}
                                    className="rounded border border-zinc-600 bg-zinc-950 px-1.5 py-0.5 text-[11px] text-zinc-100 outline-none"
                                  >
                                    <option value="" disabled>
                                      移至课程...
                                    </option>
                                    {folders
                                      .filter((f) => f.id !== activeFolder.id)
                                      .map((f) => (
                                        <option key={f.id} value={f.id}>
                                          → {f.name}
                                        </option>
                                      ))}
                                  </select>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => onOpenNoteInFloatingPad(note.id, 'text')}
                                      className="rounded p-1 text-amber-300/80 transition hover:bg-amber-400/15 hover:text-amber-200"
                                      title="在随手记浮窗中继续编辑"
                                    >
                                      <StickyNote className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRenamingNoteId(note.id)
                                        setRenamingNoteTitle(note.title)
                                      }}
                                      className="rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-100"
                                      title="重命名"
                                    >
                                      <Edit2 className="h-3.5 w-3.5" />
                                    </button>
                                    {folders.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => setMovingNoteId(note.id)}
                                        className="rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-100"
                                        title="移动到其他课程"
                                      >
                                        <FolderInput className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => exportSingleNote(note)}
                                      className="rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-100"
                                      title="导出 .md"
                                    >
                                      <Download className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => requestDeleteNotes([note.id], note.title)}
                                      className="rounded p-1 text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                                      title="删除"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        ) : (
          <div className="m-auto max-w-sm space-y-3 text-center">
            <FolderPlus className="mx-auto h-9 w-9 text-zinc-600" />
            <p className="text-sm font-medium text-zinc-300">暂无课程文件夹</p>
            <button
              onClick={onOpenCreateCourseModal}
              className="rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
            >
              新建课程
            </button>
          </div>
        )}
      </div>

      {/* Course-Scoped Discipline & Custom Glossary Modal */}
      {glossaryModalOpen && activeFolder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setGlossaryModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#12151c] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Languages className="h-4 w-4 text-sky-400" />
                <h3 className="text-sm font-semibold text-zinc-100">
                  {activeFolder.name} 翻译术语表
                </h3>
              </div>
              <button
                onClick={() => setGlossaryModalOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-3.5 py-2.5">
                <span className="text-zinc-400">当前课程学科（仅作用于本课程，不影响其他学科）：</span>
                <select
                  value={activeFolder.discipline ?? 'general'}
                  onChange={(e) =>
                    onUpdateFolder(activeFolder.id, {
                      discipline: e.target.value as CourseDiscipline,
                    })
                  }
                  className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-100 outline-none"
                >
                  {COURSE_DISCIPLINES.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Add Custom Term */}
              <div className="space-y-2">
                <p className="font-medium text-zinc-300">添加本课自定义术语</p>
                <div className="flex items-center gap-2">
                  <input
                    value={newGlossaryTerm}
                    onChange={(e) => setNewGlossaryTerm(e.target.value)}
                    placeholder="原文术语（如 compact）"
                    className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-600 outline-none focus:border-zinc-600"
                  />
                  <span className="text-zinc-500">→</span>
                  <input
                    value={newGlossaryTrans}
                    onChange={(e) => setNewGlossaryTrans(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddCourseGlossaryEntry()
                    }}
                    placeholder="标准译名（如 紧致）"
                    className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-600 outline-none focus:border-zinc-600"
                  />
                  <button
                    type="button"
                    onClick={handleAddCourseGlossaryEntry}
                    className="shrink-0 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 hover:bg-white"
                  >
                    添加
                  </button>
                </div>
              </div>

              {/* Custom Terms List */}
              <div className="space-y-1.5">
                <p className="font-medium text-zinc-300">
                  已添加自定义术语 ({activeFolder.glossary?.length ?? 0})
                </p>
                {(activeFolder.glossary?.length ?? 0) === 0 ? (
                  <p className="rounded-lg border border-dashed border-zinc-800 px-3 py-3 text-center text-[11px] text-zinc-500">
                    暂无自定义术语，划词翻译时也可在译文浮窗里一键收录
                  </p>
                ) : (
                  <div className="max-h-40 divide-y divide-zinc-800/70 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950/60">
                    {(activeFolder.glossary ?? []).map((g) => (
                      <div
                        key={g.id}
                        className="flex items-center justify-between gap-2 px-3 py-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-zinc-200">{g.term}</span>
                          <span className="text-zinc-600">→</span>
                          <span className="font-medium text-sky-300">{g.translation}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveCourseGlossaryEntry(g.id)}
                          className="rounded p-1 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                          title="删除"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Built-in Discipline Glossary Preview */}
              {(BUILTIN_DISCIPLINE_GLOSSARY[activeFolder.discipline ?? 'general']?.length ?? 0) >
                0 && (
                <div className="space-y-1.5">
                  <p className="font-medium text-zinc-400">
                    「{getDisciplineMeta(activeFolder.discipline).label}」内置学科词库（
                    {BUILTIN_DISCIPLINE_GLOSSARY[activeFolder.discipline ?? 'general'].length} 词自动生效）
                  </p>
                  <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-zinc-800/70 bg-zinc-950/40 p-2.5">
                    {BUILTIN_DISCIPLINE_GLOSSARY[activeFolder.discipline ?? 'general']
                      .slice(0, 36)
                      .map(([term, trans]) => (
                        <span
                          key={term}
                          className="rounded border border-zinc-800 bg-zinc-900/90 px-2 py-0.5 text-[10px] text-zinc-300"
                        >
                          {term} → <span className="text-sky-300">{trans}</span>
                        </span>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Windows Explorer Right-Click Context Menu */}
      {ctxMenu && activeFolder && (
        <div
          data-explorer-menu
          style={{
            left: Math.min(ctxMenu.x, window.innerWidth - 200),
            top: Math.min(ctxMenu.y, window.innerHeight - 260),
          }}
          className="fixed z-50 w-48 rounded-xl border border-zinc-800 bg-[#12151e] p-1 text-xs shadow-2xl"
        >
          {ctxMenu.target.kind === 'blank' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setCtxMenu(null)
                  startCreateSubfolder()
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-zinc-200 hover:bg-zinc-800"
              >
                <FolderPlus className="h-3.5 w-3.5 text-amber-300" />
                新建文件夹
              </button>
              <button
                type="button"
                onClick={() => {
                  setCtxMenu(null)
                  startCreateBlankDoc('markdown')
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-zinc-200 hover:bg-zinc-800"
              >
                <FileCode2 className="h-3.5 w-3.5 text-sky-400" />
                新建 Markdown 文档
              </button>
              <button
                type="button"
                onClick={() => {
                  setCtxMenu(null)
                  startCreateBlankDoc('text')
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-zinc-200 hover:bg-zinc-800"
              >
                <FileText className="h-3.5 w-3.5 text-zinc-400" />
                新建文本文档
              </button>
              {clipboard && (
                <>
                  <div className="my-1 h-px bg-zinc-800" />
                  <button
                    type="button"
                    onClick={() => {
                      setCtxMenu(null)
                      void handlePasteClipboard()
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-blue-300 hover:bg-zinc-800"
                  >
                    <span className="inline-flex items-center gap-2">
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      粘贴
                    </span>
                    <span className="font-mono text-[10px] text-zinc-500">Ctrl+V</span>
                  </button>
                </>
              )}
              <div className="my-1 h-px bg-zinc-800" />
              <button
                type="button"
                onClick={() => {
                  setCtxMenu(null)
                  fileInputRef.current?.click()
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-zinc-300 hover:bg-zinc-800"
              >
                <FilePlus2 className="h-3.5 w-3.5 text-zinc-400" />
                导入本地文件
              </button>
              <button
                type="button"
                onClick={() => {
                  setCtxMenu(null)
                  folderInputRef.current?.click()
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-zinc-300 hover:bg-zinc-800"
              >
                <FolderUp className="h-3.5 w-3.5 text-zinc-400" />
                导入本地文件夹
              </button>
            </>
          )}

          {ctxMenu.target.kind === 'subfolder' && (
            <>
              <button
                type="button"
                onClick={() => {
                  const p = ctxMenu.target.kind === 'subfolder' ? ctxMenu.target.fullPath : ''
                  setCtxMenu(null)
                  if (p) navigateTo(activeFolder.id, p)
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium text-zinc-100 hover:bg-zinc-800"
              >
                <FolderOpen className="h-3.5 w-3.5 text-amber-300" />
                打开
              </button>
              <button
                type="button"
                onClick={() => {
                  if (ctxMenu.target.kind !== 'subfolder') return
                  setEditingSubfolderPath(ctxMenu.target.fullPath)
                  setEditingSubfolderName(ctxMenu.target.name)
                  setCtxMenu(null)
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-zinc-200 hover:bg-zinc-800"
              >
                <span className="inline-flex items-center gap-2">
                  <Edit2 className="h-3.5 w-3.5 text-zinc-400" />
                  重命名
                </span>
                <span className="font-mono text-[10px] text-zinc-500">F2</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (ctxMenu.target.kind !== 'subfolder') return
                  handleCutSelection({ docIds: [], subPaths: [ctxMenu.target.fullPath] })
                  setCtxMenu(null)
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-zinc-200 hover:bg-zinc-800"
              >
                <span className="inline-flex items-center gap-2">
                  <Scissors className="h-3.5 w-3.5 text-zinc-400" />
                  剪切
                </span>
                <span className="font-mono text-[10px] text-zinc-500">Ctrl+X</span>
              </button>
              <div className="my-1 h-px bg-zinc-800" />
              <button
                type="button"
                onClick={() => {
                  const target = ctxMenu.target
                  if (target.kind !== 'subfolder') return
                  const sub = directChildFolders.find((c) => c.fullPath === target.fullPath)
                  requestDeleteSubfolder(
                    activeFolder.id,
                    target.fullPath,
                    target.name,
                    sub?.fileCount ?? target.fileCount,
                    sub?.subCount ?? 0,
                  )
                  setCtxMenu(null)
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-rose-400 hover:bg-rose-500/15"
              >
                <span className="inline-flex items-center gap-2">
                  <Trash2 className="h-3.5 w-3.5" />
                  删除
                </span>
                <span className="font-mono text-[10px] text-rose-400/70">Del</span>
              </button>
            </>
          )}

          {ctxMenu.target.kind === 'doc' && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (ctxMenu.target.kind !== 'doc') return
                  onOpenDoc(ctxMenu.target.doc)
                  setCtxMenu(null)
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium text-zinc-100 hover:bg-zinc-800"
              >
                <BookOpen className="h-3.5 w-3.5 text-blue-400" />
                打开
              </button>
              <button
                type="button"
                onClick={() => {
                  if (ctxMenu.target.kind !== 'doc') return
                  setEditingDocId(ctxMenu.target.doc.id)
                  setEditingDocTitle(ctxMenu.target.doc.title)
                  setCtxMenu(null)
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-zinc-200 hover:bg-zinc-800"
              >
                <span className="inline-flex items-center gap-2">
                  <Edit2 className="h-3.5 w-3.5 text-zinc-400" />
                  重命名
                </span>
                <span className="font-mono text-[10px] text-zinc-500">F2</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (ctxMenu.target.kind !== 'doc') return
                  const ids = selectedIds.has(ctxMenu.target.doc.id)
                    ? Array.from(selectedIds)
                    : [ctxMenu.target.doc.id]
                  handleCutSelection({ docIds: ids, subPaths: [] })
                  setCtxMenu(null)
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-zinc-200 hover:bg-zinc-800"
              >
                <span className="inline-flex items-center gap-2">
                  <Scissors className="h-3.5 w-3.5 text-zinc-400" />
                  剪切
                </span>
                <span className="font-mono text-[10px] text-zinc-500">Ctrl+X</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (ctxMenu.target.kind !== 'doc') return
                  const ids = selectedIds.has(ctxMenu.target.doc.id)
                    ? Array.from(selectedIds)
                    : [ctxMenu.target.doc.id]
                  handleCopySelection({ docIds: ids })
                  setCtxMenu(null)
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-zinc-200 hover:bg-zinc-800"
              >
                <span className="inline-flex items-center gap-2">
                  <Copy className="h-3.5 w-3.5 text-zinc-400" />
                  复制
                </span>
                <span className="font-mono text-[10px] text-zinc-500">Ctrl+C</span>
              </button>
              {ctxMenu.target.doc.kind !== 'pdf' && ctxMenu.target.doc.isLocalUpload && (
                <button
                  type="button"
                  onClick={() => {
                    if (ctxMenu.target.kind !== 'doc') return
                    onConvertDocToPdf(ctxMenu.target.doc)
                    setCtxMenu(null)
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sky-300 hover:bg-zinc-800"
                >
                  <FileOutput className="h-3.5 w-3.5" />
                  转为 PDF 副本
                </button>
              )}
              <div className="my-1 h-px bg-zinc-800" />
              <button
                type="button"
                onClick={() => {
                  const target = ctxMenu.target
                  if (target.kind !== 'doc') return
                  const ids = selectedIds.has(target.doc.id)
                    ? Array.from(selectedIds)
                    : [target.doc.id]
                  requestDeleteItems(
                    activeFolder.id,
                    ids,
                    [],
                    ids.length === 1 ? target.doc.title : undefined,
                  )
                  setCtxMenu(null)
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-rose-400 hover:bg-rose-500/15"
              >
                <span className="inline-flex items-center gap-2">
                  <Trash2 className="h-3.5 w-3.5" />
                  删除
                </span>
                <span className="font-mono text-[10px] text-rose-400/70">Del</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Unified Blurred-Backdrop Delete Confirmation Dialog (Courses / Folders / Files / Notes) */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
          onClick={() => setPendingDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-[#12151c] p-5 shadow-2xl"
          >
            <h3 className="text-sm font-semibold text-zinc-100">
              {pendingDelete.kind === 'course'
                ? `确认删除课程「${pendingDelete.folder.name}」？`
                : pendingDelete.kind === 'subfolder'
                  ? `确认删除文件夹「${pendingDelete.name}」？`
                  : pendingDelete.kind === 'notes'
                    ? pendingDelete.noteIds.length === 1 && pendingDelete.title
                      ? `确认删除笔记「${pendingDelete.title}」？`
                      : `确认删除选中的 ${pendingDelete.noteIds.length} 篇笔记？`
                    : pendingDelete.docIds.length === 1 &&
                        pendingDelete.subPaths.length === 0 &&
                        pendingDelete.title
                      ? `确认删除「${pendingDelete.title}」？`
                      : `确认删除选中的 ${pendingDelete.docIds.length + pendingDelete.subPaths.length} 项？`}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              {pendingDelete.kind === 'course'
                ? `将移除该课程内的 ${
                    documents.filter((d) => d.folderId === pendingDelete.folder.id).length
                  } 个文件副本与 ${
                    notes.filter((n) => n.folderId === pendingDelete.folder.id).length
                  } 篇笔记，不会影响电脑中的原始文件。`
                : pendingDelete.kind === 'subfolder'
                  ? pendingDelete.fileCount === 0 && pendingDelete.subCount === 0
                    ? '将删除该空文件夹。'
                    : `将一并移除其中的 ${
                        pendingDelete.subCount > 0 ? `${pendingDelete.subCount} 个子文件夹和 ` : ''
                      }${pendingDelete.fileCount} 个文件副本，不会影响电脑中的原始文件。`
                  : pendingDelete.kind === 'notes'
                    ? '删除后该笔记内容将从本地移除，无法撤销。'
                    : `将从当前课程移除${
                        pendingDelete.subPaths.length > 0
                          ? ` ${pendingDelete.subPaths.length} 个文件夹`
                          : ''
                      }${
                        pendingDelete.subPaths.length > 0 && pendingDelete.docIds.length > 0
                          ? '和'
                          : ''
                      }${
                        pendingDelete.docIds.length > 0
                          ? ` ${pendingDelete.docIds.length} 个文件副本`
                          : ''
                      }及相关批注，不会影响电脑中的原始文件。`}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingDelete
                  setPendingDelete(null)
                  if (target.kind === 'course') {
                    onDeleteFolder(target.folder.id)
                  } else if (target.kind === 'subfolder') {
                    if (onDeleteSubfolder(target.folderId, target.fullPath)) {
                      setCurrentSubPath((prev) =>
                        remapPathAfterSubfolderDelete(prev, target.fullPath),
                      )
                      clearSelection()
                    }
                  } else if (target.kind === 'notes') {
                    onDeleteNotes(target.noteIds)
                    setSelectedNoteIds(new Set())
                    if (activeNoteId && target.noteIds.includes(activeNoteId)) {
                      setActiveNoteId(null)
                    }
                  } else {
                    if (target.docIds.length > 0) {
                      onDeleteDocs(target.docIds)
                    }
                    for (const sp of target.subPaths) {
                      if (onDeleteSubfolder(target.folderId, sp)) {
                        setCurrentSubPath((prev) => remapPathAfterSubfolderDelete(prev, sp))
                      }
                    }
                    clearSelection()
                  }
                }}
                className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function SubfolderTreeBranch({
  folderId,
  nodes,
  activeFolderId,
  currentSubPath,
  expandedKeys,
  dragOverKey,
  onToggleExpand,
  onNavigate,
  onDragOverKey,
  onDropTarget,
}: {
  folderId: string
  nodes: FolderTreeNode[]
  activeFolderId: string
  currentSubPath: string
  expandedKeys: Set<string>
  dragOverKey: string | null
  onToggleExpand: (key: string) => void
  onNavigate: (subPath: string) => void
  onDragOverKey: (key: string | null) => void
  onDropTarget: (targetSubPath: string, dt: DataTransfer) => void
}) {
  return (
    <div className="space-y-0.5 pl-3.5">
      {nodes.map((node) => {
        const key = `sub:${folderId}:${node.fullPath}`
        const isExpanded = expandedKeys.has(key)
        const isActive = activeFolderId === folderId && currentSubPath === node.fullPath
        const isDropTarget = dragOverKey === key
        const hasChildren = node.children.length > 0

        return (
          <div key={key} className="space-y-0.5">
            <div
              onClick={() => onNavigate(node.fullPath)}
              onDragOver={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onDragOverKey(key)
              }}
              onDragLeave={() => onDragOverKey(null)}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onDropTarget(node.fullPath, e.dataTransfer)
              }}
              className={`flex cursor-pointer items-center justify-between gap-1 rounded-md px-1.5 py-1 text-[11.5px] transition ${
                isDropTarget
                  ? 'bg-blue-500/15 text-blue-200 ring-1 ring-blue-500/50'
                  : isActive
                    ? 'bg-zinc-800/90 text-zinc-100'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
              }`}
            >
              <div className="flex min-w-0 items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onToggleExpand(key)
                  }}
                  className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 ${
                    !hasChildren ? 'invisible' : ''
                  }`}
                >
                  {isExpanded ? (
                    <ChevronDown className="h-2.5 w-2.5" />
                  ) : (
                    <ChevronRight className="h-2.5 w-2.5" />
                  )}
                </button>
                {isActive ? (
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-300/90" />
                ) : (
                  <Folder className="h-3.5 w-3.5 shrink-0 text-amber-300/65" />
                )}
                <span className="truncate">{node.name}</span>
              </div>
              {node.totalDocCount > 0 && (
                <span className="shrink-0 text-[10px] text-zinc-500">{node.totalDocCount}</span>
              )}
            </div>

            {isExpanded && hasChildren && (
              <SubfolderTreeBranch
                folderId={folderId}
                nodes={node.children}
                activeFolderId={activeFolderId}
                currentSubPath={currentSubPath}
                expandedKeys={expandedKeys}
                dragOverKey={dragOverKey}
                onToggleExpand={onToggleExpand}
                onNavigate={onNavigate}
                onDragOverKey={onDragOverKey}
                onDropTarget={onDropTarget}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}
