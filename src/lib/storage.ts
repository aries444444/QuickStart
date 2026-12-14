import type { AppSettings, CourseFolder, DocumentAnnotation, HighlightColor } from '../types'

const KEYS = {
  settings: 'quickstart:settings:v3',
  annotations: 'quickstart:annotations:v1',
  folders: 'quickstart:folders:v1',
  docOverrides: 'quickstart:doc-overrides:v1',
}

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
  downloadDir: '',
  backendUrl: 'http://localhost:8000',
  preferBackend: true,
  translationProvider: 'free-google',
  targetLang: 'zh-CN',
  aiApiBaseUrl: 'https://api.openai.com/v1',
  aiApiKey: '',
  aiModel: 'gpt-4o-mini',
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
