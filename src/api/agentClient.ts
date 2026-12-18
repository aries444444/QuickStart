import type { AppSettings } from '../types'

export type AgentMode = 'socratic' | 'explain' | 'coach' | 'sprint'
export type AgentRunTarget = 'local' | 'cloud'

export interface ByokConfig {
  baseUrl: string
  apiKey: string
  model: string
}

export interface AgentModelEntry {
  id: string
  name: string
  provider: string
  baseUrl: string
  apiKey?: string
  hasApiKey?: boolean
  apiKeyMasked?: string
  modelId: string
  role: string
  priority: number
  enabled: boolean
  lastLatencyMs?: number | null
  lastStatus?: string | null
}

export interface AgentTraceEvent {
  id: string
  kind: 'route' | 'step' | 'tool_call' | 'tool_result'
  title: string
  detail?: string
  status?: 'running' | 'done' | 'error'
}

export interface AgentMessage {
  id: string
  sessionId: string
  role: 'user' | 'assistant'
  content: string
  modelUsed?: string | null
  mode?: AgentMode
  trace: AgentTraceEvent[]
  createdAt: string
}

export interface AgentSession {
  id: string
  title: string
  subject: string
  mode: AgentMode
  createdAt: string
  updatedAt: string
}

export interface AgentDoc {
  id: string
  title: string
  fileName: string
  charCount: number
  chunkCount: number
  createdAt: string
}

export interface AgentHealth {
  ok: boolean
  version: string
  activeModels: number
  localLoraReady: boolean
  gpuInfo?: string
}

export interface AgentTrainingStatus {
  sftSeedCount: number
  dpoSeedCount: number
  distilledCount: number
  adapterReady: boolean
  adapterPath: string | null
  localLoraOnline: boolean
  trainingMetrics: {
    baseModel?: string
    hardware?: string
    totalSteps?: number
    durationSec?: number
    initialLoss?: number
    finalLoss?: number
    lossHistory?: Array<{ step: number; loss: number }>
  } | null
  evalReport: {
    summary?: {
      baseAvgScore: number
      tunedAvgScore: number
      delta: number
      baseSocraticRate: number
      tunedSocraticRate: number
      casesCount: number
    }
  } | null
}

const DEFAULT_AGENT_BASE = 'http://127.0.0.1:8765'
const STORAGE_KEY = 'qs_student_agent_base_url'
const TARGET_KEY = 'qs_student_agent_target'
const BYOK_KEY = 'qs_student_agent_byok_v1'
const LOCAL_CHAT_STORE_KEY = 'qs_student_agent_local_chats_v1'

export function loadAgentBaseUrl(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) || DEFAULT_AGENT_BASE
  } catch {
    return DEFAULT_AGENT_BASE
  }
}

export function saveAgentBaseUrl(url: string): string {
  const clean = (url || DEFAULT_AGENT_BASE).trim().replace(/\/+$/, '')
  try {
    localStorage.setItem(STORAGE_KEY, clean)
  } catch {
    // Ignore storage errors
  }
  return clean
}

export function loadAgentRunTarget(): AgentRunTarget {
  try {
    return localStorage.getItem(TARGET_KEY) === 'cloud' ? 'cloud' : 'local'
  } catch {
    return 'local'
  }
}

export function saveAgentRunTarget(target: AgentRunTarget): void {
  try {
    localStorage.setItem(TARGET_KEY, target)
  } catch {
    // Ignore storage errors
  }
}

export function loadByokConfig(qsSettings?: AppSettings): ByokConfig {
  try {
    const raw = localStorage.getItem(BYOK_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ByokConfig>
      if (parsed.baseUrl || parsed.apiKey || parsed.model) {
        return {
          baseUrl: (parsed.baseUrl || 'https://api.deepseek.com/v1').trim(),
          apiKey: (parsed.apiKey || '').trim(),
          model: (parsed.model || 'deepseek-flash').trim(),
        }
      }
    }
  } catch {
    // Ignore
  }
  // Automatically inherit from QuickStart global AI Settings if already filled
  if (qsSettings?.aiApiKey?.trim()) {
    return {
      baseUrl: (qsSettings.aiApiBaseUrl || 'https://api.deepseek.com/v1').trim(),
      apiKey: qsSettings.aiApiKey.trim(),
      model: (qsSettings.aiModel || 'deepseek-flash').trim(),
    }
  }
  return {
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    model: 'deepseek-flash',
  }
}

export function saveByokConfig(cfg: ByokConfig): ByokConfig {
  const clean: ByokConfig = {
    baseUrl: (cfg.baseUrl || 'https://api.deepseek.com/v1').trim().replace(/\/+$/, ''),
    apiKey: (cfg.apiKey || '').trim(),
    model: (cfg.model || 'deepseek-flash').trim(),
  }
  try {
    localStorage.setItem(BYOK_KEY, JSON.stringify(clean))
  } catch {
    // Ignore
  }
  return clean
}

// --- Local browser persistence for BYOK direct chats (works even with zero Python backend) ---

interface LocalChatStore {
  sessions: AgentSession[]
  messagesBySession: Record<string, AgentMessage[]>
}

