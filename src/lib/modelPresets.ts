import { llmFetch, normalizeLlmBaseUrl } from './llmFetch'

export interface AiProviderPreset {
  id: string
  label: string
  baseUrl: string
  models: string[]
  apiKeyPlaceholder: string
}

export const CUSTOM_PROVIDER_ID = '__custom__'
export const CUSTOM_MODEL_ID = '__custom_model__'

/**
 * Verified official API endpoints & current model IDs (checked against official provider docs
 * and live public model catalogs). Users can also click「拉取列表」to sync live /models anytime.
 */
export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    models: [
      'gemini-4-hydrogen',
      'gemini-4-neon',
      'gemini-4-carbon',
      'gemini-4-argon',
      'gemini-3.8-flash',
      'gemini-3.1-pro-preview',
      'gemini-2.5-flash',
      'gemini-2.5-pro',
    ],
    apiKeyPlaceholder: 'AIza...',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    models: [
      'gpt-6.3-astra',
      'gpt-6.2-astra',
      'gpt-6.2-sol',
      'gpt-5.6-terra',
      'gpt-5.6-sol',
      'gpt-5.4-mini',
      'gpt-5.4',
      'gpt-5-mini',
      'gpt-4.1-mini',
      'gpt-4o-mini',
    ],
    apiKeyPlaceholder: 'sk-...',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    models: ['deepseek-flash', 'deepseek-v4-pro'],
    apiKeyPlaceholder: 'sk-...',
  },
  {
    id: 'zhipu',
    label: '智谱 BigModel',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    models: [
      'glm-5.4',
      'glm-5.3-flash',
      'glm-5.3',
      'glm-4.7',
      'glm-4.5-flash',
      'glm-4-flash',
    ],
    apiKeyPlaceholder: '输入 API Key',
  },
  {
    id: 'dashscope',
    label: '阿里云百炼',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: [
      'qwen4-max',
      'qwen3.8-flash',
      'qwen3.8-max',
      'qwen3.7-plus',
      'qwen-plus',
      'qwen-max',
      'qwen-flash',
    ],
    apiKeyPlaceholder: 'sk-...',
  },
  {
    id: 'moonshot',
    label: 'Moonshot Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    models: ['kimi-k3.1-pro', 'kimi-k3', 'kimi-k2.5'],
    apiKeyPlaceholder: 'sk-...',
  },
  {
    id: 'siliconflow',
    label: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    models: [
      'deepseek-ai/DeepSeek-V3.2',
      'deepseek-ai/DeepSeek-V3',
      'deepseek-ai/DeepSeek-R1',
      'Qwen/Qwen3-32B',
      'Qwen/Qwen2.5-72B-Instruct',
    ],
    apiKeyPlaceholder: 'sk-...',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    models: [
      'google/gemini-4-hydrogen',
      'openai/gpt-6.3-astra',
      'anthropic/claude-sonnet-5.5',
      'deepseek/deepseek-v4.1-flash',
      'qwen/qwen4-max',
      'z-ai/glm-5.3:free',
    ],
    apiKeyPlaceholder: 'sk-or-...',
  },
  {
    id: 'ollama',
    label: 'Ollama',
    baseUrl: 'http://127.0.0.1:11434/v1',
    models: ['qwen3:8b', 'qwen2.5:14b', 'deepseek-r1:8b', 'llama3.1:8b'],
    apiKeyPlaceholder: '本地免填',
  },
]

function normalizeUrl(url: string): string {
  return normalizeLlmBaseUrl(url).toLowerCase()
}

export function detectProviderPresetId(baseUrl: string): string {
  const norm = normalizeUrl(baseUrl)
  if (!norm) return CUSTOM_PROVIDER_ID
  const matched = AI_PROVIDER_PRESETS.find((p) => normalizeUrl(p.baseUrl) === norm)
  return matched ? matched.id : CUSTOM_PROVIDER_ID
}

export function getProviderPreset(providerId: string): AiProviderPreset | undefined {
  return AI_PROVIDER_PRESETS.find((p) => p.id === providerId)
}

/**
 * Fetch the authoritative live model IDs from any OpenAI-compatible GET /models endpoint.
 */
export async function fetchProviderModels(baseUrl: string, apiKey: string): Promise<string[]> {
  const cleanBase = normalizeLlmBaseUrl(baseUrl)
  if (!cleanBase) throw new Error('请先填写 Base URL')
  const headers: Record<string, string> = {}
  if (apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`
  }
  const res = await llmFetch(`${cleanBase}/models`, { headers })
  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(errText ? `HTTP ${res.status}: ${errText.slice(0, 100)}` : `HTTP ${res.status}`)
  }
  const payload = (await res.json()) as { data?: Array<{ id?: string }> }
  const ids = (payload.data ?? [])
    .map((item) => (typeof item?.id === 'string' ? item.id.replace(/^models\//, '').trim() : ''))
    .filter(Boolean)
  if (ids.length === 0) throw new Error('接口未返回模型列表')
  return Array.from(new Set(ids)).sort((a, b) => a.localeCompare(b))
}
