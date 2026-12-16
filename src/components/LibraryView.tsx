import { useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Bold,
  BookOpen,
  Check,
  CheckSquare,
  ChevronRight,
  Columns2,
  Download,
  Edit2,
  Eye,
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
  Search,
  Sigma,
  Sparkles,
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
import { BUILTIN_DISCIPLINE_GLOSSARY, COURSE_DISCIPLINES, getDisciplineMeta } from '../lib/glossary'
import { HIGHLIGHT_COLORS } from '../lib/storage'
import { MarkdownMathView } from './MarkdownMathView'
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
  onCreateSubfolder: (folderId: string, fullSubPath: string) => void
  onRenameSubfolder: (folderId: string, oldSubPath: string, newSubPath: string) => void
  onDeleteSubfolder: (folderId: string, targetSubPath: string) => void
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

function normalizePath(p?: string): string {
  return (p || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
}

function joinPath(base: string, child: string): string {
  const b = normalizePath(base)
  const c = normalizePath(child)
  if (!b) return c
  if (!c) return b
  return `${b}/${c}`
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
  onDeleteSubfolder,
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

  // Course notes management state
  const [noteQuery, setNoteQuery] = useState('')
  const [noteSortBy, setNoteSortBy] = useState<'updated' | 'title' | 'created'>('updated')
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<string>>(new Set())
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null)
  const [renamingNoteId, setRenamingNoteId] = useState<string | null>(null)
  const [renamingNoteTitle, setRenamingNoteTitle] = useState('')
  const [movingNoteId, setMovingNoteId] = useState<string | null>(null)
  const [noteViewMode, setNoteViewMode] = useState<'edit' | 'split' | 'preview'>('split')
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

  // Course editing / delete confirmation / glossary modal
  const [editingFolder, setEditingFolder] = useState(false)
  const [folderNameDraft, setFolderNameDraft] = useState('')
  const [folderDescDraft, setFolderDescDraft] = useState('')
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<CourseFolder | null>(null)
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

  // Compute all known subfolder paths inside the active course (from both docs and explicit subfolders)
  const allSubfolderPaths = useMemo(() => {
    const set = new Set<string>()
    const addAncestors = (p: string) => {
      const clean = normalizePath(p)
      if (!clean) return
      const parts = clean.split('/')
      for (let i = 1; i <= parts.length; i++) {
        set.add(parts.slice(0, i).join('/'))
      }
    }
    for (const sf of activeFolder?.subfolders ?? []) addAncestors(sf)
    for (const doc of folderDocs) {
      if (doc.subPath) addAncestors(doc.subPath)
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'))
  }, [activeFolder?.subfolders, folderDocs])

  // Direct child subfolders of `currentSubPath`
  const directChildFolders = useMemo(() => {
    if (viewMode === 'flat' || query.trim() || kindFilter !== 'ALL') return []
    const prefix = normalizePath(currentSubPath)
    const children: Array<{ name: string; fullPath: string; fileCount: number }> = []

    for (const fullPath of allSubfolderPaths) {
      const parent = fullPath.includes('/') ? fullPath.slice(0, fullPath.lastIndexOf('/')) : ''
      if (parent !== prefix) continue
      const name = fullPath.includes('/') ? fullPath.slice(fullPath.lastIndexOf('/') + 1) : fullPath
      const fileCount = folderDocs.filter((d) => {
        const dp = normalizePath(d.subPath)
        return dp === fullPath || dp.startsWith(`${fullPath}/`)
      }).length
      children.push({ name, fullPath, fileCount })
    }
    return children
  }, [allSubfolderPaths, currentSubPath, folderDocs, kindFilter, query, viewMode])

  const kindOptions = ['ALL', ...Array.from(new Set(folderDocs.map((d) => d.kind)))]

  // Files visible in current directory (or across entire course when searching / flat mode)
  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase()
    const isFilteringGlobally = viewMode === 'flat' || Boolean(q) || kindFilter !== 'ALL'
    const curr = normalizePath(currentSubPath)

    return folderDocs
      .filter((doc) => {
        if (!isFilteringGlobally && normalizePath(doc.subPath) !== curr) return false
        const matchKind = kindFilter === 'ALL' || doc.kind === kindFilter
        const matchQuery =
          !q ||
          doc.title.toLowerCase().includes(q) ||
          doc.fileName.toLowerCase().includes(q) ||
          normalizePath(doc.subPath).toLowerCase().includes(q)
        return matchKind && matchQuery
      })
      .sort((a, b) => {
        if (sortBy === 'annotations') {
          return (annotationsMap[b.id]?.length ?? 0) - (annotationsMap[a.id]?.length ?? 0)
        }
        if (sortBy === 'size') return b.sizeBytes - a.sizeBytes
        return a.title.localeCompare(b.title, 'zh-CN')
      })
  }, [annotationsMap, currentSubPath, folderDocs, kindFilter, query, sortBy, viewMode])

  const breadcrumbSegments = useMemo(() => {
    const clean = normalizePath(currentSubPath)
    if (!clean) return []
    const parts = clean.split('/')
    return parts.map((name, idx) => ({
      name,
      path: parts.slice(0, idx + 1).join('/'),
    }))
  }, [currentSubPath])

  const allFilteredSelected =
    filteredDocs.length > 0 && filteredDocs.every((d) => selectedIds.has(d.id))

  const toggleSelectAll = () => {
    if (allFilteredSelected) setSelectedIds(new Set())
    else setSelectedIds(new Set(filteredDocs.map((d) => d.id)))
  }

  const toggleSelectOne = (docId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(docId)) next.delete(docId)
      else next.add(docId)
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

  const commitCreateSubfolder = () => {
    if (!activeFolder) return
    const cleanName = newSubfolderName.trim().replace(/[\\/]+/g, '')
    if (!cleanName) return
    const fullPath = joinPath(currentSubPath, cleanName)
    onCreateSubfolder(activeFolder.id, fullPath)
    setNewSubfolderName('')
    setCreatingSubfolder(false)
  }

  const commitRenameSubfolder = (oldFullPath: string) => {
    if (!activeFolder) return
    const cleanName = editingSubfolderName.trim().replace(/[\\/]+/g, '')
    if (cleanName) {
      const parent = oldFullPath.includes('/')
        ? oldFullPath.slice(0, oldFullPath.lastIndexOf('/'))
        : ''
      const newFullPath = joinPath(parent, cleanName)
      if (newFullPath !== oldFullPath) {
        onRenameSubfolder(activeFolder.id, oldFullPath, newFullPath)
      }
    }
    setEditingSubfolderPath(null)
  }

  const commitDocRename = (docId: string) => {
    const trimmed = editingDocTitle.trim()
    if (trimmed) onRenameDoc(docId, trimmed)
    setEditingDocId(null)
  }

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
              const isActive = activeFolder?.id === folder.id
              const count = documents.filter((d) => d.folderId === folder.id).length
              return (
                <div
                  key={folder.id}
                  onClick={() => {
                    onSelectFolder(folder.id)
                    setCurrentSubPath('')
                    setKindFilter('ALL')
                    setSelectedIds(new Set())
                    setSelectedNoteIds(new Set())
                    setActiveNoteId(null)
                    setEditingFolder(false)
                    setCreatingSubfolder(false)
                  }}
                  className={`group flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition ${
                    isActive
                      ? 'bg-zinc-800/90 text-zinc-100'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {isActive ? (
                      <FolderOpen className="h-4 w-4 shrink-0 text-zinc-200" />
                    ) : (
                      <Folder className="h-4 w-4 shrink-0 text-zinc-500" />
                    )}
                    <span className="truncate font-medium">{folder.name}</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="rounded bg-zinc-900/90 px-1.5 py-0.5 text-[10px] text-zinc-500">
                      {count}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setConfirmDeleteFolder(folder)
                      }}
                      className="rounded p-1 text-zinc-500 opacity-60 transition hover:bg-rose-500/15 hover:text-rose-300 hover:opacity-100"
                      title={`删除课程「${folder.name}」`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>

        <div className="border-t border-zinc-800/80 px-3.5 py-2.5 text-[11px] text-zinc-500">
          {folders.length} 个课程 · {documents.length} 文件 · {notes.length} 笔记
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
                            `本课翻译学科已设为「${getDisciplineMeta(disc).label}」（仅影响本课程）`,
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
                        onClick={() => setConfirmDeleteFolder(activeFolder)}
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

                {/* Import & Subfolder Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => {
                      setSubTab('files')
                      setCreatingSubfolder(true)
                      setNewSubfolderName('')
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800"
                  >
                    <FolderPlus className="h-3.5 w-3.5 text-zinc-400" />
                    新建子目录
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-white"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    添加本地文件
                  </button>
                  <button
                    onClick={() => folderInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800"
                  >
                    <FolderUp className="h-3.5 w-3.5 text-zinc-400" />
                    添加本地文件夹
                  </button>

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
                {/* Breadcrumb Navigation Bar (in Tree Mode) */}
                {viewMode === 'tree' && (breadcrumbSegments.length > 0 || creatingSubfolder) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/70 bg-[#101319] px-6 py-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {breadcrumbSegments.length > 0 && (
                        <button
                          onClick={() => {
                            const parent =
                              breadcrumbSegments.length > 1
                                ? breadcrumbSegments[breadcrumbSegments.length - 2].path
                                : ''
                            setCurrentSubPath(parent)
                            setSelectedIds(new Set())
                          }}
                          className="mr-1 inline-flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-300 hover:border-zinc-700 hover:text-white"
                        >
                          <ArrowLeft className="h-3 w-3" />
                          上一级
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setCurrentSubPath('')
                          setSelectedIds(new Set())
                        }}
                        className={`rounded px-1.5 py-0.5 font-medium transition ${
                          !currentSubPath ? 'text-zinc-100' : 'text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        {activeFolder.name}
                      </button>
                      {breadcrumbSegments.map((seg, i) => (
                        <span key={seg.path} className="inline-flex items-center gap-1.5">
                          <ChevronRight className="h-3 w-3 text-zinc-600" />
                          <button
                            onClick={() => {
                              setCurrentSubPath(seg.path)
                              setSelectedIds(new Set())
                            }}
                            className={`rounded px-1.5 py-0.5 font-medium transition ${
                              i === breadcrumbSegments.length - 1
                                ? 'text-zinc-100'
                                : 'text-zinc-400 hover:text-zinc-100'
                            }`}
                          >
                            {seg.name}
                          </button>
                        </span>
                      ))}
                    </div>

                    {creatingSubfolder && (
                      <div className="flex items-center gap-1.5">
                        <input
                          autoFocus
                          value={newSubfolderName}
                          onChange={(e) => setNewSubfolderName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitCreateSubfolder()
                            if (e.key === 'Escape') setCreatingSubfolder(false)
                          }}
                          placeholder="输入子目录名称..."
                          className="w-44 rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-white outline-none focus:border-zinc-500"
                        />
                        <button
                          onClick={commitCreateSubfolder}
                          className="rounded-md bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-950 hover:bg-white"
                        >
                          确定
                        </button>
                        <button
                          onClick={() => setCreatingSubfolder(false)}
                          className="rounded-md px-2 py-1 text-[11px] text-zinc-400 hover:text-zinc-200"
                        >
                          取消
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Search, Filter, Sort & Batch Actions Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/70 bg-[#0e1015] px-6 py-2.5">
                  {selectedIds.size > 0 ? (
                    <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-zinc-200">
                        已选中 {selectedIds.size} 个文件
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (!e.target.value) return
                            const [targetFolderId, targetSubPath] = e.target.value.split('::')
                            onMoveDocs(Array.from(selectedIds), targetFolderId, targetSubPath || '')
                            setSelectedIds(new Set())
                            e.target.value = ''
                          }}
                          className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200 outline-none"
                        >
                          <option value="" disabled>
                            移动到目录 / 课程...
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

                        <button
                          onClick={() => {
                            onDeleteDocs(Array.from(selectedIds))
                            setSelectedIds(new Set())
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          批量删除
                        </button>
                        <button
                          onClick={() => setSelectedIds(new Set())}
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

                {/* Hierarchical Subfolders + Files Table */}
                <div className="flex-1 overflow-y-auto px-6 py-4">
                  {directChildFolders.length === 0 && filteredDocs.length === 0 ? (
                    <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 p-8 text-center">
                      <FolderOpen className="h-7 w-7 text-zinc-600" />
                      <p className="text-xs text-zinc-400">
                        {folderDocs.length === 0 ? '当前目录暂无文件' : '无匹配结果'}
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-950/60">
                      <div className="grid grid-cols-12 items-center border-b border-zinc-800/80 bg-zinc-900/50 px-4 py-2 text-[11px] font-medium text-zinc-500">
                        <div className="col-span-6 flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={allFilteredSelected}
                            onChange={toggleSelectAll}
                            className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-950"
                            title="全选当前列表文件"
                          />
                          <span>名称</span>
                        </div>
                        <div className="col-span-1">类型</div>
                        <div className="col-span-2">状态 / 注释</div>
                        <div className="col-span-3 text-right">大小 / 操作</div>
                      </div>

                      <div className="divide-y divide-zinc-800/60">
                        {/* Subfolder Rows (Preserve Imported Hierarchy) */}
                        {directChildFolders.map((sub) => {
                          const isRenamingSub = editingSubfolderPath === sub.fullPath
                          return (
                            <div
                              key={`sub-${sub.fullPath}`}
                              onClick={() => {
                                if (!isRenamingSub) {
                                  setCurrentSubPath(sub.fullPath)
                                  setSelectedIds(new Set())
                                }
                              }}
                              className="grid cursor-pointer grid-cols-12 items-center bg-zinc-900/25 px-4 py-2.5 text-xs transition hover:bg-zinc-900/75"
                            >
                              <div className="col-span-6 flex min-w-0 items-center gap-3 pr-3">
                                <span className="h-3.5 w-3.5 shrink-0" />
                                <Folder className="h-4 w-4 shrink-0 text-amber-300/85" />
                                {isRenamingSub ? (
                                  <div
                                    className="flex min-w-0 flex-1 items-center gap-1"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <input
                                      autoFocus
                                      value={editingSubfolderName}
                                      onChange={(e) => setEditingSubfolderName(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') commitRenameSubfolder(sub.fullPath)
                                        if (e.key === 'Escape') setEditingSubfolderPath(null)
                                      }}
                                      className="min-w-0 flex-1 rounded border border-zinc-600 bg-zinc-950 px-2 py-0.5 text-xs text-white outline-none"
                                    />
                                    <button
                                      onClick={() => commitRenameSubfolder(sub.fullPath)}
                                      className="rounded p-1 text-emerald-400 hover:bg-zinc-800"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                    </button>
                                    <button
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
                                {sub.fileCount} 个文件
                              </div>

                              <div
                                className="col-span-3 flex items-center justify-end gap-1"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingSubfolderPath(sub.fullPath)
                                    setEditingSubfolderName(sub.name)
                                  }}
                                  className="rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-100"
                                  title="重命名子文件夹"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteSubfolder(activeFolder.id, sub.fullPath)}
                                  className="rounded p-1 text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                                  title="删除子文件夹记录"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                                <ChevronRight className="ml-0.5 h-3.5 w-3.5 text-zinc-600" />
                              </div>
                            </div>
                          )
                        })}

                        {/* File Rows */}
                        {filteredDocs.map((doc) => {
                          const meta = getDocumentKindMeta(doc.kind)
                          const annCount = annotationsMap[doc.id]?.length ?? 0
                          const isOpen = openTabIds.has(doc.id)
                          const isChecked = selectedIds.has(doc.id)
                          const isRenaming = editingDocId === doc.id
                          const isMoving = movingDocId === doc.id
                          const docSub = normalizePath(doc.subPath)

                          return (
                            <div
                              key={doc.id}
                              onClick={() => {
                                if (!isRenaming && !isMoving) onOpenDoc(doc)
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
                                      value={editingDocTitle}
                                      onChange={(e) => setEditingDocTitle(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') commitDocRename(doc.id)
                                        if (e.key === 'Escape') setEditingDocId(null)
                                      }}
                                      className="min-w-0 flex-1 rounded border border-zinc-600 bg-zinc-950 px-2 py-0.5 text-xs text-white outline-none"
                                    />
                                    <button
                                      onClick={() => commitDocRename(doc.id)}
                                      className="rounded p-1 text-emerald-400 hover:bg-zinc-800"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                    </button>
                                    <button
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
                                    {docSub && (viewMode === 'flat' || query.trim() || kindFilter !== 'ALL') && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          setViewMode('tree')
                                          setQuery('')
                                          setKindFilter('ALL')
                                          setCurrentSubPath(docSub)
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
                                <span className="mr-1.5 hidden font-mono text-zinc-500 sm:inline">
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
                                    {doc.kind !== 'pdf' && doc.isLocalUpload && (
                                      <button
                                        type="button"
                                        onClick={() => onConvertDocToPdf(doc)}
                                        className="rounded p-1 text-sky-400/85 transition hover:bg-sky-500/15 hover:text-sky-200"
                                        title="内置转为 PDF 副本（兼容划词翻译与 5 色原位注释，不改动原文件）"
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
                                      title="重命名"
                                    >
                                      <Edit2 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setMovingDocId(doc.id)}
                                      className="rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-100"
                                      title="移动到其他目录或课程"
                                    >
                                      <FolderInput className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onDeleteDocs([doc.id])}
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
                      <Sparkles className="h-3.5 w-3.5 text-amber-300" />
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
                      onClick={() => {
                        onDeleteNotes([activeNote.id])
                        setActiveNoteId(null)
                      }}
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
                        if (noteViewMode === 'preview') setNoteViewMode('split')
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
                        if (noteViewMode === 'preview') setNoteViewMode('split')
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
                        onClick={() => setNoteViewMode('edit')}
                        className={`rounded px-2 py-0.5 font-medium transition ${
                          noteViewMode === 'edit'
                            ? 'bg-zinc-800 text-zinc-100'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => setNoteViewMode('split')}
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition ${
                          noteViewMode === 'split'
                            ? 'bg-zinc-800 text-zinc-100'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                        title="左侧输入，右侧实时渲染规整 LaTeX 排版"
                      >
                        <Columns2 className="h-3 w-3" />
                        分栏
                      </button>
                      <button
                        type="button"
                        onClick={() => setNoteViewMode('preview')}
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition ${
                          noteViewMode === 'preview'
                            ? 'bg-zinc-800 text-zinc-100'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        <Eye className="h-3 w-3" />
                        预览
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
                      {activeNote.content.trim().length} 字 · {formatShortTime(activeNote.updatedAt)}
                    </span>
                  </div>
                </div>

                {/* Split Markdown+LaTeX Editor & Live KaTeX Preview + Optional Sketch */}
                <div className="flex min-h-0 flex-1 overflow-hidden">
                  {noteViewMode !== 'preview' && (
                    <MathEnhancedTextarea
                      ref={noteEditorRef}
                      value={activeNote.content}
                      onChange={(next) => onUpdateNote(activeNote.id, { content: next })}
                      pickerPlacement="inset-top"
                      placeholder="开始记录课程笔记... 输入 / 中文搜符号，;a 空格出 α，Ctrl+M 打开可视化公式盒"
                      containerClassName={`min-h-0 flex-1 ${
                        noteViewMode === 'split' ? 'border-r border-zinc-800/80' : ''
                      }`}
                      className="h-full flex-1 resize-none bg-[#0c0e12] px-7 py-6 font-sans text-sm leading-7 text-zinc-200 placeholder-zinc-600 outline-none"
                    />
                  )}
                  {noteViewMode !== 'edit' && (
                    <div className="min-h-0 flex-1 overflow-y-auto bg-[#0b0d12] px-8 py-6">
                      <MarkdownMathView
                        content={activeNote.content}
                        emptyText="实时 LaTeX 排版预览区：在左侧输入文字、/ 符号或按 Ctrl+M 插入可视化公式"
                      />
                    </div>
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
                          onClick={() => {
                            onDeleteNotes(Array.from(selectedNoteIds))
                            setSelectedNoteIds(new Set())
                          }}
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
                          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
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
                                      onClick={() => onDeleteNotes([note.id])}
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
                  {activeFolder.name} · 课程翻译术语表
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

      {/* Delete Course Confirmation Dialog */}
      {confirmDeleteFolder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setConfirmDeleteFolder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-[#12151c] p-5 shadow-2xl"
          >
            <h3 className="text-sm font-semibold text-zinc-100">
              确认删除课程「{confirmDeleteFolder.name}」？
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              将移除该课程内的{' '}
              {documents.filter((d) => d.folderId === confirmDeleteFolder.id).length} 条文件记录与{' '}
              {notes.filter((n) => n.folderId === confirmDeleteFolder.id).length}{' '}
              篇课程笔记（不影响硬盘源文件）。
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setConfirmDeleteFolder(null)}
                className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
              >
                取消
              </button>
              <button
                onClick={() => {
                  onDeleteFolder(confirmDeleteFolder.id)
                  setConfirmDeleteFolder(null)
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
