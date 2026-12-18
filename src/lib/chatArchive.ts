import type { AgentMessage, AgentSession } from '../api/agentClient'

export interface ArchivedConversation extends AgentSession {
  source: 'cloud' | 'local'
  pinned?: boolean
  archived?: boolean
  modelUsed?: string
  messageCount?: number
  customTitle?: boolean
}

export interface ChatArchiveStore {
  version: 2
  lastActiveSessionId: string | null
  sessions: ArchivedConversation[]
  messagesBySession: Record<string, AgentMessage[]>
}

const ARCHIVE_KEY = 'qs_student_agent_archive_v2'
const LEGACY_BYOK_KEY = 'qs_student_agent_local_chats_v1'
const MAX_SESSIONS = 120

function emptyStore(): ChatArchiveStore {
  return {
    version: 2,
    lastActiveSessionId: null,
    sessions: [],
    messagesBySession: {},
  }
}

export function loadChatArchive(): ChatArchiveStore {
  try {
    const raw = localStorage.getItem(ARCHIVE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ChatArchiveStore>
      return {
        version: 2,
        lastActiveSessionId:
          typeof parsed.lastActiveSessionId === 'string' ? parsed.lastActiveSessionId : null,
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        messagesBySession:
          parsed.messagesBySession && typeof parsed.messagesBySession === 'object'
            ? parsed.messagesBySession
            : {},
      }
    }

    // Migrate legacy BYOK chat store seamlessly if present
    const legacyRaw = localStorage.getItem(LEGACY_BYOK_KEY)
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as {
        sessions?: AgentSession[]
        messagesBySession?: Record<string, AgentMessage[]>
      }
      const messagesBySession =
        legacy.messagesBySession && typeof legacy.messagesBySession === 'object'
          ? legacy.messagesBySession
          : {}
      const sessions: ArchivedConversation[] = (legacy.sessions ?? []).map((s) => ({
        ...s,
        source: s.id.startsWith('byok-') ? 'cloud' : 'local',
        messageCount: (messagesBySession[s.id] ?? []).length,
      }))
      const migrated: ChatArchiveStore = {
        version: 2,
        lastActiveSessionId: sessions[0]?.id ?? null,
        sessions,
        messagesBySession,
      }
      saveChatArchive(migrated)
      return migrated
    }
  } catch {
    // Ignore storage corruption
  }
  return emptyStore()
}

export function saveChatArchive(store: ChatArchiveStore): void {
  const trimmedSessions = [...store.sessions]
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
      return b.updatedAt.localeCompare(a.updatedAt)
    })
    .slice(0, MAX_SESSIONS)

  const keepIds = new Set(trimmedSessions.map((s) => s.id))
  const cleanMessages: Record<string, AgentMessage[]> = {}
  for (const id of keepIds) {
    if (store.messagesBySession[id]) {
      cleanMessages[id] = store.messagesBySession[id]
    }
  }

  const next: ChatArchiveStore = {
    version: 2,
    lastActiveSessionId:
      store.lastActiveSessionId && keepIds.has(store.lastActiveSessionId)
        ? store.lastActiveSessionId
        : null,
    sessions: trimmedSessions,
    messagesBySession: cleanMessages,
  }

  try {
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(next))
  } catch {
    // Quota fallback: remove oldest non-pinned non-active conversations cleanly (both metadata + body)
    try {
      const victims = new Set(
        [...trimmedSessions]
          .reverse()
          .filter((s) => !s.pinned && s.id !== next.lastActiveSessionId)
          .slice(0, 20)
          .map((s) => s.id),
      )
      const prunedSessions = trimmedSessions.filter((s) => !victims.has(s.id))
      const prunedMessages: Record<string, AgentMessage[]> = {}
      for (const s of prunedSessions) {
        if (next.messagesBySession[s.id]) {
          prunedMessages[s.id] = next.messagesBySession[s.id]
        }
      }
      localStorage.setItem(
        ARCHIVE_KEY,
        JSON.stringify({
          ...next,
          sessions: prunedSessions,
          messagesBySession: prunedMessages,
        }),
      )
    } catch {
      // Ignore if still full
    }
  }
}

export function setLastActiveConversationId(sessionId: string | null): void {
  const store = loadChatArchive()
  store.lastActiveSessionId = sessionId
  saveChatArchive(store)
}

export function upsertArchivedConversation(
  session: ArchivedConversation,
  messages?: AgentMessage[],
): ChatArchiveStore {
  const store = loadChatArchive()
  const idx = store.sessions.findIndex((s) => s.id === session.id)
  const existing = idx >= 0 ? store.sessions[idx] : undefined
  const mergedMessages = messages ?? store.messagesBySession[session.id] ?? []
  const lastModel =
    [...mergedMessages].reverse().find((m) => m.role === 'assistant' && m.modelUsed)?.modelUsed ??
    session.modelUsed ??
    existing?.modelUsed

  const merged: ArchivedConversation = {
    ...existing,
    ...session,
    title: existing?.customTitle ? existing.title : session.title,
    pinned: session.pinned ?? existing?.pinned ?? false,
    archived: session.archived ?? existing?.archived ?? false,
    modelUsed: lastModel ?? undefined,
    messageCount: mergedMessages.length || session.messageCount || existing?.messageCount || 0,
  }

  if (idx >= 0) {
    store.sessions[idx] = merged
  } else {
    store.sessions.unshift(merged)
  }

  if (messages) {
    store.messagesBySession[session.id] = messages
  }
  store.lastActiveSessionId = session.id
  saveChatArchive(store)
  return loadChatArchive()
}

export function sanitizeDisplayModel(modelUsed?: string | null): string | undefined {
  const raw = (modelUsed || '').trim()
  if (!raw) return undefined
  if (/student[-_]|lora/i.test(raw)) return '本地模型'
  return raw
}