export function loadLocalByokChats(): LocalChatStore {
  try {
    const raw = localStorage.getItem(LOCAL_CHAT_STORE_KEY)
    if (!raw) return { sessions: [], messagesBySession: {} }
    const parsed = JSON.parse(raw) as Partial<LocalChatStore>
    return {
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      messagesBySession:
        parsed.messagesBySession && typeof parsed.messagesBySession === 'object'
          ? parsed.messagesBySession
          : {},
    }
  } catch {
    return { sessions: [], messagesBySession: {} }
  }
}

export function saveLocalByokChats(store: LocalChatStore): void {
  try {
    localStorage.setItem(LOCAL_CHAT_STORE_KEY, JSON.stringify(store))
  } catch {
    // Ignore quota errors
  }
}

async function req<T>(base: string, path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {}
  if (init?.body !== undefined && !(init.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
  }
  const res = await fetch(`${base.replace(/\/+$/, '')}${path}`, {
    ...init,
    headers: { ...headers, ...(init?.headers || {}) },
  })
  if (!res.ok) {
    const txt = await res.text().catch(() => res.statusText)
    throw new Error(txt || `HTTP ${res.status}`)
  }
  return (await res.json()) as T
}

export const agentApi = {
  health: (base: string) => req<AgentHealth>(base, '/api/health'),
  listSessions: (base: string) => req<{ sessions: AgentSession[] }>(base, '/api/sessions'),
  createSession: (
    base: string,
    payload: { title?: string; subject?: string; mode?: AgentMode },
  ) => req<AgentSession>(base, '/api/sessions', { method: 'POST', body: JSON.stringify(payload) }),
  deleteSession: (base: string, id: string) =>
    req<{ ok: boolean }>(base, `/api/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getMessages: (base: string, sessionId: string) =>
    req<{ messages: AgentMessage[] }>(
      base,
      `/api/sessions/${encodeURIComponent(sessionId)}/messages`,
    ),
  listModels: (base: string) => req<{ models: AgentModelEntry[] }>(base, '/api/models'),
  saveModels: (base: string, models: AgentModelEntry[]) =>
    req<{ models: AgentModelEntry[] }>(base, '/api/models', {
      method: 'PUT',
      body: JSON.stringify({ models }),
    }),
  testModel: (base: string, id: string) =>
    req<{ ok: boolean; latencyMs?: number; preview?: string; error?: string }>(
      base,
      `/api/models/${encodeURIComponent(id)}/test`,
      { method: 'POST' },
    ),
  listDocs: (base: string) => req<{ docs: AgentDoc[] }>(base, '/api/docs'),
  trainingStatus: (base: string) => req<AgentTrainingStatus>(base, '/api/training/status'),
}

export interface AgentStreamCallbacks {
  onRoute?: (d: {
    modelId: string
    modelName: string
    provider: string
    reason: string
    taskType: string
  }) => void
  onStep?: (d: { id: string; title: string; status: 'running' | 'done'; detail?: string }) => void
  onToolCall?: (d: { id: string; name: string; args: Record<string, unknown> }) => void
  onToolResult?: (d: { id: string; name: string; summary: string; ok: boolean }) => void
  onToken?: (d: { text: string }) => void
  onDone?: (d: { messageId: string; fullText: string; modelUsed: string }) => void
  onError?: (msg: string) => void
}

export async function streamQuickStartAgent(
  base: string,
  payload: {
    sessionId: string
    message: string
    mode: AgentMode
    modelOverride: string
    subject: string
    docIds: string[]
  },
  callbacks: AgentStreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`${base.replace(/\/+$/, '')}/api/agent/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  })
  if (!res.ok || !res.body) {
    const txt = await res.text().catch(() => res.statusText)
    throw new Error(txt || `HTTP ${res.status}`)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let streamCompleted = false

  const dispatch = (block: string) => {
    let evt = 'message'
    const lines: string[] = []
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('event:')) evt = line.slice(6).trim()
      else if (line.startsWith('data:')) lines.push(line.slice(5).trim())
    }
    if (!lines.length) return
    try {
      const parsed = JSON.parse(lines.join('\n'))
      if (evt === 'route') callbacks.onRoute?.(parsed)
      else if (evt === 'step') callbacks.onStep?.(parsed)
      else if (evt === 'tool_call') callbacks.onToolCall?.(parsed)
      else if (evt === 'tool_result') callbacks.onToolResult?.(parsed)
      else if (evt === 'token') callbacks.onToken?.(parsed)
      else if (evt === 'done') {
        streamCompleted = true
        callbacks.onDone?.(parsed)
      } else if (evt === 'error') {
        streamCompleted = true
        callbacks.onError?.(parsed.message || 'Unknown error')
      }
    } catch {
      // Ignore partial malformed frames
    }
  }

  try {
    while (!streamCompleted) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const parts = buffer.split(/\r?\n\r?\n/)
      buffer = parts.pop() || ''
      for (const p of parts) {
        if (p.trim()) dispatch(p)
        if (streamCompleted) break
      }
    }
    if (!streamCompleted && buffer.trim()) dispatch(buffer)
  } finally {
    await reader.cancel().catch(() => undefined)
  }
}

