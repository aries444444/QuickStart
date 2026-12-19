import type { AppSettings, OcrLanguage } from '../types'
import { llmFetch, normalizeLlmBaseUrl, safeJsonStringify } from './llmFetch'
import { reconstructLineWithScripts, type BoxToken } from './scriptGeometry'

export interface OcrProgress {
  status: string
  progress: number
}

/**
 * Upscale small/low-DPI canvas or image crops (2x-3x) with clean white margin and gentle
 * contrast enhancement so tiny math subscripts/superscripts (`v₁`, `x²`, `λᵢ`) are crisp for OCR.
 */
function preprocessForMathOcr(
  source: HTMLCanvasElement | HTMLImageElement | File | Blob | string,
): HTMLCanvasElement | HTMLImageElement | File | Blob | string {
  if (typeof document === 'undefined') return source

  let srcW = 0
  let srcH = 0
  if (source instanceof HTMLCanvasElement) {
    srcW = source.width
    srcH = source.height
  } else if (source instanceof HTMLImageElement && source.naturalWidth > 0) {
    srcW = source.naturalWidth
    srcH = source.naturalHeight
  } else {
    return source
  }

  if (srcW < 4 || srcH < 4) return source

  // Upscale small region crops so small sub/superscript glyphs have >= 24px height
  const maxDim = Math.max(srcW, srcH)
  const scale = maxDim < 650 ? 3 : maxDim < 1200 ? 2 : 1
  const pad = 16 * scale
  const out = document.createElement('canvas')
  out.width = Math.min(2800, Math.round(srcW * scale) + pad * 2)
  out.height = Math.min(2800, Math.round(srcH * scale) + pad * 2)
  const ctx = out.getContext('2d')
  if (!ctx) return source

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, pad, pad, out.width - pad * 2, out.height - pad * 2)

  // Light grayscale contrast stretch to sharpen faint math subscripts without destroying thin strokes
  try {
    const imgData = ctx.getImageData(0, 0, out.width, out.height)
    const data = imgData.data
    let minL = 255
    let maxL = 0
    for (let i = 0; i < data.length; i += 4) {
      const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
      if (l < minL) minL = l
      if (l > maxL) maxL = l
    }
    const span = maxL - minL
    if (span > 25 && span < 235) {
      const inv = 255 / span
      for (let i = 0; i < data.length; i += 4) {
        const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
        const stretched = Math.max(0, Math.min(255, Math.round((l - minL) * inv)))
        data[i] = stretched
        data[i + 1] = stretched
        data[i + 2] = stretched
      }
      ctx.putImageData(imgData, 0, 0)
    }
  } catch {
    // Ignore tainted-canvas security errors on cross-origin images
  }

  return out
}

interface TesseractSymbolLike {
  text?: string
  bbox?: { x0: number; y0: number; x1: number; y1: number }
  is_superscript?: boolean
  is_subscript?: boolean
}

interface TesseractWordLike {
  text?: string
  bbox?: { x0: number; y0: number; x1: number; y1: number }
  symbols?: TesseractSymbolLike[]
}

interface TesseractLineLike {
  text?: string
  words?: TesseractWordLike[]
}

interface TesseractBlockLike {
  paragraphs?: Array<{
    lines?: TesseractLineLike[]
  }>
}

/**
 * Reconstruct text from Tesseract blocks using per-symbol 2D bounding boxes and
 * superscript/subscript flags so math scripts are preserved rather than flattened.
 */
