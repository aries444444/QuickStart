import type { AppSettings } from '../types'

interface DesktopBridge {
  isDesktop: boolean
  platform: string
  selectDownloadDir?: (currentDir?: string) => Promise<string | null>
  setDownloadDir?: (dir: string) => Promise<{ ok: boolean; dir: string }>
  openFolder?: (dir?: string) => Promise<{ ok: boolean; dir: string }>
  saveFile?: (payload: {
    dir?: string
    fileName: string
    content: string
    isBase64?: boolean
  }) => Promise<{ ok: boolean; savedPath: string }>
  convertOfficeToPdf?: (payload: {
    fileName: string
    base64Data: string
  }) => Promise<{ ok: boolean; pdfBase64?: string; engine?: string; error?: string }>
  renderHtmlToPdf?: (payload: {
    html: string
    landscape?: boolean
  }) => Promise<{ ok: boolean; pdfBase64?: string; engine?: string; error?: string }>
  ragStatus?: () => Promise<{ available: boolean; loaded: boolean; cachedVectors: number }>
  ragSearch?: (payload: {
    query: string
    chunks: Array<{ id: string; text: string }>
    topK?: number
  }) => Promise<{
    ok: boolean
    available: boolean
    results: Array<{ id: string; score: number }>
    cachedCount?: number
    embeddedCount?: number
    elapsedMs?: number
  }>
  mcpGetConfig?: () => Promise<{ servers: McpServerConfig[] }>
  mcpSaveConfig?: (config: { servers: McpServerConfig[] }) => Promise<{ servers: McpServerConfig[] }>
  mcpListTools?: () => Promise<
    Array<{
      serverId: string
      serverName: string
      name: string
      namespacedName: string
      description?: string
      inputSchema?: Record<string, unknown>
    }>
  >
  mcpCallTool?: (
    namespacedName: string,
    args: Record<string, unknown>,
  ) => Promise<{ ok: boolean; text: string; isError?: boolean }>
  mcpStatuses?: () => Promise<
    Array<{ id: string; name: string; connected: boolean; toolCount: number; error?: string }>
  >
  ttsSynthesize?: (payload: {
    text: string
    lang: string
    rate?: number
  }) => Promise<{ ok: boolean; audioBase64?: string; mimeType?: string; error?: string }>
  setTheme?: (theme: 'dark' | 'light') => Promise<{ ok: boolean }>
}

export interface McpServerConfig {
  id: string
  name: string
  transport: 'stdio' | 'http'
  command?: string
  args?: string[]
  env?: Record<string, string>
  url?: string
  headers?: Record<string, string>
  enabled: boolean
}

interface FsDirectoryHandleLike {
  name: string
  getFileHandle: (
    name: string,
    options?: { create?: boolean },
  ) => Promise<{
    createWritable: () => Promise<{
      write: (data: Blob | string) => Promise<void>
      close: () => Promise<void>
    }>
  }>
}

// Holds browser-selected directory handle during the current session (when running outside Electron)
let browserDirHandle: FsDirectoryHandleLike | null = null

export function getDesktopBridge(): DesktopBridge | null {
  const w = window as unknown as { quickstartDesktop?: DesktopBridge }
  return w.quickstartDesktop ?? null
}

export async function syncDownloadDirToDesktop(dir: string): Promise<void> {
  const bridge = getDesktopBridge()
  if (bridge?.setDownloadDir) {
    await bridge.setDownloadDir(dir)
  }
}

export async function pickDownloadFolder(currentDir?: string): Promise<string | null> {
  const bridge = getDesktopBridge()
  if (bridge?.selectDownloadDir) {
    return bridge.selectDownloadDir(currentDir)
  }

  // Browser File System Access API fallback (Chrome / Edge)
  const w = window as unknown as {
    showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FsDirectoryHandleLike>
  }
  if (w.showDirectoryPicker) {
    try {
      const handle = await w.showDirectoryPicker({ mode: 'readwrite' })
      browserDirHandle = handle
      return handle.name
    } catch {
      return null
    }
  }

  return null
}

export async function openDownloadFolder(dir?: string): Promise<boolean> {
  const bridge = getDesktopBridge()
  if (bridge?.openFolder) {
    await bridge.openFolder(dir)
    return true
  }
  return false
}

export async function saveExportFile(options: {
  fileName: string
  content: string
  mimeType: string
  isBase64?: boolean
  settings: AppSettings
}): Promise<{ savedPath?: string; usedCustomDir: boolean }> {
  const { fileName, content, mimeType, isBase64, settings } = options
  const safeName = fileName.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')

  // 1. Desktop app (QuickStart.exe): write directly into configured downloadDir (or system Downloads)
  const bridge = getDesktopBridge()
  if (bridge?.saveFile) {
    const res = await bridge.saveFile({
      dir: settings.downloadDir || undefined,
      fileName: safeName,
      content,
      isBase64,
    })
    return { savedPath: res.savedPath, usedCustomDir: Boolean(settings.downloadDir) }
  }

  // 2. Browser with File System Access API directory handle chosen in Settings
  if (browserDirHandle) {
    try {
      const fileHandle = await browserDirHandle.getFileHandle(safeName, { create: true })
      const writable = await fileHandle.createWritable()
      if (isBase64) {
        const res = await fetch(content)
        const blob = await res.blob()
        await writable.write(blob)
      } else {
        await writable.write(new Blob([content], { type: mimeType }))
      }
      await writable.close()
      return { savedPath: `${browserDirHandle.name}/${safeName}`, usedCustomDir: true }
    } catch {
      // Fallback to browser download below
    }
  }

  // 3. Standard browser download fallback
  if (isBase64) {
    const a = document.createElement('a')
    a.href = content
    a.download = safeName
    a.click()
  } else {
    const blob = new Blob([content], { type: mimeType })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = safeName
    a.click()
    URL.revokeObjectURL(url)
  }
  return { usedCustomDir: false }
}
