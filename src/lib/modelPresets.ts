export interface AiModelOption {
  id: string
  label: string
}

export interface AiProviderPreset {
  id: string
  label: string
  baseUrl: string
  models: AiModelOption[]
  apiKeyPlaceholder: string
}

export const CUSTOM_PROVIDER_ID = '__custom__'
export const CUSTOM_MODEL_ID = '__custom_model__'

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
  {
    id: 'gemini',
    label: 'Google Gemini (免费额度)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    models: [
      { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash (推荐)' },
      { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro (深度推理)' },
      { id: 'gemini-2.0-flash', label: 'gemini-2.0-flash (轻量快答)' },
    ],
    apiKeyPlaceholder: 'AIza... (来自 aistudio.google.com/apikey)',
  },
  {
    id: 'openai',
    label: 'OpenAI (GPT)',
    baseUrl: 'https://api.openai.com/v1',
    models: [
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini (高性价比)' },
      { id: 'gpt-4o', label: 'gpt-4o (旗舰通用)' },
      { id: 'gpt-4.1-mini', label: 'gpt-4.1-mini' },
      { id: 'gpt-4.1', label: 'gpt-4.1' },
      { id: 'o4-mini', label: 'o4-mini (数学/代码推理)' },
    ],
    apiKeyPlaceholder: 'sk-... (来自 platform.openai.com/api-keys)',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek (国内直连)',
    baseUrl: 'https://api.deepseek.com/v1',
    models: [
      { id: 'deepseek-chat', label: 'deepseek-chat (V3 综合)' },
      { id: 'deepseek-reasoner', label: 'deepseek-reasoner (R1 推理)' },
    ],
    apiKeyPlaceholder: 'sk-... (来自 platform.deepseek.com)',
  },
  {
    id: 'siliconflow',
    label: '硅基流动 (开源模型池)',
    baseUrl: 'https://api.siliconflow.cn/v1',
    models: [
      { id: 'Qwen/Qwen2.5-72B-Instruct', label: 'Qwen2.5-72B-Instruct' },
      { id: 'deepseek-ai/DeepSeek-V3', label: 'DeepSeek-V3' },
      { id: 'deepseek-ai/DeepSeek-R1', label: 'DeepSeek-R1' },
      { id: 'Qwen/Qwen3-32B', label: 'Qwen3-32B' },
    ],
    apiKeyPlaceholder: 'sk-... (来自 cloud.siliconflow.cn)',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (多模型聚合)',
    baseUrl: 'https://openrouter.ai/api/v1',
    models: [
      { id: 'google/gemini-2.5-flash', label: 'google/gemini-2.5-flash' },
      { id: 'openai/gpt-4o-mini', label: 'openai/gpt-4o-mini' },
      { id: 'anthropic/claude-sonnet-4', label: 'anthropic/claude-sonnet-4' },
      { id: 'meta-llama/llama-3.3-70b-instruct', label: 'meta-llama/llama-3.3-70b-instruct' },
    ],
    apiKeyPlaceholder: 'sk-or-... (来自 openrouter.ai)',
  },
  {
    id: 'zhipu',
    label: '智谱 BigModel (GLM)',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    models: [
      { id: 'glm-4-flash', label: 'glm-4-flash (免费)' },
      { id: 'glm-4-plus', label: 'glm-4-plus' },
    ],
    apiKeyPlaceholder: '智谱 API Key',
  },
  {
    id: 'dashscope',
    label: '阿里百炼 (通义千问)',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: [
      { id: 'qwen-plus', label: 'qwen-plus' },
      { id: 'qwen-max', label: 'qwen-max' },
      { id: 'qwen-turbo', label: 'qwen-turbo' },
    ],
    apiKeyPlaceholder: 'sk-... (阿里百炼 API Key)',
  },
  {
    id: 'ollama',
    label: '本地 Ollama (免 Key)',
    baseUrl: 'http://127.0.0.1:11434/v1',
    models: [
      { id: 'qwen2.5:7b', label: 'qwen2.5:7b' },
      { id: 'qwen2.5:14b', label: 'qwen2.5:14b' },
      { id: 'deepseek-r1:8b', label: 'deepseek-r1:8b' },
      { id: 'llama3.1:8b', label: 'llama3.1:8b' },
    ],
    apiKeyPlaceholder: '本地 Ollama 无需填写 Key',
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
