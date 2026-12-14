import { createWorker } from 'tesseract.js'
import type { AppSettings, OcrLanguage } from '../types'

export interface OcrProgress {
  status: string
  progress: number
}

/**
 * Browser-side Tesseract.js OCR fallback (works on both PDF page canvases and image files).
 * When Codex's local backend is online, high-precision OCR can route through `/api/documents/extract`.
 */
export async function runTesseractOcr(
  source: HTMLCanvasElement | HTMLImageElement | File | Blob | string,
  lang: OcrLanguage = 'eng+chi_sim',
  onProgress?: (p: OcrProgress) => void,
): Promise<string> {
  onProgress?.({ status: '正在初始化本地浏览器 OCR 引擎...', progress: 5 })

  const worker = await createWorker(lang, 1, {
    logger: (m) => {
      if (m.status) {
        const pct = typeof m.progress === 'number' ? Math.round(m.progress * 100) : 0
        onProgress?.({
          status:
            m.status === 'recognizing text'
              ? `OCR 正在识别文字 (${pct}%)...`
              : `OCR 引擎: ${m.status}`,
          progress: pct,
        })
      }
    },
  })

  try {
    const result = await worker.recognize(source)
    onProgress?.({ status: 'OCR 识别完成', progress: 100 })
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
    throw new Error('请先在「后端与设置」填写 OpenAI 兼容 API Key，或启动 Codex 本地后端 OCR')
  }

  onProgress?.({ status: '正在发送页面至多模态模型识别公式与文本...', progress: 30 })

  const baseUrl = settings.aiApiBaseUrl.replace(/\/+$/, '') || 'https://api.openai.com/v1'
  const model = settings.aiModel.trim() || 'gpt-4o-mini'

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.aiApiKey.trim()}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      messages: [
        {
          role: 'system',
          content:
            'You are an expert academic OCR engine. Transcribe this document page into clean Markdown. Convert all math expressions into valid LaTeX ($...$ inline, $$...$$ display). Preserve headings, lists, and tables. Output only the transcribed content.',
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
