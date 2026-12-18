export type AgentMode = 'socratic' | 'explain' | 'coach' | 'sprint'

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
    // Ignore storage quota errors
  }
  return clean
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
  uploadDoc: async (base: string, file: File): Promise<AgentDoc> => {
    const form = new FormData()
    form.append('file', file)
    const res = await fetch(`${base.replace(/\/+$/, '')}/api/docs/upload`, {
      method: 'POST',
      body: form,
    })
    if (!res.ok) throw new Error((await res.text().catch(() => res.statusText)) || `HTTP ${res.status}`)
    return (await res.json()) as AgentDoc
  },
  deleteDoc: (base: string, id: string) =>
    req<{ ok: boolean }>(base, `/api/docs/${encodeURIComponent(id)}`, { method: 'DELETE' }),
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