function extractTextFromTesseractBlocks(blocks: TesseractBlockLike[] | null | undefined): string {
  if (!blocks || blocks.length === 0) return ''

  const paragraphsOut: string[] = []
  for (const block of blocks) {
    for (const para of block.paragraphs ?? []) {
      const lineStrings: string[] = []
      for (const line of para.lines ?? []) {
        const tokens: BoxToken[] = []
        const words = line.words ?? []

        for (let wIdx = 0; wIdx < words.length; wIdx++) {
          const word = words[wIdx]
          const symbols = (word.symbols ?? []).filter((s) => s.text && s.bbox)
          if (symbols.length > 0) {
            for (let sIdx = 0; sIdx < symbols.length; sIdx++) {
              const sym = symbols[sIdx]
              const b = sym.bbox!
              tokens.push({
                text: sym.text!,
                x0: b.x0,
                y0: b.y0,
                x1: b.x1,
                y1: b.y1,
                isSuperscriptHint: Boolean(sym.is_superscript),
                isSubscriptHint: Boolean(sym.is_subscript),
                spaceBefore: wIdx > 0 && sIdx === 0,
              })
            }
          } else if (word.text && word.bbox) {
            const b = word.bbox
            tokens.push({
              text: word.text,
              x0: b.x0,
              y0: b.y0,
              x1: b.x1,
              y1: b.y1,
              spaceBefore: wIdx > 0,
            })
          }
        }

        const reconstructed = tokens.length > 0 ? reconstructLineWithScripts(tokens) : (line.text ?? '').trim()
        if (reconstructed) lineStrings.push(reconstructed)
      }

      if (lineStrings.length > 0) {
        paragraphsOut.push(lineStrings.join('\n'))
      }
    }
  }

  return paragraphsOut.join('\n\n').replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * Browser-side Tesseract.js OCR with 2D superscript/subscript preservation.
 * Dynamically loaded only when needed.
 */
export async function runTesseractOcr(
  source: HTMLCanvasElement | HTMLImageElement | File | Blob | string,
  lang: OcrLanguage = 'eng+chi_sim',
  onProgress?: (p: OcrProgress) => void,
): Promise<string> {
  onProgress?.({ status: '正在初始化本地浏览器 OCR 引擎...', progress: 5 })
  const { createWorker } = await import('tesseract.js')

  const worker = await createWorker(lang, 1, {
    logger: (m) => {
      if (m.status) {
        const pct = typeof m.progress === 'number' ? Math.round(m.progress * 100) : 0
        onProgress?.({
          status:
            m.status === 'recognizing text'
              ? `OCR 正在识别文字与上下标 (${pct}%)...`
              : `OCR 引擎: ${m.status}`,
          progress: pct,
        })
      }
    },
  })

  try {
    const prepared = preprocessForMathOcr(source)
    // Request structured blocks (words + symbols + bboxes + is_superscript/is_subscript)
    const result = await worker.recognize(prepared, {}, { text: true, blocks: true })
    onProgress?.({ status: 'OCR 识别完成', progress: 100 })

    const structured = extractTextFromTesseractBlocks(
      result.data.blocks as unknown as TesseractBlockLike[] | null,
    )
    if (structured) return structured

    return result.data.text.replace(/\n{3,}/g, '\n\n').trim()
  } finally {
    await worker.terminate()
  }
}

export async function runVisionApiOcr(
  dataUrl: string,
  settings: AppSettings,
  onProgress?: (p: OcrProgress) => void,
): Promise<string> {
  if (!settings.aiApiKey.trim()) {
    throw new Error('请先在「系统设置」填写 API Key，或连接本地增强服务')
  }

  onProgress?.({ status: '正在发送页面至多模态模型识别公式与文本...', progress: 30 })

  const baseUrl = normalizeLlmBaseUrl(settings.aiApiBaseUrl) || 'https://api.openai.com/v1'
  const model = settings.aiModel.trim() || 'gpt-5.4-mini'

  const response = await llmFetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.aiApiKey.trim()}`,
    },
    body: safeJsonStringify({
      model,
      temperature: 0.1,
      messages: [
        {
          role: 'system',
          content:
            'You are an expert academic OCR engine. Transcribe this document page into clean Markdown. Convert all math expressions into valid LaTeX ($...$ inline, $$...$$ display) and preserve all superscripts and subscripts accurately. Output only the transcribed content.',
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Transcribe this page accurately into Markdown + LaTeX:' },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  })

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText)
    throw new Error(`Vision OCR 请求失败 (${response.status}): ${errText.slice(0, 200)}`)
  }

  onProgress?.({ status: '正在解析识别结果...', progress: 85 })
  const data = await response.json()
  const content = data?.choices?.[0]?.message?.content
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('模型未返回有效文本内容')
  }

  onProgress?.({ status: 'Vision OCR 完成', progress: 100 })
  return content.trim()
}
