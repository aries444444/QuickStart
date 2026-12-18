import * as pdfjsLib from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { reconstructLineWithScripts, type BoxToken } from './scriptGeometry'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export type LoadedPdf = PDFDocumentProxy

export async function loadPdfFromUrl(url: string): Promise<LoadedPdf> {
  const loadingTask = pdfjsLib.getDocument({
    url,
    cMapPacked: true,
  })
  return loadingTask.promise
}

export async function loadPdfFromFile(file: File): Promise<LoadedPdf> {
  const buffer = await file.arrayBuffer()
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    cMapPacked: true,
  })
  return loadingTask.promise
}

export async function renderPdfPageToCanvas(
  pdf: LoadedPdf,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale = 1.5,
): Promise<{ width: number; height: number }> {
  const page = await pdf.getPage(pageNumber)
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const viewport = page.getViewport({ scale })
  const renderViewport = page.getViewport({ scale: scale * dpr })

  canvas.width = Math.floor(renderViewport.width)
  canvas.height = Math.floor(renderViewport.height)
  canvas.style.width = `${Math.floor(viewport.width)}px`
  canvas.style.height = `${Math.floor(viewport.height)}px`

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Unable to obtain 2D canvas context')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  await page.render({
    canvasContext: ctx,
    viewport: renderViewport,
    canvas,
  }).promise

  return { width: viewport.width, height: viewport.height }
}

/**
 * Renders the invisible selectable PDF text layer aligned pixel-for-pixel over the PDF canvas,
 * enabling smooth cursor text selection & hover/highlight translation directly on PDF pages.
 */
export async function renderPdfTextLayer(
  pdf: LoadedPdf,
  pageNumber: number,
  container: HTMLDivElement,
  scale = 1.0,
): Promise<{ cancel: () => void; hasText: boolean }> {
  const page = await pdf.getPage(pageNumber)
  const viewport = page.getViewport({ scale })
  const textContent = await page.getTextContent()

  container.innerHTML = ''
  container.style.width = `${Math.floor(viewport.width)}px`
  container.style.height = `${Math.floor(viewport.height)}px`
  container.style.setProperty('--total-scale-factor', String(scale))

  const textLayer = new pdfjsLib.TextLayer({
    textContentSource: textContent,
    container,
    viewport,
  })

  await textLayer.render()

  return {
    cancel: () => textLayer.cancel(),
    hasText: textContent.items.length > 0,
  }
}

/**
 * Renders a PDF page onto an offscreen canvas at high DPI for accurate OCR.
 */
export async function renderPdfPageOffscreen(
  pdf: LoadedPdf,
  pageNumber: number,
  scale = 2.2,
): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(pageNumber)
  const viewport = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Unable to create offscreen canvas')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  await page.render({
    canvasContext: ctx,
    viewport,
    canvas,
  }).promise

  return canvas
}

interface TextItemLike {
  str?: string
  hasEOL?: boolean
  width?: number
  height?: number
  transform?: number[]
}

/**
 * Extracts text from a PDF page's native text layer while preserving superscripts,
 * subscripts, and clean paragraph breaks using 2D bounding-box geometry.
 */
export async function extractNativeTextFromPage(
  pdf: LoadedPdf,
  pageNumber: number,
): Promise<string> {
  const page = await pdf.getPage(pageNumber)
  const viewport = page.getViewport({ scale: 1.0 })
  const textContent = await page.getTextContent()
  const items = textContent.items as TextItemLike[]

  const tokens: BoxToken[] = []
  for (const item of items) {
    const str = item.str ?? ''
    if (!str.trim() || !item.transform) continue
    const [, , , d, tx, ty] = item.transform
    const fontSize = Math.abs(d) || Math.abs(item.height ?? 11) || 11
    const w = Math.max(item.width ?? str.length * fontSize * 0.5, 1)
    const yBottom = viewport.height - ty
    const yTop = yBottom - fontSize
    tokens.push({
      text: str,
      x0: tx,
      y0: yTop,
      x1: tx + w,
      y1: yBottom,
      fontSize,
    })
  }

  if (!tokens.length) return ''

  // Group into visual lines (allowing vertical tolerance for superscripts & subscripts)
  const visualLines: BoxToken[][] = []
  for (const tok of tokens) {
    const tokH = Math.max(tok.y1 - tok.y0, 1)
    const tokMid = (tok.y0 + tok.y1) / 2
    let matched: BoxToken[] | null = null
    for (const line of visualLines) {
      const top = Math.min(...line.map((t) => t.y0))
      const bottom = Math.max(...line.map((t) => t.y1))
      const span = Math.max(bottom - top, tokH)
      if (tokMid >= top - span * 0.45 && tokMid <= bottom + span * 0.45) {
        matched = line
        break
      }
    }
    if (matched) matched.push(tok)
    else visualLines.push([tok])
  }

  visualLines.sort((a, b) => Math.min(...a.map((t) => t.y0)) - Math.min(...b.map((t) => t.y0)))

  const out: string[] = []
  let prevBottom: number | null = null
  for (const line of visualLines) {
    line.sort((a, b) => a.x0 - b.x0)
    const top = Math.min(...line.map((t) => t.y0))
    const bottom = Math.max(...line.map((t) => t.y1))
    const refH = Math.max(...line.map((t) => t.y1 - t.y0), 10)
    for (let i = 1; i < line.length; i++) {
      const gap = line[i].x0 - line[i - 1].x1
      line[i].spaceBefore =
        gap > refH * 0.22 || line[i - 1].text.endsWith(' ') || line[i].text.startsWith(' ')
    }
    const text = reconstructLineWithScripts(line)
    if (!text) continue
    if (prevBottom !== null && top - prevBottom > refH * 1.15) {
      out.push('')
    }
    out.push(text)
    prevBottom = bottom
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
