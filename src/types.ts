export type ModuleId = 'library' | 'settings' | string

export type DocumentKind =
  | 'pdf'
  | 'docx'
  | 'pptx'
  | 'xlsx'
  | 'image'
  | 'markdown'
  | 'text'
  | 'epub'
  | 'other'

export type HighlightColor = 'yellow' | 'blue' | 'green' | 'pink' | 'purple'

export interface NormalizedRect {
  left: number
  top: number
  width: number
  height: number
}

export interface DocumentAnnotation {
  id: string
  docId: string
  pageNumber: number
  quote: string
  comment: string
  color: HighlightColor
  rects: NormalizedRect[]
  textOffset?: { start: number; end: number }
  createdAt: string
  updatedAt: string
}

export type CourseDiscipline =
  | 'general'
  | 'math'
  | 'physics'
  | 'cs'
  | 'economics'
  | 'biomed'
  | 'humanities'

export interface GlossaryEntry {
  id: string
  term: string
  translation: string
}

export interface CourseFolder {
  id: string
  name: string
  description?: string
  /** Discipline preset for course-scoped translation accuracy (defaults to 'general') */
  discipline?: CourseDiscipline
  /** Course-scoped custom glossary terms (never pollutes other courses) */
  glossary?: GlossaryEntry[]
  /** @deprecated Migrated into CourseNote[] */
  note?: string
  /** Explicitly created or imported empty subfolder paths (POSIX-style, e.g. "Lectures/Week1") */
  subfolders?: string[]
  createdAt: string
  updatedAt?: string
}

export interface CourseNote {
  id: string
  folderId: string
  title: string
  content: string
  /** Optional PNG data URL from the pen sketchpad associated with this note */
  sketchDataUrl?: string
  createdAt: string
  updatedAt: string
}

export interface DocumentItem {
  id: string
  folderId: string
  /** Nested subfolder path inside the course ("" = course root, e.g. "Lectures/Week1") */
  subPath?: string
  title: string
  fileName: string
  relativePath?: string
  kind: DocumentKind
  url: string
  sizeBytes: number
  isLocalUpload?: boolean
  objectUrl?: string
  rawText?: string
  ingestStatus?: 'idle' | 'processing' | 'ready' | 'needs-backend'
  ingestMessage?: string
  extractedPages?: Record<number, string>
}

export interface OpenDocumentTab {
  docId: string
  title: string
  kind: DocumentKind
}

export type TranslationProvider = 'backend' | 'free-google' | 'free-mymemory' | 'openai-compatible'
export type OcrLanguage = 'eng' | 'chi_sim' | 'eng+chi_sim'

export interface DocumentReadingState {
  pageNumber: number
  scale: number
  scrollTop: number
  scrollLeft: number
  updatedAt: string
}

export type PersistedActiveView =
  | { type: 'dashboard' }
  | { type: 'library' }
  | { type: 'manual' }
  | { type: 'settings' }
  | { type: 'doc'; docId: string }

export interface WorkspaceSessionState {
  activeView: PersistedActiveView
  activeFolderId: string
  openTabDocIds: string[]
  updatedAt: string
}

export type AppTheme = 'dark' | 'light'

export interface AppSettings {
  theme: AppTheme
  downloadDir: string
  rememberReadingState: boolean
  closeToTray: boolean
  backendUrl: string
  preferBackend: boolean
  translationProvider: TranslationProvider
  targetLang: 'zh-CN' | 'en'
  aiApiBaseUrl: string
  aiApiKey: string
  aiModel: string
  ocrLanguage: OcrLanguage
}

export interface BackendHealth {
  online: boolean
  version?: string
  capabilities?: {
    documentParsing: boolean
    ocr: boolean
    translation: boolean
    annotationsStorage: boolean
  }
  checkedAt: string
  error?: string
}
