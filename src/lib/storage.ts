import { syncNoteSketchesToDb } from './localDb'
import type {
  AppSettings,
  CourseFolder,
  CourseNote,
  DocumentAnnotation,
  DocumentReadingState,
  HighlightColor,
  WorkspaceSessionState,
} from '../types'

const KEYS = {
  settings: 'quickstart:settings:v3',
  annotations: 'quickstart:annotations:v1',
  folders: 'quickstart:folders:v1',
  docOverrides: 'quickstart:doc-overrides:v1',
  courseNotes: 'quickstart:course-notes:v1',
  readingState: 'quickstart:reading-state:v1',
  workspaceSession: 'quickstart:workspace-session:v1',
}

const LEGACY_FLOATING_TEXT_KEY = 'quickstart:floating-note:text:v1'
const LEGACY_FLOATING_DRAW_KEY = 'quickstart:floating-note:canvas:v1'

export interface DocOverride {
  title?: string
  folderId?: string
  subPath?: string
  deleted?: boolean
}

export const HIGHLIGHT_COLORS: Record<
  HighlightColor,
  {
    name: string
    swatch: string
    overlayBg: string
    overlayBorder: string
    badgeBg: string
    text: string
  }
> = {
  yellow: {
    name: '暖黄',
    swatch: '#facc15',
    overlayBg: 'rgba(250, 204, 21, 0.34)',
    overlayBorder: 'rgba(234, 179, 8, 0.75)',
    badgeBg: 'rgba(250, 204, 21, 0.16)',
    text: '#fde047',
  },
  blue: {
    name: '晴蓝',
    swatch: '#38bdf8',
    overlayBg: 'rgba(56, 189, 248, 0.30)',
    overlayBorder: 'rgba(14, 165, 233, 0.75)',
    badgeBg: 'rgba(56, 189, 248, 0.16)',
    text: '#7dd3fc',
  },
  green: {
    name: '薄荷',
    swatch: '#34d399',
    overlayBg: 'rgba(52, 211, 153, 0.30)',
    overlayBorder: 'rgba(16, 185, 129, 0.75)',
    badgeBg: 'rgba(52, 211, 153, 0.16)',
    text: '#6ee7b7',
  },
  pink: {
    name: '珊瑚',
    swatch: '#fb7185',
    overlayBg: 'rgba(251, 113, 133, 0.30)',
    overlayBorder: 'rgba(244, 63, 94, 0.75)',
    badgeBg: 'rgba(251, 113, 133, 0.16)',
    text: '#fda4af',
  },
  purple: {
    name: '淡紫',
    swatch: '#a78bfa',
    overlayBg: 'rgba(167, 139, 250, 0.30)',
    overlayBorder: 'rgba(139, 92, 246, 0.75)',
    badgeBg: 'rgba(167, 139, 250, 0.16)',
    text: '#c4b5fd',
  },
}

export const COLOR_ORDER: HighlightColor[] = ['yellow', 'blue', 'green', 'pink', 'purple']

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  downloadDir: '',
  rememberReadingState: true,
  closeToTray: false,
  backendUrl: 'http://localhost:8000',
  preferBackend: false,
  translationProvider: 'free-google',
  targetLang: 'zh-CN',
  aiApiBaseUrl: 'https://api.deepseek.com/v1',
  aiApiKey: '',
  aiModel: 'deepseek-flash',
  ocrLanguage: 'eng+chi_sim',
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function saveJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota warnings
  }
}

export function loadSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...loadJson<Partial<AppSettings>>(KEYS.settings, {}) }
}

export function saveSettings(settings: AppSettings): void {
  saveJson(KEYS.settings, settings)
}

export function loadAnnotationsMap(): Record<string, DocumentAnnotation[]> {
  return loadJson<Record<string, DocumentAnnotation[]>>(KEYS.annotations, {})
}

export function saveAnnotationsMap(map: Record<string, DocumentAnnotation[]>): void {
  saveJson(KEYS.annotations, map)
}

export function loadFolders(): CourseFolder[] | null {
  try {
    const raw = localStorage.getItem(KEYS.folders)
    return raw ? (JSON.parse(raw) as CourseFolder[]) : null
  } catch {
    return null
  }
}

export function saveFolders(folders: CourseFolder[]): void {
  saveJson(KEYS.folders, folders)
}

export function loadDocOverrides(): Record<string, DocOverride> {
  return loadJson<Record<string, DocOverride>>(KEYS.docOverrides, {})
}

export function saveDocOverrides(overrides: Record<string, DocOverride>): void {
  saveJson(KEYS.docOverrides, overrides)
}

