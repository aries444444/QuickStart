import { ingestDocumentViaBackend } from '../api/client'
import { runTesseractOcr } from '../lib/ocr'
import type { AppSettings, BackendHealth, DocumentItem } from '../types'

export interface AutoIngestResult {
  ingestStatus: DocumentItem['ingestStatus']
  ingestMessage?: string
  rawText?: string
  extractedPages?: Record<number, string>
}

/**
 * Automatic ingestion & OCR pipeline invoked on document import.
 * No manual OCR buttons required in the UI.
 */
export async function runAutoIngestOnImport(
  doc: DocumentItem,
  file: File,
  settings: AppSettings,
  backendHealth: BackendHealth,
  onStatus?: (message: string) => void,
): Promise<AutoIngestResult> {
  // 1. If local backend (built by Codex) is online, delegate universal parsing + auto-OCR to it
  if (
    backendHealth.online &&
    backendHealth.capabilities?.documentParsing &&
    settings.preferBackend
  ) {
    onStatus?.(`正在自动解析 ${file.name}...`)
    try {
      const res = await ingestDocumentViaBackend(settings, file)
      const pagesMap: Record<number, string> = {}
      for (const p of res.pages) {
        pagesMap[p.pageNumber] = p.text
      }
      return {
        ingestStatus: 'ready',
        ingestMessage: res.usedOcr ? '已自动解析并完成 OCR' : '已自动解析完成',
        extractedPages: pagesMap,
      }
    } catch (err) {
      // Fallback gracefully for browser-capable formats
      if (!['pdf', 'image', 'markdown', 'text'].includes(doc.kind)) {
        return {
          ingestStatus: 'needs-backend',
          ingestMessage: err instanceof Error ? err.message : '后端解析失败',
        }
      }
    }
  }

  // 2. Browser-side automatic handling when backend is offline
  if (doc.kind === 'markdown' || doc.kind === 'text') {
    const rawText = await file.text()
    return {
      ingestStatus: 'ready',
      ingestMessage: '文本已加载',
      rawText,
      extractedPages: { 1: rawText },
    }
  }

  if (doc.kind === 'image') {
    onStatus?.(`正在后台自动 OCR 识别图片 ${file.name}...`)
    try {
      const ocrText = await runTesseractOcr(file, settings.ocrLanguage, (p) => {
        onStatus?.(`图片自动 OCR (${p.progress}%)...`)
      })
      return {
        ingestStatus: 'ready',
        ingestMessage: '图片自动 OCR 已完成',
        extractedPages: { 1: ocrText },
      }
    } catch {
      return {
        ingestStatus: 'ready',
        ingestMessage: '图片已导入',
      }
    }
  }

  if (doc.kind === 'pdf') {
    // PDF text layer is parsed lazily per page; scanned pages auto-OCR on render
    return {
      ingestStatus: 'ready',
      ingestMessage: 'PDF 已就绪（扫描页自动 OCR）',
    }
  }

  // Office / EPUB requires Codex local backend
  return {
    ingestStatus: 'needs-backend',
    ingestMessage: '等待本地后端解析',
  }
}