export function saveConversationMessages(
  sessionId: string,
  messages: AgentMessage[],
  modelUsed?: string,
  options?: { touchTimestamp?: boolean },
): ChatArchiveStore {
  const store = loadChatArchive()
  const persistable = messages.filter((m) => m.kind !== 'notice')
  store.messagesBySession[sessionId] = persistable
  const touch = options?.touchTimestamp !== false
  const now = new Date().toISOString()
  const cleanModel = sanitizeDisplayModel(modelUsed)
  store.sessions = store.sessions.map((s) =>
    s.id === sessionId
      ? {
          ...s,
          ...(touch ? { updatedAt: now } : {}),
          messageCount: persistable.length,
          ...(cleanModel ? { modelUsed: cleanModel } : {}),
        }
      : s,
  )
  saveChatArchive(store)
  return loadChatArchive()
}

export function mergeRemoteSessionsIntoArchive(
  remoteSessions: AgentSession[],
): ChatArchiveStore {
  const store = loadChatArchive()
  const byId = new Map(store.sessions.map((s) => [s.id, s]))

  for (const rs of remoteSessions) {
    const existing = byId.get(rs.id)
    if (existing) {
      byId.set(rs.id, {
        ...existing,
        title: existing.customTitle ? existing.title : rs.title || existing.title,
        subject: rs.subject || existing.subject,
        updatedAt: rs.updatedAt > existing.updatedAt ? rs.updatedAt : existing.updatedAt,
      })
    } else {
      byId.set(rs.id, {
        ...rs,
        source: rs.id.startsWith('byok-') ? 'cloud' : 'local',
        pinned: false,
        archived: false,
        messageCount: (store.messagesBySession[rs.id] ?? []).length,
      })
    }
  }

  store.sessions = Array.from(byId.values())
  saveChatArchive(store)
  return loadChatArchive()
}

export function updateArchivedConversationMeta(
  sessionId: string,
  patch: { title?: string; pinned?: boolean; archived?: boolean },
): ChatArchiveStore {
  const store = loadChatArchive()
  store.sessions = store.sessions.map((s) => {
    if (s.id !== sessionId) return s
    return {
      ...s,
      ...(patch.title !== undefined
        ? { title: patch.title.trim() || s.title, customTitle: true }
        : {}),
      ...(patch.pinned !== undefined ? { pinned: patch.pinned } : {}),
      ...(patch.archived !== undefined ? { archived: patch.archived } : {}),
    }
  })
  saveChatArchive(store)
  return loadChatArchive()
}

export function deleteArchivedConversation(sessionId: string): ChatArchiveStore {
  const store = loadChatArchive()
  store.sessions = store.sessions.filter((s) => s.id !== sessionId)
  delete store.messagesBySession[sessionId]
  if (store.lastActiveSessionId === sessionId) {
    store.lastActiveSessionId = null
  }
  saveChatArchive(store)
  return loadChatArchive()
}

export type TimeGroupKey = '置顶' | '今天' | '昨天' | '近 7 天' | '更早'

export function groupConversationsByTime(
  sessions: ArchivedConversation[],
  options?: { showArchivedOnly?: boolean },
): Array<{ group: TimeGroupKey; items: ArchivedConversation[] }> {
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const dayMs = 24 * 60 * 60 * 1000

  const buckets: Record<TimeGroupKey, ArchivedConversation[]> = {
    置顶: [],
    今天: [],
    昨天: [],
    '近 7 天': [],
    更早: [],
  }

  const sorted = [...sessions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  for (const s of sorted) {
    if (!options?.showArchivedOnly && s.pinned) {
      buckets['置顶'].push(s)
      continue
    }
    const ts = new Date(s.updatedAt).getTime()
    if (!Number.isFinite(ts) || ts >= startOfToday) {
      buckets['今天'].push(s)
    } else if (ts >= startOfToday - dayMs) {
      buckets['昨天'].push(s)
    } else if (ts >= startOfToday - 7 * dayMs) {
      buckets['近 7 天'].push(s)
    } else {
      buckets['更早'].push(s)
    }
  }

  const order: TimeGroupKey[] = ['置顶', '今天', '昨天', '近 7 天', '更早']
  return order.filter((k) => buckets[k].length > 0).map((k) => ({ group: k, items: buckets[k] }))
}

export function matchesConversationQuery(
  session: ArchivedConversation,
  messages: AgentMessage[] | undefined,
  query: string,
): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  if (session.title.toLowerCase().includes(q)) return true
  if (session.subject.toLowerCase().includes(q)) return true
  if (session.modelUsed?.toLowerCase().includes(q)) return true
  if (messages?.some((m) => m.content.toLowerCase().includes(q))) return true
  return false
}

export function formatConversationMarkdown(
  session: ArchivedConversation,
  messages: AgentMessage[],
): string {
  const cleanModel = sanitizeDisplayModel(session.modelUsed)
  const lines: string[] = [
    `# ${session.title}`,
    '',
    `- 课程：${session.subject}`,
    `- 来源：${session.source === 'cloud' ? '云端' : '本地'}${cleanModel ? ` · ${cleanModel}` : ''}`,
    `- 更新时间：${new Date(session.updatedAt).toLocaleString('zh-CN')}`,
    '',
    '---',
    '',
  ]

  for (const msg of messages) {
    if (msg.kind === 'notice') continue
    lines.push(
      msg.kind === 'compact'
        ? '### 上下文摘要'
        : msg.role === 'user'
          ? '### 提问'
          : '### 回答',
    )
    lines.push('')
    lines.push(msg.content.trim())
    lines.push('')
  }

  return lines.join('\n')
}