export function loadCourseNotes(folders: CourseFolder[]): CourseNote[] {
  try {
    const raw = localStorage.getItem(KEYS.courseNotes)
    if (raw) {
      const parsed = JSON.parse(raw) as CourseNote[]
      if (Array.isArray(parsed)) return parsed
    }
  } catch {
    // Fall through to migration
  }

  // One-time seamless migration from legacy single folder.note & standalone floating scratchpad
  const migrated: CourseNote[] = []
  const now = new Date().toISOString()

  for (const folder of folders) {
    if (folder.note && folder.note.trim()) {
      migrated.push({
        id: `note-${slugify(folder.name)}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        folderId: folder.id,
        title: `${folder.name} 课程笔记`,
        content: folder.note,
        createdAt: folder.createdAt || now,
        updatedAt: folder.updatedAt || now,
      })
    }
  }

  try {
    const legacyText = localStorage.getItem(LEGACY_FLOATING_TEXT_KEY) || ''
    const legacyDraw = localStorage.getItem(LEGACY_FLOATING_DRAW_KEY) || ''
    if ((legacyText.trim() || legacyDraw) && folders.length > 0) {
      migrated.unshift({
        id: `note-quick-${Date.now()}`,
        folderId: folders[0].id,
        title: '随手记草稿',
        content: legacyText,
        sketchDataUrl: legacyDraw || undefined,
        createdAt: now,
        updatedAt: now,
      })
    }
  } catch {
    // Ignore storage read errors
  }

  saveJson(KEYS.courseNotes, migrated)
  return migrated
}

export function saveCourseNotes(notes: CourseNote[]): void {
  // Offload heavy base64 sketch PNGs into IndexedDB so localStorage stays well under quota
  const hasInlineSketch = notes.some(
    (n) => typeof n.sketchDataUrl === 'string' && n.sketchDataUrl.startsWith('data:'),
  )
  const slimmed = notes.map((n) => {
    if (n.sketchDataUrl && n.sketchDataUrl.startsWith('data:')) {
      const { sketchDataUrl: _offloaded, ...rest } = n
      void _offloaded
      return rest as CourseNote
    }
    return n
  })
  saveJson(KEYS.courseNotes, slimmed)
  if (hasInlineSketch || typeof indexedDB !== 'undefined') {
    void syncNoteSketchesToDb(notes)
  }
}

export function saveReadingStateMap(map: Record<string, DocumentReadingState>): void {
  saveJson(KEYS.readingState, map)
}

export function loadReadingStateMap(): Record<string, DocumentReadingState> {
  return loadJson<Record<string, DocumentReadingState>>(KEYS.readingState, {})
}

export function getDocumentReadingState(docId: string): DocumentReadingState | null {
  const map = loadReadingStateMap()
  return map[docId] ?? null
}

export function saveDocumentReadingState(
  docId: string,
  state: Omit<DocumentReadingState, 'updatedAt'>,
): void {
  const map = loadReadingStateMap()
  map[docId] = {
    ...state,
    updatedAt: new Date().toISOString(),
  }
  saveJson(KEYS.readingState, map)
}

export function clearAllReadingStates(): void {
  try {
    localStorage.removeItem(KEYS.readingState)
  } catch {
    // Ignore
  }
}

export function loadWorkspaceSession(): WorkspaceSessionState | null {
  try {
    const raw = localStorage.getItem(KEYS.workspaceSession)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<WorkspaceSessionState>
    if (!parsed || typeof parsed !== 'object' || !parsed.activeView) return null
    return {
      activeView: parsed.activeView,
      activeFolderId: typeof parsed.activeFolderId === 'string' ? parsed.activeFolderId : '',
      openTabDocIds: Array.isArray(parsed.openTabDocIds)
        ? parsed.openTabDocIds.filter((id): id is string => typeof id === 'string')
        : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    }
  } catch {
    return null
  }
}

export function saveWorkspaceSession(
  session: Omit<WorkspaceSessionState, 'updatedAt'>,
): void {
  saveJson<WorkspaceSessionState>(KEYS.workspaceSession, {
    ...session,
    updatedAt: new Date().toISOString(),
  })
}

export function clearWorkspaceSession(): void {
  try {
    localStorage.removeItem(KEYS.workspaceSession)
  } catch {
    // Ignore
  }
}

export function slugify(input: string): string {
  const ascii = input
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return ascii || `doc-${Date.now()}`
}

export function exportAnnotationsAsMarkdown(
  docTitle: string,
  fileName: string,
  annotations: DocumentAnnotation[],
): string {
  const sorted = [...annotations].sort((a, b) => a.pageNumber - b.pageNumber)
  const lines = [
    `# ${docTitle} — 注释汇总`,
    '',
    `> 源文件（只读未修改）：\`${fileName}\` · 共 ${sorted.length} 条注释`,
    '',
    '---',
    '',
  ]

  for (const ann of sorted) {
    const colorName = HIGHLIGHT_COLORS[ann.color]?.name ?? ann.color
    lines.push(`### 第 ${ann.pageNumber} 页 · [${colorName}]`)
    lines.push('')
    lines.push(`> ${ann.quote.replace(/\n+/g, '\n> ')}`)
    lines.push('')
    if (ann.comment.trim()) {
      lines.push(ann.comment.trim())
      lines.push('')
    }
  }
  return lines.join('\n')
}
