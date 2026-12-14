import * as pdfjsLib from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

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
  transform?: number[]
}

/**
 * Extracts text from a PDF page's native text layer while reconstructing clean line breaks and paragraphs.
 */
export async function extractNativeTextFromPage(
  pdf: LoadedPdf,
  pageNumber: number,
): Promise<string> {
  const page = await pdf.getPage(pageNumber)
  const textContent = await page.getTextContent()
  const items = textContent.items as TextItemLike[]

  const lines: string[] = []
  let currentLine = ''
  let lastY: number | null = null

  for (const item of items) {
    const str = item.str ?? ''
    const y = item.transform ? item.transform[5] : null

    if (lastY !== null && y !== null && Math.abs(y - lastY) > 5) {
      if (currentLine.trim()) lines.push(currentLine.trim())
      // Larger vertical gap -> paragraph break
      if (Math.abs(y - lastY) > 22) {
        lines.push('')
      }
      currentLine = str
    } else {
      if (currentLine && str && !currentLine.endsWith(' ') && !str.startsWith(' ')) {
        currentLine += ' ' + str
      } else {
        currentLine += str
      }
    }

    if (item.hasEOL) {
      if (currentLine.trim()) lines.push(currentLine.trim())
      currentLine = ''
      lastY = null
    } else if (y !== null) {
      lastY = y
    }
  }

  if (currentLine.trim()) {
    lines.push(currentLine.trim())
  }

  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
