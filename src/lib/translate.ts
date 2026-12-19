import { translateViaBackend } from '../api/client'
import type { AppSettings, BackendHealth, CourseDiscipline, GlossaryEntry } from '../types'
import { llmFetch, normalizeLlmBaseUrl, safeJsonStringify } from './llmFetch'
import {
  getDisciplineMeta,
  matchGlossaryTerms,
  preprocessPdfSelectionForTranslation,
  protectMathForMT,
  type MatchedGlossaryTerm,
} from './glossary'

export interface TranslationContext {
  discipline?: CourseDiscipline
  glossary?: GlossaryEntry[]
  courseName?: string
}

export interface TranslationResult {
  translatedText: string
  usedProvider: string
  matchedTerms: MatchedGlossaryTerm[]
}

// Instant in-memory + session cache (0ms for repeated terms/sentences)
const translationCache = new Map<string, TranslationResult>()
const MAX_CACHE_ENTRIES = 300

function getCacheKey(
  text: string,
  targetLang: string,
  provider: string,
  discipline: string,
  glossarySig: string,
): string {
  return `${provider}::${targetLang}::${discipline}::${glossarySig}::${text}`
}

function saveToCache(key: string, value: TranslationResult): void {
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
    return await llmFetch(url, { ...init, signal: controller.signal })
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
  const { masked, restore } = protectMathForMT(text)
  const chunks = splitIntoChunks(masked, 1400)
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
  return restore(translatedChunks.join('\n\n'))
}

async function translateViaMyMemory(text: string, targetLang: string): Promise<string> {
  const { masked, restore } = protectMathForMT(text)
  const chunks = splitIntoChunks(masked, 450)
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
  return restore(translatedChunks.join('\n\n'))
}

async function translateViaOpenAICompatible(
  text: string,
  settings: AppSettings,
  discipline: CourseDiscipline,
  matchedTerms: MatchedGlossaryTerm[],
): Promise<string> {
  if (!settings.aiApiKey.trim()) {
    throw new Error('请先在「设置 → 翻译与 OCR」填写 API Key，或切换到免费 / 本地翻译通道')
  }

  const baseUrl = normalizeLlmBaseUrl(settings.aiApiBaseUrl) || 'https://api.openai.com/v1'
  const model = settings.aiModel.trim() || 'gpt-5.4-mini'
  const targetName = settings.targetLang === 'en' ? 'English' : '简体中文'
  const discMeta = getDisciplineMeta(discipline)

  const glossaryBlock =
    matchedTerms.length > 0
      ? `\nFollow this course-specific glossary strictly when these terms appear:\n${matchedTerms
          .map((m) => `- ${m.term} => ${m.translation}`)
          .join('\n')}`
      : ''

  const systemPrompt = `You are a precise academic translator specializing in ${discMeta.promptHint}. Translate accurately into ${targetName}. Preserve LaTeX formulas ($...$, $$...$$), mathematical symbols, and variable names intact.${glossaryBlock}\nOutput only the translation.`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  let response: Response
  try {
    response = await llmFetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.aiApiKey.trim()}`,
      },
      body: safeJsonStringify({
        model,
        temperature: 0.15,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: text },
        ],
      }),
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timer)
  }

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
  context?: TranslationContext,
): Promise<TranslationResult> {
  const cleaned = preprocessPdfSelectionForTranslation(text)
  if (!cleaned) {
    throw new Error('请先选取要翻译的文字')
  }

  const discipline: CourseDiscipline = context?.discipline ?? 'general'
  const customGlossary = context?.glossary ?? []
  const matchedTerms = matchGlossaryTerms(cleaned, discipline, customGlossary)

  const useBackend =
    backendHealth.online &&
    backendHealth.capabilities?.translation &&
    (settings.translationProvider === 'backend' || settings.preferBackend)

  const glossarySig = matchedTerms.map((m) => `${m.term}=${m.translation}`).join('|')
  const cacheKey = getCacheKey(
    cleaned,
    settings.targetLang,
    useBackend ? 'backend' : settings.translationProvider,
    discipline,
    glossarySig,
  )
  const cached = translationCache.get(cacheKey)
  if (cached) {
    return { ...cached, usedProvider: `${cached.usedProvider}（缓存）` }
  }

  let translatedText = ''
  let usedProvider = ''

  if (useBackend) {
    const res = await translateViaBackend(settings, cleaned)
    translatedText = res.translatedText
    usedProvider = res.provider
  } else if (settings.translationProvider === 'openai-compatible') {
    translatedText = await translateViaOpenAICompatible(cleaned, settings, discipline, matchedTerms)
    usedProvider = `API (${settings.aiModel || 'gpt-4o-mini'})`
  } else if (settings.translationProvider === 'free-mymemory') {
    translatedText = await translateViaMyMemory(cleaned, settings.targetLang)
    usedProvider = 'MyMemory'
  } else {
    try {
      translatedText = await translateViaGoogleFree(cleaned, settings.targetLang)
      usedProvider = 'Google'
    } catch {
      translatedText = await translateViaMyMemory(cleaned, settings.targetLang)
      usedProvider = 'MyMemory'
    }
  }

  const discLabel = discipline !== 'general' ? ` / ${getDisciplineMeta(discipline).label}` : ''
  const result: TranslationResult = {
    translatedText,
    usedProvider: `${usedProvider}${discLabel}`,
    matchedTerms,
  }
  saveToCache(cacheKey, result)
  return result
}