const UNIFIED_ADAPTIVE_SYSTEM_PROMPT =
  '你是 QuickStart 内置的学生学习导师（纯语言模型）。你采用自然、直接、高质量的「我问你答」对话方式：\n' +
  '1) 根据学生问题和下方提供的【学生学习画像】自适应调整讲解深浅——对学生的卡壳点与薄弱环节先给直观比喻再分步拆解，对已熟悉的概念简洁直击要点；\n' +
  '2) 如果学生明确要自己思考或给了一段错误解法，先精准定位错误步骤并引导，不要冗长说教；\n' +
  '3) 所有数学与理工公式统一使用标准 LaTeX（$...$ / $$...$$），推导严密、表达干净克制。'

/**
 * Direct BYOK OpenAI-compatible SSE streaming (requires zero local Python backend).
 */
export async function streamByokCloudChat(
  cfg: ByokConfig,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  adaptiveContext: string,
  callbacks: AgentStreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  if (!cfg.apiKey.trim() && !/localhost|127\.0\.0\.1/i.test(cfg.baseUrl)) {
    throw new Error('请先在「设置」填入云端开源模型的 API Key（如 DeepSeek / 硅基流动 / OpenRouter）')
  }

  callbacks.onRoute?.({
    modelId: cfg.model,
    modelName: cfg.model,
    provider: '云端直连 (BYOK)',
    reason: '按学生学习画像自适应回答',
    taskType: 'adaptive',
  })

  const systemContent = adaptiveContext.trim()
    ? `${UNIFIED_ADAPTIVE_SYSTEM_PROMPT}\n\n【学生当前学习画像与上下文（仅作自适应参考，勿机械复述）】\n${adaptiveContext}`
    : UNIFIED_ADAPTIVE_SYSTEM_PROMPT

  const endpoint = `${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (cfg.apiKey.trim()) headers.Authorization = `Bearer ${cfg.apiKey.trim()}`

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: cfg.model,
      stream: true,
      temperature: 0.4,
      messages: [{ role: 'system', content: systemContent }, ...history.slice(-12)],
    }),
    signal,
  })
  if (!res.ok || !res.body) {
    const txt = await res.text().catch(() => res.statusText)
    throw new Error(`云端 API 请求失败 (${res.status}): ${txt.slice(0, 180)}`)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let fullText = ''
  let announcedReasoning = false
  let doneReached = false

  try {
    while (!doneReached) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() || ''

      for (const rawLine of lines) {
        const line = rawLine.trim()
        if (!line.startsWith('data:')) continue
        const dataStr = line.slice(5).trim()
        if (dataStr === '[DONE]') {
          doneReached = true
          break
        }
        try {
          const pkt = JSON.parse(dataStr)
          const delta = pkt?.choices?.[0]?.delta
          if (delta?.reasoning_content && !announcedReasoning) {
            announcedReasoning = true
            callbacks.onStep?.({ id: 'reasoning', title: '深度推理中', status: 'running' })
          }
          if (typeof delta?.content === 'string' && delta.content) {
            if (announcedReasoning) {
              callbacks.onStep?.({ id: 'reasoning', title: '推理完成', status: 'done' })
              announcedReasoning = false
            }
            fullText += delta.content
            callbacks.onToken?.({ text: delta.content })
          }
        } catch {
          // Ignore partial SSE JSON
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined)
  }

  callbacks.onDone?.({
    messageId: `byok-${Date.now()}`,
    fullText,
    modelUsed: cfg.model,
  })
}

/**
 * Uses the configured Cloud API (BYOK) to compress a user's local course digest into a crisp Course Map.
 */
export async function compressCourseMapWithAi(
  cfg: ByokConfig,
  courseName: string,
  localDigest: string,
): Promise<string> {
  if (!cfg.apiKey.trim() && !/localhost|127\.0\.0\.1/i.test(cfg.baseUrl)) {
    throw new Error('请先在「设置」中填入云端模型 API Key，才能使用 AI 深度压缩课程大纲')
  }
  const endpoint = `${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (cfg.apiKey.trim()) headers.Authorization = `Bearer ${cfg.apiKey.trim()}`

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: cfg.model,
      stream: false,
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content:
            '你是学习资料浓缩专家。请把学生导入的课程资料、笔记和疑问批注压缩成一份极简、结构化的《课程核心知识地图》（Markdown 格式，不超过 500 字），分为：① 核心主线与知识块；② 关键概念/公式；③ 学生当前需优先攻克的薄弱点。不要废话。',
        },
        {
          role: 'user',
          content: `课程名：${courseName}\n\n以下是本地采集的课程资料与学习记录：\n${localDigest.slice(0, 5000)}`,
        },
      ],
    }),
  })
  if (!res.ok) {
    const txt = await res.text().catch(() => res.statusText)
    throw new Error(`AI 压缩失败 (${res.status}): ${txt.slice(0, 160)}`)
  }
  const data = await res.json()
  const content = data?.choices?.[0]?.message?.content
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('模型未返回有效压缩内容')
  }
  return content.trim()
}
