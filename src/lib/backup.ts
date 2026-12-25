import {
  getMemoryStorageStats,
  loadLearnerMemories,
  replaceAllLearnerMemories,
  type LearnerMemoryItem,
} from './learnerMemory'
import { loadAllNoteSketches, syncNoteSketchesToDb } from './localDb'
import {
  loadAnnotationsMap,
  loadCourseNotes,
  loadDocOverrides,
  loadFolders,
  loadReadingStateMap,
  loadSettings,
  loadWorkspaceSession,
  saveAnnotationsMap,
  saveCourseNotes,
  saveDocOverrides,
  saveFolders,
  saveReadingStateMap,
  saveSettings,
  saveWorkspaceSession,
  type DocOverride,
} from './storage'
import type {
  AppSettings,
  CourseFolder,
  CourseNote,
  DocumentAnnotation,
  DocumentReadingState,
  WorkspaceSessionState,
} from '../types'

export interface WorkspaceBackupPayload {
  schema: 'quickstart-backup'
  version: 1
  exportedAt: string
  folders: CourseFolder[]
  courseNotes: CourseNote[]
  annotationsMap: Record<string, DocumentAnnotation[]>
  docOverrides: Record<string, DocOverride>
  readingState: Record<string, DocumentReadingState>
  workspaceSession: WorkspaceSessionState | null
  learnerMemories: LearnerMemoryItem[]
  /** Settings snapshot with API key stripped for safe offline portability */
  settings: Partial<AppSettings>
}

export interface BackupImportSummary {
  folders: number
  notes: number
  annotations: number
  memories: number
}

export async function createWorkspaceBackup(
  liveNotes?: CourseNote[],
): Promise<WorkspaceBackupPayload> {
  const folders = loadFolders() ?? []
  const sketches = await loadAllNoteSketches()
  const baseNotes = liveNotes ?? loadCourseNotes(folders)
  const courseNotes: CourseNote[] = baseNotes.map((n) => ({
    ...n,
    sketchDataUrl: n.sketchDataUrl || sketches[n.id] || undefined,
  }))
  const currentSettings = loadSettings()
  const { aiApiKey: _redacted, ...portableSettings } = currentSettings
  void _redacted

  return {
    schema: 'quickstart-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    folders,
    courseNotes,
    annotationsMap: loadAnnotationsMap(),
    docOverrides: loadDocOverrides(),
    readingState: loadReadingStateMap(),
    workspaceSession: loadWorkspaceSession(),
    learnerMemories: loadLearnerMemories(),
    settings: portableSettings,
  }
}

export function parseWorkspaceBackup(rawJson: string): WorkspaceBackupPayload {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    throw new Error('备份文件不是有效的 JSON 格式')
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件格式不正确')
  }
  const obj = parsed as Partial<WorkspaceBackupPayload>
  if (obj.schema !== 'quickstart-backup' || obj.version !== 1) {
    throw new Error('不支持的备份文件版本')
  }
  if (!Array.isArray(obj.folders) || !Array.isArray(obj.courseNotes)) {
    throw new Error('备份文件缺少课程或笔记数据')
  }
  return {
    schema: 'quickstart-backup',
    version: 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    folders: obj.folders,
    courseNotes: obj.courseNotes,
    annotationsMap:
      obj.annotationsMap && typeof obj.annotationsMap === 'object' ? obj.annotationsMap : {},
    docOverrides:
      obj.docOverrides && typeof obj.docOverrides === 'object' ? obj.docOverrides : {},
    readingState:
      obj.readingState && typeof obj.readingState === 'object' ? obj.readingState : {},
    workspaceSession: obj.workspaceSession ?? null,
    learnerMemories: Array.isArray(obj.learnerMemories) ? obj.learnerMemories : [],
    settings: obj.settings && typeof obj.settings === 'object' ? obj.settings : {},
  }
}

export async function applyWorkspaceBackup(
  backup: WorkspaceBackupPayload,
): Promise<BackupImportSummary> {
  saveFolders(backup.folders)
  saveCourseNotes(backup.courseNotes)
  await syncNoteSketchesToDb(backup.courseNotes)
  saveAnnotationsMap(backup.annotationsMap)
  saveDocOverrides(backup.docOverrides)
  saveReadingStateMap(backup.readingState)
  if (backup.workspaceSession) {
    saveWorkspaceSession({
      activeView: backup.workspaceSession.activeView,
      activeFolderId: backup.workspaceSession.activeFolderId,
      openTabDocIds: backup.workspaceSession.openTabDocIds,
    })
  }
  replaceAllLearnerMemories(backup.learnerMemories)

  // Preserve the current machine's API key while restoring preferences
  const existingSettings = loadSettings()
  saveSettings({
    ...existingSettings,
    ...backup.settings,
    aiApiKey: existingSettings.aiApiKey,
  })

  const totalAnnotations = Object.values(backup.annotationsMap).reduce(
    (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
    0,
  )
  return {
    folders: backup.folders.length,
    notes: backup.courseNotes.length,
    annotations: totalAnnotations,
    memories: backup.learnerMemories.length,
  }
}

export function measureStorageOverview(): {
  localStorageBytes: number
  memoryBytes: number
  memoryItems: number
  memorySavedPercent: number
} {
  let localStorageBytes = 0
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key) continue
      const val = localStorage.getItem(key) ?? ''
      localStorageBytes += (key.length + val.length) * 2
    }
  } catch {
    // Ignore
  }
  const mem = getMemoryStorageStats()
  return {
    localStorageBytes,
    memoryBytes: mem.encodedBytes,
    memoryItems: mem.totalItems,
    memorySavedPercent: mem.savedPercent,
  }
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}
