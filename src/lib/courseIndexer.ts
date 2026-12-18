/**
 * Silent Background Full-Course PDF Text Indexer.
 *
 * Extracts native text (preserving 2D superscripts/subscripts via extractNativeTextFromPage)
 * from unindexed PDF documents in the active course folder at low priority so that
 * even unopened PDFs are immediately searchable by Hybrid RAG and Agent tools.
 */

import { extractNativeTextFromPage, loadPdfFromFile, loadPdfFromUrl } from './pdf'
import type { DocumentItem } from '../types'

const MAX_PAGES_PER_DOC_BG = 120
const activeIndexingDocIds = new Set<string>()
const completedDocIds = new Set<string>()

export async function indexPdfDocumentSilently(
  doc: DocumentItem,
  localFile?: File,
  onExtracted?: (docId: string, extractedPages: Record<number, string>) => void,
): Promise<Record<number, string> | null> {
  if (doc.kind !== 'pdf') return null
  if (activeIndexingDocIds.has(doc.id) || completedDocIds.has(doc.id)) return null
  if (doc.extractedPages && Object.keys(doc.extractedPages).length >= 3) {
    completedDocIds.add(doc.id)
    return doc.extractedPages
  }

  activeIndexingDocIds.add(doc.id)
  try {
    const url = doc.objectUrl || doc.url
    if (!localFile && !url) return null

    const pdf = localFile ? await loadPdfFromFile(localFile) : await loadPdfFromUrl(url)
    const total = Math.min(pdf.numPages, MAX_PAGES_PER_DOC_BG)
    const extracted: Record<number, string> = { ...(doc.extractedPages ?? {}) }
    let addedPages = 0

    for (let p = 1; p <= total; p++) {
      if (extracted[p] && extracted[p].trim().length >= 20) continue
      try {
        const text = await extractNativeTextFromPage(pdf, p)
        if (text && text.trim().length >= 12) {
          extracted[p] = text
          addedPages += 1
        }
      } catch {
        // Skip unreadable page without failing the whole document
      }
      // Yield to main thread every 4 pages so reading/scrolling stays 60fps
      if (p % 4 === 0) {
        await new Promise((r) => setTimeout(r, 12))
      }
    }

    await (pdf as { cleanup?: () => Promise<void> }).cleanup?.().catch(() => undefined)
    completedDocIds.add(doc.id)

    if (addedPages > 0) {
      onExtracted?.(doc.id, extracted)
    }
    return extracted
  } catch {
    return null
  } finally {
    activeIndexingDocIds.delete(doc.id)
  }
}

/**
 * Queues silent background extraction for all unindexed PDFs in a course folder (sequentially, low priority).
 */
export async function indexCourseFolderSilently(params: {
  folderId: string
  documents: DocumentItem[]
  localFileMap: Record<string, File>
  onDocExtracted: (docId: string, extractedPages: Record<number, string>) => void
  signal?: AbortSignal
}): Promise<number> {
  const { folderId, documents, localFileMap, onDocExtracted, signal } = params
  if (!folderId) return 0

  const targets = documents.filter(
    (d) =>
      d.folderId === folderId &&
      d.kind === 'pdf' &&
      !completedDocIds.has(d.id) &&
      !activeIndexingDocIds.has(d.id) &&
      (!d.extractedPages || Object.keys(d.extractedPages).length < 3),
  )

  let indexedDocs = 0
  for (const doc of targets) {
    if (signal?.aborted) break
    const res = await indexPdfDocumentSilently(doc, localFileMap[doc.id], onDocExtracted)
    if (res && Object.keys(res).length > 0) indexedDocs += 1
    // Gentle pause between docs
    await new Promise((r) => setTimeout(r, 80))
  }
  return indexedDocs
}
