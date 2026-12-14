import type { AppSettings, BackendHealth, DocumentAnnotation } from '../types'

function normalizeBase(url: string): string {
  return (url || 'http://localhost:8000').trim().replace(/\/+$/, '')
}

/**
 * Clean Frontend <-> Backend API Contract.
 * UI/UX owns this typed client interface; Codex owns the backend implementation under `server/`.
 */
export async function checkBackendHealth(backendUrl: string): Promise<BackendHealth> {
  const base = normalizeBase(backendUrl)
  const checkedAt = new Date().toISOString()
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 2200)
    const res = await fetch(`${base}/api/health`, { signal: controller.signal })
    clearTimeout(timer)

    if (!res.ok) {
      return { online: false, checkedAt, error: `HTTP ${res.status}` }
    }
    const data = await res.json()
    return {
      online: true,
      version: data.version || '1.0.0',
      capabilities: {
        documentParsing: Boolean(data.capabilities?.documentParsing ?? true),
        ocr: Boolean(data.capabilities?.ocr ?? true),
        translation: Boolean(data.capabilities?.translation ?? true),
        annotationsStorage: Boolean(data.capabilities?.annotationsStorage ?? true),
      },
      checkedAt,
    }
  } catch (err) {
    return {
      online: false,
      checkedAt,
      error: err instanceof Error ? err.message : '未连接到本地后端',
    }
  }
}

export interface IngestDocumentResponse {
  numPages: number
  pages: Array<{ pageNumber: number; text: string }>
  usedOcr: boolean
  method?: string
}

/**
 * Called automatically when importing a document if Codex's local backend is online.
 * Handles PDF (with automatic OCR for scanned pages), DOCX, PPTX, XLSX/CSV, EPUB, Images, MD/TXT.
 */
export async function ingestDocumentViaBackend(
  settings: AppSettings,
  file: File,
): Promise<IngestDocumentResponse> {
  const base = normalizeBase(settings.backendUrl)
  const form = new FormData()
  form.append('file', file)
  form.append('autoOcr', 'true')
  form.append('lang', settings.ocrLanguage)

  const res = await fetch(`${base}/api/documents/ingest`, {
    method: 'POST',
    body: form,
  })
  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText)
    throw new Error(`后端自动解析失败 (${res.status}): ${errText.slice(0, 180)}`)
  }
  return (await res.json()) as IngestDocumentResponse
}

export async function translateViaBackend(
  settings: AppSettings,
  text: string,
): Promise<{ translatedText: string; provider: string }> {
  const base = normalizeBase(settings.backendUrl)
  const res = await fetch(`${base}/api/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      targetLang: settings.targetLang,
      preserveMath: true,
    }),
  })
  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText)
    throw new Error(`后端翻译失败 (${res.status}): ${errText.slice(0, 180)}`)
  }
  const data = await res.json()
  return {
    translatedText: data.translatedText ?? '',
    provider: data.provider || '本地后端',
  }
}

/**
 * Non-destructive annotation persistence endpoint (never mutates source files).
 */
export async function fetchAnnotationsFromBackend(
  settings: AppSettings,
  docId: string,
): Promise<DocumentAnnotation[]> {
  const base = normalizeBase(settings.backendUrl)
  const res = await fetch(`${base}/api/annotations/${encodeURIComponent(docId)}`)
  if (!res.ok) return []
  const data = await res.json()
  return Array.isArray(data.annotations) ? (data.annotations as DocumentAnnotation[]) : []
}

export async function saveAnnotationsToBackend(
  settings: AppSettings,
  docId: string,
  annotations: DocumentAnnotation[],
): Promise<void> {
  const base = normalizeBase(settings.backendUrl)
  await fetch(`${base}/api/annotations/${encodeURIComponent(docId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ annotations }),
  })
}
