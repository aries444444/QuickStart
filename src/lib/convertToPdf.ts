import type { AppSettings, DocumentKind } from '../types'
import { getDesktopBridge, saveExportFile } from './export'
import { renderMarkdownWithMath } from './markdownMath'

export interface ConversionResult {
  pdfFile?: File
  fallbackText?: string
  engine: string
  note?: string
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

function base64ToPdfFile(base64: string, pdfFileName: string): File {
  const clean = base64.replace(/^data:[^;]+;base64,/, '')
  const binary = atob(clean)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new File([bytes], pdfFileName, { type: 'application/pdf' })
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Collect loaded KaTeX stylesheet link/rules so hidden print windows render math cleanly */
function getInlineStyleLinkHtml(): string {
  const links: string[] = []
  try {
    for (const el of Array.from(document.querySelectorAll('link[rel="stylesheet"]'))) {
      const href = (el as HTMLLinkElement).href
      if (href) links.push(`<link rel="stylesheet" href="${href}" />`)
    }
    for (const el of Array.from(document.querySelectorAll('style'))) {
      const css = el.textContent || ''
      if (css.includes('.katex')) {
        links.push(`<style>${css}</style>`)
      }
    }
  } catch {
    // Ignore stylesheet inspection issues
  }
  return links.join('\n')
}

function buildPrintableHtml(title: string, bodyHtml: string, landscape = false): string {
  const styles = getInlineStyleLinkHtml()
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  ${styles}
  <style>
    @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #ffffff !important;
      color: #18181b !important;
      font-family: "Inter", "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
      font-size: 13px;
      line-height: 1.75;
    }
    h1 { font-size: 20px; font-weight: 700; margin: 0 0 12px; padding-bottom: 8px; border-bottom: 1px solid #e4e4e7; color: #09090b; }
    h2 { font-size: 16px; font-weight: 700; margin: 18px 0 8px; color: #18181b; }
    h3 { font-size: 14px; font-weight: 600; margin: 14px 0 6px; color: #27272a; }
    p { margin: 0 0 8px; }
    ul, ol { margin: 0 0 10px; padding-left: 22px; }
    li { margin-bottom: 4px; }
    blockquote { border-left: 3px solid #2563eb; background: #f8fafc; margin: 10px 0; padding: 6px 12px; color: #3f3f46; }
    code { background: #f4f4f5; padding: 1px 4px; border-radius: 4px; font-family: "JetBrains Mono", Consolas, monospace; font-size: 12px; color: #18181b; }
    pre { background: #f4f4f5; padding: 10px 12px; border-radius: 8px; overflow-x: auto; border: 1px solid #e4e4e7; }
    pre code { background: transparent; padding: 0; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 12px; }
    th, td { border: 1px solid #d4d4d8; padding: 6px 8px; text-align: left; }
    th { background: #f4f4f5; font-weight: 600; }
    .slide-card {
      page-break-after: always;
      border: 1px solid #e4e4e7;
      border-radius: 10px;
      padding: 20px 24px;
      margin-bottom: 16px;
      min-height: 440px;
    }
    .slide-card:last-child { page-break-after: auto; }
    .slide-num { font-size: 11px; color: #71717a; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 10px; }
    .katex { color: #09090b !important; }
  </style>
</head>
<body>
  ${bodyHtml}
</body>
</html>`
}

/** Convert an image File (PNG/JPG/WEBP/BMP) into a crisp single-page PDF using pdf-lib (lazy-loaded) */
export async function convertImageToPdf(file: File): Promise<ConversionResult> {
  const { PDFDocument } = await import('pdf-lib')
  const pdfDoc = await PDFDocument.create()
  const lower = file.name.toLowerCase()
  let imgBytes: Uint8Array
  let isJpg = false

  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
    imgBytes = new Uint8Array(await file.arrayBuffer())
    isJpg = true
  } else if (lower.endsWith('.png')) {
    imgBytes = new Uint8Array(await file.arrayBuffer())
  } else {
    // Convert WEBP / BMP via offscreen canvas to PNG
    const url = URL.createObjectURL(file)
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image()
        el.onload = () => resolve(el)
        el.onerror = () => reject(new Error('图片加载失败'))
        el.src = url
      })
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth || 1200
      canvas.height = img.naturalHeight || 800
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0)
      const dataUrl = canvas.toDataURL('image/png')
      const b64 = dataUrl.replace(/^data:image\/png;base64,/, '')
      const bin = atob(b64)
      imgBytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) imgBytes[i] = bin.charCodeAt(i)
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  const embedded = isJpg ? await pdfDoc.embedJpg(imgBytes) : await pdfDoc.embedPng(imgBytes)
  const { width, height } = embedded.scale(1)
  // Normalize large images to comfortable PDF points while preserving aspect ratio
  const maxDim = 900
  const ratio = Math.min(1, maxDim / Math.max(width, height))
  const pageW = Math.max(200, width * ratio)
  const pageH = Math.max(200, height * ratio)
  const page = pdfDoc.addPage([pageW, pageH])
  page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH })

  const savedBytes = await pdfDoc.save()
  const pdfName = `${file.name.replace(/\.[^.]+$/, '')}.pdf`
  const pdfFile = new File([new Uint8Array(savedBytes)], pdfName, { type: 'application/pdf' })
  return { pdfFile, engine: '内置图片转 PDF' }
}

/** Extract clean slide text from .pptx via JSZip (lazy-loaded fallback) */
async function extractPptxSlides(file: File): Promise<Array<{ index: number; lines: string[] }>> {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const slideEntries = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0)
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0)
      return na - nb
    })

  const parser = new DOMParser()
  const slides: Array<{ index: number; lines: string[] }> = []

  for (let i = 0; i < slideEntries.length; i++) {
    const xml = await zip.files[slideEntries[i]].async('string')
    const doc = parser.parseFromString(xml, 'application/xml')
    const paragraphs = Array.from(doc.getElementsByTagName('a:p'))
    const lines: string[] = []
    for (const p of paragraphs) {
      const runs = Array.from(p.getElementsByTagName('a:t'))
        .map((t) => t.textContent || '')
        .join('')
        .trim()
      if (runs) lines.push(runs)
    }
    slides.push({ index: i + 1, lines })
  }
  return slides
}

/** Extract paragraphs from .docx via JSZip (lazy-loaded fallback) */
async function extractDocxParagraphs(file: File): Promise<string[]> {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const docXmlFile = zip.files['word/document.xml']
  if (!docXmlFile) return []
  const xml = await docXmlFile.async('string')
  const parser = new DOMParser()
  const doc = parser.parseFromString(xml, 'application/xml')
  const paragraphs = Array.from(doc.getElementsByTagName('w:p'))
  const out: string[] = []
  for (const p of paragraphs) {
    const text = Array.from(p.getElementsByTagName('w:t'))
      .map((t) => t.textContent || '')
      .join('')
      .trim()
    if (text) out.push(text)
  }
  return out
}

/** Convert Office (.ppt/.pptx/.doc/.docx/.xls/.xlsx) to PDF via native Office/LibreOffice or JS fallback */
export async function convertOfficeToPdf(
  file: File,
  kind: DocumentKind,
): Promise<ConversionResult> {
  const bridge = getDesktopBridge()
  const pdfName = `${file.name.replace(/\.[^.]+$/, '')}.pdf`

  // 1. Desktop primary: Silent Microsoft Office COM / LibreOffice headless (100% original layout!)
  if (bridge?.convertOfficeToPdf) {
    const b64 = arrayBufferToBase64(await file.arrayBuffer())
    const res = await bridge.convertOfficeToPdf({ fileName: file.name, base64Data: b64 })
    if (res.ok && res.pdfBase64) {
      return {
        pdfFile: base64ToPdfFile(res.pdfBase64, pdfName),
        engine: res.engine || '本机 Office',
      }
    }
  }

  // 2. Built-in JS XML extraction fallback for .pptx / .docx (works even without Office installed!)
  const lower = file.name.toLowerCase()
  const title = file.name.replace(/\.[^.]+$/, '')

  if (lower.endsWith('.pptx')) {
    const slides = await extractPptxSlides(file)
    if (slides.length > 0) {
      const mdLines = slides.map(
        (s) =>
          `## Slide ${s.index}\n\n${s.lines.length ? s.lines.map((l) => `- ${l}`).join('\n') : '（本页为图形/空白幻灯片）'}`,
      )
      const fallbackText = `# ${title}\n\n${mdLines.join('\n\n---\n\n')}`
      if (bridge?.renderHtmlToPdf) {
        const bodyHtml = slides
          .map(
            (s) =>
              `<section class="slide-card"><div class="slide-num">Slide ${s.index} / ${slides.length}</div>${
                s.lines.length
                  ? `<h2>${escapeHtml(s.lines[0])}</h2>${s.lines
                      .slice(1)
                      .map((l) => `<p>${escapeHtml(l)}</p>`)
                      .join('')}`
                  : '<p style="color:#71717a">（本页无内嵌文字）</p>'
              }</section>`,
          )
          .join('')
        const html = buildPrintableHtml(title, bodyHtml, true)
        const rendered = await bridge.renderHtmlToPdf({ html, landscape: true })
        if (rendered.ok && rendered.pdfBase64) {
          return {
            pdfFile: base64ToPdfFile(rendered.pdfBase64, pdfName),
            fallbackText,
            engine: '内置 PPTX 轻量解析',
            note: '未检测到 Office/LibreOffice，已自动转为文本版 PDF',
          }
        }
      }
      return {
        fallbackText,
        engine: '内置 PPTX 文本提取',
        note: '网页端已提取幻灯片内容；桌面端安装 Office 或 LibreOffice 可保留 100% 原版排版',
      }
    }
  }

  if (lower.endsWith('.docx')) {
    const paragraphs = await extractDocxParagraphs(file)
    if (paragraphs.length > 0) {
      const fallbackText = `# ${title}\n\n${paragraphs.join('\n\n')}`
      if (bridge?.renderHtmlToPdf) {
        const bodyHtml = `<h1>${escapeHtml(title)}</h1>${paragraphs
          .map((p) => `<p>${escapeHtml(p)}</p>`)
          .join('')}`
        const html = buildPrintableHtml(title, bodyHtml, false)
        const rendered = await bridge.renderHtmlToPdf({ html, landscape: false })
        if (rendered.ok && rendered.pdfBase64) {
          return {
            pdfFile: base64ToPdfFile(rendered.pdfBase64, pdfName),
            fallbackText,
            engine: '内置 DOCX 轻量解析',
            note: '未检测到 Office/LibreOffice，已自动转为文本版 PDF',
          }
        }
      }
      return {
        fallbackText,
        engine: '内置 DOCX 文本提取',
        note: '网页端已提取 Word 文档正文；桌面端安装 Office 或 LibreOffice 可保留 100% 原版排版',
      }
    }
  }

  throw new Error(
    `当前环境暂无法直接转换 ${kind.toUpperCase()} 格式（请使用桌面端并安装 Microsoft Office 或 LibreOffice）`,
  )
}

/** Convert Markdown / TXT (with rendered KaTeX LaTeX formulas!) into a publication-grade PDF */
export async function convertMarkdownToPdf(
  title: string,
  markdown: string,
): Promise<ConversionResult> {
  const bridge = getDesktopBridge()
  const renderedBody = `<h1>${escapeHtml(title)}</h1>${renderMarkdownWithMath(markdown)}`
  const html = buildPrintableHtml(title, renderedBody, false)

  if (bridge?.renderHtmlToPdf) {
    const res = await bridge.renderHtmlToPdf({ html, landscape: false })
    if (res.ok && res.pdfBase64) {
      const pdfFile = base64ToPdfFile(res.pdfBase64, `${title}.pdf`)
      return { pdfFile, engine: '内置 LaTeX/Markdown 渲染' }
    }
    throw new Error(res.error || 'PDF 渲染失败')
  }

  // Pure web browser fallback: open a clean print-to-PDF window with rendered KaTeX formulas
  const printWin = window.open('', '_blank', 'width=900,height=1000')
  if (printWin) {
    printWin.document.open()
    printWin.document.write(html)
    printWin.document.close()
    setTimeout(() => {
      printWin.focus()
      printWin.print()
    }, 350)
    return { engine: '浏览器打印导出 PDF' }
  }

  throw new Error('浏览器拦截了打印窗口，请允许弹窗或使用 QuickStart 桌面端直接导出 PDF')
}

/** Convert any supported non-PDF DocumentItem's File into PDF */
export async function convertDocumentFileToPdf(
  file: File,
  kind: DocumentKind,
): Promise<ConversionResult> {
  if (kind === 'image') return convertImageToPdf(file)
  if (kind === 'pptx' || kind === 'docx' || kind === 'xlsx') {
    return convertOfficeToPdf(file, kind)
  }
  if (kind === 'markdown' || kind === 'text') {
    const text = await file.text()
    const title = file.name.replace(/\.[^.]+$/, '')
    return convertMarkdownToPdf(title, text)
  }
  throw new Error('该格式暂不支持自动转为 PDF')
}

/** Export a CourseNote directly as a publication-grade PDF into configured downloadDir */
export async function exportNoteAsPdf(
  title: string,
  markdown: string,
  settings: AppSettings,
): Promise<{ savedPath?: string; engine: string }> {
  const res = await convertMarkdownToPdf(title, markdown)
  if (res.pdfFile) {
    const b64 = arrayBufferToBase64(await res.pdfFile.arrayBuffer())
    const saved = await saveExportFile({
      fileName: `${title}.pdf`,
      content: `data:application/pdf;base64,${b64}`,
      mimeType: 'application/pdf',
      isBase64: true,
      settings,
    })
    return { savedPath: saved.savedPath, engine: res.engine }
  }
  return { engine: res.engine }
}
