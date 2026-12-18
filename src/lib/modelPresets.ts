export interface AiProviderPreset {
  id: string
  label: string
  baseUrl: string
  models: string[]
  apiKeyPlaceholder: string
}

export const CUSTOM_PROVIDER_ID = '__custom__'
export const CUSTOM_MODEL_ID = '__custom_model__'

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    models: [
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-pro-preview',
      'gemini-4-neon',
      'gemini-4-carbon',
    ],
    apiKeyPlaceholder: 'AIza...',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    models: [
      'gpt-5.4-mini',
      'gpt-5.4',
      'gpt-5-mini',
      'gpt-5',
      'gpt-5-pro',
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
    id: 'siliconflow',
    label: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    models: [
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
      'google/gemini-3.8-flash',
      'openai/gpt-5.4-mini',
      'anthropic/claude-sonnet-4.5',
      'deepseek/deepseek-v4-pro',
    ],
    apiKeyPlaceholder: 'sk-or-...',
  },
  {
    id: 'zhipu',
    label: '智谱 BigModel',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    models: ['glm-4.5', 'glm-4.5-air', 'glm-4-flash'],
    apiKeyPlaceholder: '输入 API Key',
  },
  {
    id: 'dashscope',
    label: '阿里云百炼',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: ['qwen3.8-flash', 'qwen3.7-plus', 'qwen3.8-max', 'qwen-plus'],
    apiKeyPlaceholder: 'sk-...',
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
  return (url || '').trim().replace(/\/+$/, '').toLowerCase()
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
  const cleanBase = baseUrl.trim().replace(/\/+$/, '')
  if (!cleanBase) throw new Error('请先填写 Base URL')
  const headers: Record<string, string> = {}
  if (apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`
  }
  const res = await fetch(`${cleanBase}/models`, { headers })
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`)
  }
  const payload = (await res.json()) as { data?: Array<{ id?: string }> }
  const ids = (payload.data ?? [])
    .map((item) => (typeof item?.id === 'string' ? item.id.replace(/^models\//, '').trim() : ''))
    .filter(Boolean)
  if (ids.length === 0) throw new Error('接口未返回模型列表')
  return Array.from(new Set(ids)).sort((a, b) => a.localeCompare(b))
}
