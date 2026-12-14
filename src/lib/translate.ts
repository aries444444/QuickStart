import { translateViaBackend } from '../api/client'
import type { AppSettings, BackendHealth } from '../types'

// Instant in-memory + session cache (0ms for repeated terms/sentences)
const translationCache = new Map<string, { translatedText: string; usedProvider: string }>()
const MAX_CACHE_ENTRIES = 300

function getCacheKey(text: string, targetLang: string, provider: string): string {
  return `${provider}::${targetLang}::${text}`
}

function saveToCache(
  key: string,
  value: { translatedText: string; usedProvider: string },
): void {
  if (translationCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = translationCache.keys().next().value
    if (firstKey) translationCache.delete(firstKey)
  }
  translationCache.set(key, value)
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit | undefined,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

function splitIntoChunks(text: string, maxChars: number): string[] {
  const paragraphs = text.split(/\n{2,}/)
  const chunks: string[] = []
  let current = ''

  for (const para of paragraphs) {
    if ((current + '\n\n' + para).length <= maxChars) {
      current = current ? `${current}\n\n${para}` : para
    } else {
      if (current) chunks.push(current)
      if (para.length <= maxChars) {
        current = para
      } else {
        const sentences = para.split(/(?<=[.!?。！？\n])\s+/)
        let sub = ''
        for (const s of sentences) {
          if ((sub + ' ' + s).length <= maxChars) {
            sub = sub ? `${sub} ${s}` : s
          } else {
            if (sub) chunks.push(sub)
            sub = s.slice(0, maxChars)
          }
        }
        current = sub
      }
    }
  }
  if (current) chunks.push(current)
  return chunks
}

async function translateViaGoogleFree(text: string, targetLang: string): Promise<string> {
  const chunks = splitIntoChunks(text, 1400)
  // Parallelize chunks with fast 2.8s timeout so blocked networks fail fast instead of hanging 20s
  const translatedChunks = await Promise.all(
    chunks.map(async (chunk) => {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(chunk)}`
      const res = await fetchWithTimeout(url, undefined, 2800)
      if (!res.ok) throw new Error(`Google 通道不可用 (${res.status})`)
      const data = await res.json()
      if (!Array.isArray(data) || !Array.isArray(data[0])) {
        throw new Error('返回格式异常')
      }
      return data[0].map((seg: [string]) => seg?.[0] ?? '').join('').trim()
    }),
  )
  return translatedChunks.join('\n\n')
}

async function translateViaMyMemory(text: string, targetLang: string): Promise<string> {
  const chunks = splitIntoChunks(text, 450)
  const langPair = targetLang === 'en' ? 'zh-CN|en' : 'en|zh-CN'
  const translatedChunks = await Promise.all(
    chunks.map(async (chunk) => {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=${encodeURIComponent(langPair)}`
      const res = await fetchWithTimeout(url, undefined, 4500)
      if (!res.ok) throw new Error(`MyMemory 请求失败 (${res.status})`)
      const data = await res.json()
      const translated = data?.responseData?.translatedText
      if (typeof translated !== 'string') throw new Error('MyMemory 未返回译文')
      return translated.trim()
    }),
  )
  return translatedChunks.join('\n\n')
}

async function translateViaOpenAICompatible(
  text: string,
  settings: AppSettings,
): Promise<string> {
  if (!settings.aiApiKey.trim()) {
    throw new Error('请先在「设置 → 翻译与 OCR」填写 API Key，或切换到本地离线后端翻译')
  }

  const baseUrl = settings.aiApiBaseUrl.replace(/\/+$/, '') || 'https://api.openai.com/v1'
  const model = settings.aiModel.trim() || 'gpt-4o-mini'
  const targetName = settings.targetLang === 'en' ? 'English' : '简体中文'

  const response = await fetchWithTimeout(
    `${baseUrl}/chat/completions`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.aiApiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.15,
        messages: [
          {
            role: 'system',
            content: `Translate accurately into ${targetName}. Keep LaTeX formulas ($...$, $$...$$) and technical terms intact. Output only the translation.`,
          },
          { role: 'user', content: text },
        ],
      }),
    },
    12000,
  )

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText)
    throw new Error(`LLM 翻译失败 (${response.status}): ${errText.slice(0, 180)}`)
  }

  const data = await response.json()
  const content = data?.choices?.[0]?.message?.content
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('模型未返回有效译文')
  }
  return content.trim()
}

export async function translateText(
  text: string,
  settings: AppSettings,
  backendHealth: BackendHealth,
): Promise<{ translatedText: string; usedProvider: string }> {
  const cleaned = text.trim()
  if (!cleaned) {
    throw new Error('请先选取要翻译的文字')
  }

  const useBackend =
    backendHealth.online &&
    backendHealth.capabilities?.translation &&
    (settings.translationProvider === 'backend' || settings.preferBackend)

  const cacheKey = getCacheKey(
    cleaned,
    settings.targetLang,
    useBackend ? 'backend' : settings.translationProvider,
  )
  const cached = translationCache.get(cacheKey)
  if (cached) {
    return { ...cached, usedProvider: `${cached.usedProvider} · 缓存` }
  }

  let result: { translatedText: string; usedProvider: string }

  if (useBackend) {
    const res = await translateViaBackend(settings, cleaned)
    result = { translatedText: res.translatedText, usedProvider: res.provider }
  } else if (settings.translationProvider === 'openai-compatible') {
    const translatedText = await translateViaOpenAICompatible(cleaned, settings)
    result = { translatedText, usedProvider: `API (${settings.aiModel || 'gpt-4o-mini'})` }
  } else if (settings.translationProvider === 'free-mymemory') {
    const translatedText = await translateViaMyMemory(cleaned, settings.targetLang)
    result = { translatedText, usedProvider: 'MyMemory' }
  } else {
    // Race / fast-fail Google (2.8s timeout) -> instant fallback to MyMemory
    try {
      const translatedText = await translateViaGoogleFree(cleaned, settings.targetLang)
      result = { translatedText, usedProvider: 'Google' }
    } catch {
      const translatedText = await translateViaMyMemory(cleaned, settings.targetLang)
      result = { translatedText, usedProvider: 'MyMemory' }
    }
  }

  saveToCache(cacheKey, result)
  return result
}
