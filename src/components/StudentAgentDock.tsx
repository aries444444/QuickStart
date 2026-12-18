import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowUp,
  BookOpen,
  BookmarkPlus,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  FileText,
  Highlighter,
  History,
  Laptop,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  NotebookPen,
  PanelRight,
  Pencil,
  Pin,
  PinOff,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  Wrench,
  X,
} from 'lucide-react'
import {
  agentApi,
  compressCourseMapWithAi,
  loadAgentBaseUrl,
  loadAgentRunTarget,
  loadByokConfig,
  saveAgentBaseUrl,
  saveAgentRunTarget,
  saveByokConfig,
  streamByokCloudChat,
  streamQuickStartAgent,
  type AgentHealth,
  type AgentMessage,
  type AgentModelEntry,
  type AgentRunTarget,
  type AgentTraceEvent,
  type AgentTrainingStatus,
  type ByokConfig,
} from '../api/agentClient'
import {
  deleteArchivedConversation,
  formatConversationMarkdown,
  groupConversationsByTime,
  loadChatArchive,
  matchesConversationQuery,
  mergeRemoteSessionsIntoArchive,
  saveConversationMessages,
  setLastActiveConversationId,
  updateArchivedConversationMeta,
  upsertArchivedConversation,
  type ArchivedConversation,
} from '../lib/chatArchive'
import { saveExportFile } from '../lib/export'
import { formatRagPromptContext, retrieveCourseContext } from '../lib/courseRag'
import {
  advanceReviewTopic,
  buildAdaptivePromptContext,
  buildCourseLearnerProfile,
  clearCourseTelemetry,
  dismissSuggestionTip,
  formatStudyDuration,
  recordStudyQuestionTopic,
  saveCourseMap,
} from '../lib/learnerTelemetry'
import { AiModelConfigFields } from './AiModelConfigFields'
import { renderMarkdownWithMath } from '../lib/markdownMath'
import { getDocumentReadingState } from '../lib/storage'
import type {
  AppSettings,
  CourseFolder,
  CourseNote,
  DocumentAnnotation,
  DocumentItem,
} from '../types'

type DockSubTab = 'chat' | 'profile' | 'history' | 'settings'

export interface StudentAgentDockProps {
  open: boolean
  pinned: boolean
  allowPin?: boolean
  onTogglePin: () => void
  onClose: () => void
  /** Strictly read-only QuickStart workspace data for adaptive personalization */
  activeFolder: CourseFolder | null
  documents: DocumentItem[]
  notes: CourseNote[]
  annotationsMap: Record<string, DocumentAnnotation[]>
  activeDoc?: DocumentItem | null
  qsSettings: AppSettings
  onSaveToNewNote?: (payload: { title: string; content: string; folderId: string }) => void
  onSaveToPageAnnotation?: (payload: {
    docId: string
    pageNumber: number
    quote: string
    comment: string
  }) => void
  onNotify?: (text: string, type?: 'info' | 'success' | 'error') => void
}

export function StudentAgentDock({
  open,
  pinned,
  allowPin = true,
  onTogglePin,
  onClose,
  activeFolder,
  documents,
  notes,
  annotationsMap,
  activeDoc,
  qsSettings,
  onSaveToNewNote,
  onSaveToPageAnnotation,
  onNotify,
}: StudentAgentDockProps) {
  const [baseUrl, setBaseUrl] = useState<string>(() => loadAgentBaseUrl())
  const [baseUrlInput, setBaseUrlInput] = useState<string>(() => loadAgentBaseUrl())
  const [runTarget, setRunTarget] = useState<AgentRunTarget>(() => loadAgentRunTarget())
  const [byok, setByok] = useState<ByokConfig>(() => loadByokConfig(qsSettings))
  const [subTab, setSubTab] = useState<DockSubTab>('chat')
  const [width, setWidth] = useState<number>(416)

  const [health, setHealth] = useState<AgentHealth | null>(null)
  const [sessions, setSessions] = useState<ArchivedConversation[]>(() => loadChatArchive().sessions)
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    const store = loadChatArchive()
    const target = store.sessions.find(
      (s) => s.id === store.lastActiveSessionId && !s.archived,
    )
    return target?.id ?? null
  })
  const [messages, setMessages] = useState<AgentMessage[]>(() => {
    const store = loadChatArchive()
    const target = store.sessions.find(
      (s) => s.id === store.lastActiveSessionId && !s.archived,
    )
    return target ? (store.messagesBySession[target.id] ?? []) : []
  })
  const [models, setModels] = useState<AgentModelEntry[]>([])
  const [training, setTraining] = useState<AgentTrainingStatus | null>(null)

  const [historyQuery, setHistoryQuery] = useState('')
  const [historyFilter, setHistoryFilter] = useState<'all' | 'course' | 'archived'>('all')
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')

  const [attachDocContext, setAttachDocContext] = useState<boolean>(false)
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [distillMenu, setDistillMenu] = useState<{ msgId: string; selectedText: string } | null>(
    null,
  )
  const [compressingMap, setCompressingMap] = useState(false)
  const [telemetryTick, setTelemetryTick] = useState(0)

  const [draftModels, setDraftModels] = useState<AgentModelEntry[] | null>(null)
  const [savingModels, setSavingModels] = useState(false)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [testMap, setTestMap] = useState<Record<string, string>>({})

  const abortRef = useRef<AbortController | null>(null)
  const sendingRef = useRef<boolean>(false)
  const messagesRef = useRef<AgentMessage[]>(messages)
  const skipNextHistoryFetchRef = useRef<string | null>(null)
  const bottomRef = useRef<HTMLDivElement | null>(null)
  const draggingWidthRef = useRef(false)
  const prevUserSelectRef = useRef<string>('')

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  const courseName = activeFolder?.name || '综合学习'

  // Live refresh when DocumentReader writes new dwell/revisit/lookup telemetry
  useEffect(() => {
    const onTelemetry = () => setTelemetryTick((n) => n + 1)
    window.addEventListener('qs-telemetry-updated', onTelemetry)
    return () => window.removeEventListener('qs-telemetry-updated', onTelemetry)
  }, [])

  // Build transparent local Learner Profile & Dot-style proactive suggestions
  const learnerProfile = useMemo(
    () => {
      void telemetryTick
      return buildCourseLearnerProfile({
        folder: activeFolder,
        documents,
        notes,
        annotationsMap,
      })
    },
    [activeFolder, documents, notes, annotationsMap, telemetryTick],
  )

  // Inherit QuickStart global AI settings whenever user updates them and hasn't set a custom dock key
  useEffect(() => {
    setByok((prev) => {
      if (prev.apiKey.trim()) return prev
      return loadByokConfig(qsSettings)
    })
  }, [qsSettings])

  // Reset opt-in doc attachment whenever active document changes or closes
  useEffect(() => {
    setAttachDocContext(false)
  }, [activeDoc?.id])

  // Abort active SSE stream on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const refreshBackend = useCallback(
    async (targetBase = baseUrl) => {
      try {
        const [h, sRes, mRes, tRes] = await Promise.all([
          agentApi.health(targetBase).catch(() => null),
          agentApi.listSessions(targetBase).catch(() => null),
          agentApi.listModels(targetBase).catch(() => null),
          agentApi.trainingStatus(targetBase).catch(() => null),
        ])
        setHealth(h)
        if (mRes) setModels(mRes.models)
        setTraining(tRes)

        if (sRes?.sessions) {
          const merged = mergeRemoteSessionsIntoArchive(sRes.sessions)
          setSessions(merged.sessions)
        } else {
          setSessions(loadChatArchive().sessions)
        }
      } catch {
        setHealth(null)
        setSessions(loadChatArchive().sessions)
      }
    },
    [baseUrl],
  )

  useEffect(() => {
    if (open) {
      void refreshBackend()
    }
  }, [open, refreshBackend])

  useEffect(() => {
    setLastActiveConversationId(activeSessionId)
    if (!activeSessionId) {
      setMessages([])
      return
    }
    if (skipNextHistoryFetchRef.current === activeSessionId) {
      skipNextHistoryFetchRef.current = null
      return
    }
    const localCached = loadChatArchive().messagesBySession[activeSessionId] ?? []
    setMessages(localCached)
    if (activeSessionId.startsWith('byok-')) {
      return
    }
    let cancelled = false
    agentApi
      .getMessages(baseUrl, activeSessionId)
      .then((res) => {
        if (!cancelled && res.messages.length > 0) {
          setMessages(res.messages)
          const updated = saveConversationMessages(activeSessionId, res.messages)
          setSessions(updated.sessions)
        }
      })
      .catch(() => {
        // Keep local cached archive messages seamlessly when backend is offline
      })
    return () => {
      cancelled = true
    }
  }, [baseUrl, activeSessionId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, streaming])

  // Safe left-edge resize handle
  useEffect(() => {
    const restoreSelection = () => {
      if (draggingWidthRef.current) {
        draggingWidthRef.current = false
        document.body.style.userSelect = prevUserSelectRef.current
      }
    }
    const onMove = (e: MouseEvent) => {
      if (!draggingWidthRef.current) return
      const maxAllowed = Math.max(340, Math.min(620, Math.floor(window.innerWidth * 0.52)))
      const next = Math.min(maxAllowed, Math.max(340, window.innerWidth - e.clientX))
      setWidth(next)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', restoreSelection)
    return () => {
      restoreSelection()
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', restoreSelection)
    }
  }, [])

  const currentReadingPage = useMemo(() => {
    if (!activeDoc) return undefined
    return getDocumentReadingState(activeDoc.id)?.pageNumber
  }, [activeDoc, telemetryTick])

  const docExcerpt = useMemo(() => {
    if (!activeDoc) return ''
    if (activeDoc.extractedPages) {
      const targetPage = currentReadingPage ?? 1
      const pageOrder = [targetPage, targetPage - 1, targetPage + 1].filter(
        (p) => p > 0 && activeDoc.extractedPages?.[p],
      )
      const fallbackOrder = Object.keys(activeDoc.extractedPages)
        .map(Number)
        .sort((a, b) => a - b)
        .slice(0, 3)
      const pick = pageOrder.length ? pageOrder : fallbackOrder
      const joined = pick
        .map((p) => `[P${p}] ${(activeDoc.extractedPages?.[p] || '').slice(0, 480)}`)
        .join('\n')
      if (joined.trim()) return joined.slice(0, 1400)
    }
    if (activeDoc.rawText) return activeDoc.rawText.slice(0, 1400)
    return ''
  }, [activeDoc, currentReadingPage])

  if (!open) return null

  const activeModels = draftModels ?? models
  const hasBackendCloudKey = models.some(
    (m) => m.enabled && m.role !== 'student' && Boolean(m.hasApiKey),
  )

  const handleNewChat = () => {
    if (streaming) abortRef.current?.abort()
    setActiveSessionId(null)
    setMessages([])
    setSubTab('chat')
  }

  const handleSend = async (overridePrompt?: string) => {
    const rawText = (overridePrompt ?? input).trim()
    if (!rawText || streaming || sendingRef.current) return
    sendingRef.current = true

    const adaptiveCtx = buildAdaptivePromptContext(learnerProfile, activeDoc, currentReadingPage)

    // Pure-frontend Zero-Backend Course RAG (Okapi BM25 across all docs, notes & annotations in this course)
    const ragResult = retrieveCourseContext({
      query: rawText,
      folderId: activeFolder?.id ?? '',
      documents,
      notes,
      annotationsMap,
      glossary: activeFolder?.glossary,
      activeDocId: activeDoc?.id,
      topK: 4,
    })
    const ragPromptBlock = formatRagPromptContext(ragResult)
    const fullAdaptiveCtx = [adaptiveCtx, ragPromptBlock].filter(Boolean).join('\n\n')

    // Silently record meaningful questions into the spaced-review ledger (non-intrusive)
    if (!overridePrompt) {
      recordStudyQuestionTopic(
        learnerProfile.folderId,
        rawText,
        activeDoc
          ? `${activeDoc.title}${currentReadingPage ? ` P${currentReadingPage}` : ''}`
          : undefined,
      )
    }

    let enrichedMessage = rawText
    if (attachDocContext && activeDoc) {
      const ctxHeader = docExcerpt
        ? `【当前 QuickStart 阅读文档：${activeDoc.title}${currentReadingPage ? ` P${currentReadingPage}` : ''}】\n${docExcerpt}\n\n【我的问题】\n`
        : `【当前 QuickStart 阅读文档：${activeDoc.title}】\n`
      enrichedMessage = `${ctxHeader}${rawText}`
    }

    // Decide execution route cleanly:
    // - 'local' -> local ScholarFlow backend (:8765) pinned to local self-trained model
    // - 'cloud' -> if backend online & has a configured cloud model key -> backend cloud pool ('auto');
    //              otherwise -> BYOK direct streaming straight from browser (works with 0 Python backend!)
    const useByokDirect = runTarget === 'cloud' && !(health?.ok && hasBackendCloudKey)

    if (
      useByokDirect &&
      !byok.apiKey.trim() &&
      !/localhost|127\.0\.0\.1/i.test(byok.baseUrl)
    ) {
      sendingRef.current = false
      setSubTab('settings')
      onNotify?.(
        '云端模式需先在「设置」填入 API Key（支持 Gemini / OpenAI / DeepSeek / 硅基流动）',
        'info',
      )
      return
    }

    const safeTitle = rawText.replace(/\s+/g, ' ').trim().slice(0, 40) || '新对话'
    const safeSubject = courseName.replace(/\s+/g, ' ').trim().slice(0, 64) || '综合学习'
    const now = new Date().toISOString()
    let sessionId = activeSessionId

    if (useByokDirect) {
      if (!sessionId || !sessionId.startsWith('byok-')) {
        sessionId = `byok-${Date.now()}`
        const created: ArchivedConversation = {
          id: sessionId,
          title: safeTitle,
          subject: safeSubject,
          mode: 'explain',
          source: 'cloud',
          modelUsed: byok.model,
          createdAt: now,
          updatedAt: now,
        }
        skipNextHistoryFetchRef.current = sessionId
        setActiveSessionId(sessionId)
        const updated = upsertArchivedConversation(created, [])
        setSessions(updated.sessions)
      }
    } else {
      if (!sessionId || sessionId.startsWith('byok-')) {
        try {
          const created = await agentApi.createSession(baseUrl, {
            title: safeTitle,
            subject: safeSubject,
            mode: 'explain',
          })
          sessionId = created.id
          skipNextHistoryFetchRef.current = created.id
          setActiveSessionId(created.id)
          const updated = upsertArchivedConversation(
            {
              ...created,
              source: runTarget === 'cloud' ? 'cloud' : 'local',
            },
            [],
          )
          setSessions(updated.sessions)
        } catch (err) {
          sendingRef.current = false
          const detail = err instanceof Error ? err.message : '连接失败'
          const isNetworkErr = /Failed to fetch|NetworkError|ECONNREFUSED|Load failed/i.test(
            detail,
          )
          onNotify?.(
            runTarget === 'local'
              ? isNetworkErr
                ? `未检测到本机模型服务 (${baseUrl})，请先启动 student-agent 或切换到「云端」`
                : `本机服务请求失败：${detail.slice(0, 120)}`
              : `云端模型服务请求失败：${detail.slice(0, 120)}`,
            'error',
          )
          return
        }
      }
    }

    const userMsg: AgentMessage = {
      id: `u-${Date.now()}`,
      sessionId,
      role: 'user',
      content: rawText,
      trace: [],
      createdAt: now,
    }
    const asstId = `a-${Date.now()}`
    const asstMsg: AgentMessage = {
      id: asstId,
      sessionId,
      role: 'assistant',
      content: '',
      trace: [],
      createdAt: now,
    }

    const prevMessagesForByok = [...messages, userMsg].map((m) => ({
      role: m.role,
      content: m.id === userMsg.id ? enrichedMessage : m.content,
    }))

    const initialNextMessages = [...messages, userMsg, asstMsg]
    messagesRef.current = initialNextMessages
    setInput('')
    setSubTab('chat')
    setMessages(initialNextMessages)
    // Persist user prompt immediately so it is never lost even if app closes mid-stream
    const afterSendArchive = saveConversationMessages(sessionId, [...messages, userMsg])
    setSessions(afterSendArchive.sessions)
    setStreaming(true)

    const ctrl = new AbortController()
    abortRef.current = ctrl
    let finalModelUsed: string | undefined = useByokDirect ? byok.model : undefined

    const upsertTrace = (evt: AgentTraceEvent) => {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== asstId) return m
          const idx = m.trace.findIndex((t) => t.id === evt.id)
          const trace =
            idx >= 0
              ? m.trace.map((t, i) => (i === idx ? { ...t, ...evt } : t))
              : [...m.trace, evt]
          return { ...m, trace }
        }),
      )
    }

    const callbacks = {
      onRoute: (d: {
        modelId: string
        modelName: string
        provider: string
        reason: string
        taskType: string
      }) =>
        upsertTrace({
          id: 'route',
          kind: 'route',
          title: `${d.modelName}`,
          detail: `${d.provider} · ${d.reason}`,
          status: 'done',
        }),
      onStep: (d: { id: string; title: string; status: 'running' | 'done'; detail?: string }) =>
        upsertTrace({
          id: d.id,
          kind: 'step',
          title: d.title,
          detail: d.detail,
          status: d.status,
        }),
      onToolCall: (d: { id: string; name: string; args: Record<string, unknown> }) =>
        upsertTrace({
          id: `tool-${d.id}`,
          kind: 'tool_call',
          title: `调用工具: ${d.name}`,
          detail: JSON.stringify(d.args),
          status: 'running',
        }),
      onToolResult: (d: { id: string; name: string; summary: string; ok: boolean }) =>
        upsertTrace({
          id: `tool-${d.id}`,
          kind: 'tool_result',
          title: `${d.name}`,
          detail: d.summary,
          status: d.ok ? 'done' : 'error',
        }),
      onToken: (d: { text: string }) =>
        setMessages((prev) =>
          prev.map((m) => (m.id === asstId ? { ...m, content: m.content + d.text } : m)),
        ),
      onDone: (d: { messageId: string; fullText: string; modelUsed: string }) => {
        if (d.modelUsed) finalModelUsed = d.modelUsed
        setMessages((prev) => {
          const next = prev.map((m) =>
            m.id === asstId
              ? {
                  ...m,
                  id: d.messageId || m.id,
                  content: d.fullText || m.content,
                  modelUsed: d.modelUsed,
                }
              : m,
          )
          messagesRef.current = next
          if (sessionId) {
            const archived = saveConversationMessages(sessionId, next, d.modelUsed)
            setSessions(archived.sessions)
          }
          return next
        })
      },
      onError: (msg: string) =>
        setMessages((prev) => {
          const next = prev.map((m) =>
            m.id === asstId ? { ...m, content: m.content || `请求出错：${msg}` } : m,
          )
          messagesRef.current = next
          return next
        }),
    }

    try {
      if (ragResult.hits.length > 0) {
        upsertTrace({
          id: 'local-course-rag',
          kind: 'tool_result',
          title: `课程资料检索 (${ragResult.hits.length} 处 · ${ragResult.elapsedMs}ms)`,
          detail: ragResult.hits
            .map((h, i) => `[${i + 1}] ${h.chunk.citationLabel} — ${h.chunk.text.slice(0, 72)}...`)
            .join('\n'),
          status: 'done',
        })
      }
      if (useByokDirect) {
        await streamByokCloudChat(
          byok,
          prevMessagesForByok,
          fullAdaptiveCtx,
          callbacks,
          ctrl.signal,
        )
      } else {
        // Inject compact adaptive + RAG context quietly for local backend too
        const backendRagHint = ragResult.hits.length
          ? `\n[课程出处] ${ragResult.hits.map((h) => `${h.chunk.citationLabel}: ${h.chunk.text.slice(0, 140)}`).join(' | ').slice(0, 600)}`
          : ''
        const backendMsg = adaptiveCtx || backendRagHint
          ? `${enrichedMessage}\n\n[学习画像参考] ${adaptiveCtx.replace(/\n+/g, ' | ').slice(0, 500)}${backendRagHint}`
          : enrichedMessage
        await streamQuickStartAgent(
          baseUrl,
          {
            sessionId,
            message: backendMsg,
            mode: 'explain',
            modelOverride: runTarget === 'local' ? 'student-tuned' : 'auto',
            subject: safeSubject,
            docIds: [],
          },
          callbacks,
          ctrl.signal,
        )
        void refreshBackend()
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setMessages((prev) => {
          const next = prev.map((m) =>
            m.id === asstId
              ? {
                  ...m,
                  content:
                    m.content ||
                    `${err instanceof Error ? err.message : '请求失败，请检查「设置」中的模型配置'}`,
                }
              : m,
          )
          messagesRef.current = next
          return next
        })
      }
    } finally {
      // Guarantee completed, partial (stopped), or error turns are archived locally
      if (sessionId) {
        const cleanMsgs = messagesRef.current.filter(
          (m) => m.role === 'user' || m.content.trim().length > 0,
        )
        const archived = saveConversationMessages(sessionId, cleanMsgs, finalModelUsed)
        setSessions(archived.sessions)
      }
      sendingRef.current = false
      setStreaming(false)
      abortRef.current = null
    }
  }

  const handleCompressCourseMap = async () => {
    setCompressingMap(true)
    try {
      const summaryMarkdown = await compressCourseMapWithAi(
        byok,
        learnerProfile.courseName,
        learnerProfile.localCourseDigest,
      )
      saveCourseMap({
        folderId: learnerProfile.folderId,
        summaryMarkdown,
        generatedBy: 'ai',
        updatedAt: new Date().toISOString(),
      })
      onNotify?.(`已用云端模型压缩「${learnerProfile.courseName}」核心知识地图`, 'success')
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : '压缩失败', 'error')
    } finally {
      setCompressingMap(false)
    }
  }

  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? null
  const archiveMessages = subTab === 'history' ? loadChatArchive().messagesBySession : {}
  const activeCount = sessions.filter((s) => !s.archived).length
  const courseCount = sessions.filter((s) => !s.archived && s.subject === courseName).length
  const archivedCount = sessions.filter((s) => Boolean(s.archived)).length

  const filteredSessions =
    subTab === 'history'
      ? sessions.filter((s) => {
          if (historyFilter === 'archived') {
            if (!s.archived) return false
          } else {
            if (s.archived) return false
            if (historyFilter === 'course' && s.subject !== courseName) return false
          }
          return matchesConversationQuery(s, archiveMessages[s.id], historyQuery)
        })
      : []
  const groupedSessions =
    subTab === 'history'
      ? groupConversationsByTime(filteredSessions, {
          showArchivedOnly: historyFilter === 'archived',
        })
      : []

  const handleExportSession = async (s: ArchivedConversation) => {
    let msgs = loadChatArchive().messagesBySession[s.id] ?? []
    if (msgs.length === 0 && !s.id.startsWith('byok-')) {
      try {
        const res = await agentApi.getMessages(baseUrl, s.id)
        msgs = res.messages
      } catch {
        // Fallback to empty
      }
    }
    if (msgs.length === 0) {
      onNotify?.('该对话暂无可导出的消息', 'info')
      return
    }
    const md = formatConversationMarkdown(s, msgs)
    const res = await saveExportFile({
      fileName: `${s.title.slice(0, 32)}.md`,
      content: md,
      mimeType: 'text/markdown;charset=utf-8',
      settings: qsSettings,
    })
    onNotify?.(
      res.savedPath ? `已导出至 ${res.savedPath}` : `已导出对话「${s.title}」`,
      'success',
    )
  }

  const handleCommitRename = (sessionId: string) => {
    const clean = renameDraft.trim()
    setRenamingId(null)
    if (!clean) return
    const updated = updateArchivedConversationMeta(sessionId, { title: clean })
    setSessions(updated.sessions)
  }

  const containerClass = pinned
    ? 'relative shrink-0 h-[calc(100vh-48px)] sticky top-12 border-l border-zinc-800/90 bg-[#0b0d12] flex flex-col text-zinc-100'
    : 'fixed top-12 right-0 bottom-0 z-40 border-l border-zinc-800/90 bg-[#0b0d12]/98 backdrop-blur-md shadow-[-12px_0_36px_rgba(0,0,0,0.45)] flex flex-col text-zinc-100'

  const lossPoints = training?.trainingMetrics?.lossHistory || []

  return (
    <aside className={containerClass} style={{ width: `${width}px` }}>
      {/* Left drag resize handle */}
      <div
        onMouseDown={() => {
          prevUserSelectRef.current = document.body.style.userSelect
          draggingWidthRef.current = true
          document.body.style.userSelect = 'none'
        }}
        className="absolute inset-y-0 left-0 w-1 cursor-ew-resize hover:bg-blue-500/40 transition-colors"
        title="拖拽调整面板宽度"
      />

      {/* Minimal Header */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-zinc-800/90 px-3">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`h-1.5 w-1.5 rounded-full shrink-0 ${
              runTarget === 'local'
                ? health?.localLoraReady
                  ? 'bg-emerald-400'
                  : 'bg-amber-400'
                : byok.apiKey || hasBackendCloudKey
                  ? 'bg-blue-400'
                  : 'bg-amber-400'
            }`}
          />
          <button
            type="button"
            onClick={() => setSubTab((t) => (t === 'history' ? 'chat' : 'history'))}
            className="text-xs font-semibold tracking-tight text-zinc-100 truncate hover:text-blue-300 transition-colors text-left"
            title={activeSession ? `当前对话：${activeSession.title}（点击切换历史对话）` : 'AI 导师'}
          >
            {activeSession ? activeSession.title : 'AI 导师'}
          </button>
          <span className="text-[10.5px] text-zinc-500 truncate shrink-0 max-w-[96px]">
            {courseName}
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={handleNewChat}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100 transition-colors"
            title="新建对话"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
          </button>
          {allowPin && (
            <button
              type="button"
              onClick={onTogglePin}
              className={`rounded-md p-1.5 transition-colors ${
                pinned
                  ? 'bg-blue-500/15 text-blue-300'
                  : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100'
              }`}
              title={pinned ? '切换为右侧悬浮抽屉（不挤窗）' : '固定为并排分栏'}
            >
              {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100 transition-colors"
            title="收起 (Alt+A)"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Ultra-Clean 4-Tab Navigation */}
      <div className="flex items-center justify-between border-b border-zinc-800/70 px-2.5 py-1.5 text-[11px]">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'chat', label: '对话', icon: MessageSquare },
              { id: 'profile', label: '画像', icon: Brain },
              { id: 'history', label: '历史', icon: History },
              { id: 'settings', label: '设置', icon: Settings2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon
            const active = subTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors ${
                  active
                    ? 'bg-zinc-800 text-zinc-100 font-medium'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{t.label}</span>
              </button>
            )
          })}
        </div>
        <span className="text-[10px] text-zinc-500">{pinned ? '并排分栏' : '悬浮不挤窗'}</span>
      </div>

      {/* TAB 1: Unified Natural Q&A Chat + Dot-Style Proactive Suggestions */}
      {subTab === 'chat' && (
        <>
          <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4">
            {messages.length === 0 ? (
              <div className="pt-6 space-y-5">
                <div className="text-center space-y-1">
                  <h3 className="text-[15px] font-semibold text-zinc-100">直接问就行</h3>
                  <p className="text-[12px] text-zinc-500">
                    自动结合《{courseName}》的学习画像与卡壳记录自适应解答
                  </p>
                </div>

                {/* Dot-Style Real Proactive Suggestions from Local Telemetry */}
                {learnerProfile.suggestions.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-0.5 text-[11px] text-zinc-500">
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="h-3 w-3 text-blue-400" /> 基于你近期阅读行为的强化建议
                      </span>
                      <button
                        type="button"
                        onClick={() => setSubTab('profile')}
                        className="text-zinc-400 hover:text-zinc-200"
                      >
                        查看画像 →
                      </button>
                    </div>
                    {learnerProfile.suggestions.map((sug) => (
                      <div
                        key={sug.id}
                        className="group relative rounded-xl border border-zinc-800/90 bg-zinc-900/45 p-3 hover:border-zinc-700 hover:bg-zinc-900 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (sug.reviewTopicId) {
                              advanceReviewTopic(learnerProfile.folderId, sug.reviewTopicId)
                            }
                            void handleSend(sug.prompt)
                          }}
                          className="w-full text-left pr-5"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                sug.reviewTopicId
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-blue-500/15 text-blue-300'
                              }`}
                            >
                              {sug.tag}
                            </span>
                            <span className="text-[12.5px] font-medium text-zinc-200 truncate">
                              {sug.title}
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-500 mt-1 line-clamp-2">
                            {sug.detail}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (sug.reviewTopicId) {
                              advanceReviewTopic(learnerProfile.folderId, sug.reviewTopicId)
                            }
                            dismissSuggestionTip(sug.id)
                          }}
                          className="absolute top-2.5 right-2.5 rounded p-0.5 text-zinc-600 opacity-0 group-hover:opacity-100 hover:text-zinc-300"
                          title="忽略此建议"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {[
                      {
                        title: '帮我讲透当前课程最核心的概念',
                        prompt: `请用通俗直觉加清晰公式，帮我梳理《${courseName}》里最核心的基础概念和常见易错点。`,
                      },
                      {
                        title: '一步步引导我做题（别直接给答案）',
                        prompt: `我想练一道《${courseName}》的经典题，请先出题并提示第一步思路，等我回答再往下推。`,
                      },
                    ].map((s) => (
                      <button
                        key={s.title}
                        type="button"
                        onClick={() => void handleSend(s.prompt)}
                        className="w-full text-left rounded-xl border border-zinc-800/80 bg-zinc-900/40 px-3 py-2.5 hover:border-zinc-700 hover:bg-zinc-900 transition-colors"
                      >
                        <div className="text-[12.5px] font-medium text-zinc-200">{s.title}</div>
                        <div className="text-[11px] text-zinc-500 mt-0.5 truncate">{s.prompt}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isLastStreaming = streaming && idx === messages.length - 1
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[88%] rounded-2xl bg-zinc-800/90 px-3.5 py-2 text-[13px] leading-relaxed text-zinc-100 whitespace-pre-wrap">
                        {msg.content}
                      </div>
                    </div>
                  )
                }
                return (
                  <div key={msg.id} className="group space-y-1.5">
                    <CompactTracePill trace={msg.trace} streaming={isLastStreaming} />
                    {msg.content ? (
                      <div
                        className="qs-markdown-preview text-[13.5px] leading-relaxed text-zinc-200 space-y-2 break-words"
                        dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(msg.content) }}
                      />
                    ) : isLastStreaming ? (
                      <div className="text-xs text-zinc-500 animate-pulse">正在思考...</div>
                    ) : null}
                    {!isLastStreaming && msg.content && (
                      <div
                        className={`relative flex items-center gap-2.5 pt-0.5 transition-opacity text-[11px] text-zinc-500 ${
                          distillMenu?.msgId === msg.id
                            ? 'opacity-100'
                            : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(msg.content)
                            setCopiedId(msg.id)
                            setTimeout(() => setCopiedId((c) => (c === msg.id ? null : c)), 1400)
                          }}
                          className="inline-flex items-center gap-1 hover:text-zinc-200"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" /> 已复制
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> 复制
                            </>
                          )}
                        </button>

                        {(onSaveToNewNote || (activeDoc && onSaveToPageAnnotation)) && (
                          <div className="relative">
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                // Capture highlighted snippet BEFORE button focus clears text selection
                                e.preventDefault()
                                const sel = window.getSelection()?.toString().trim() || ''
                                setDistillMenu((curr) =>
                                  curr?.msgId === msg.id
                                    ? null
                                    : { msgId: msg.id, selectedText: sel },
                                )
                              }}
                              className="inline-flex items-center gap-1 hover:text-zinc-200"
                              title="沉淀为当前页批注或独立新笔记（划选文字可只存选中片段）"
                            >
                              <BookmarkPlus className="h-3 w-3" /> 沉淀
                            </button>

                            {distillMenu?.msgId === msg.id && (
                              <div className="absolute bottom-6 left-0 z-30 w-52 rounded-xl border border-zinc-700/90 bg-[#12151e] p-1.5 shadow-2xl">
                                <div className="flex items-center justify-between px-2 py-1 text-[10px] text-zinc-400">
                                  <span>
                                    {distillMenu.selectedText
                                      ? `沉淀选中片段 (${distillMenu.selectedText.length} 字)`
                                      : '沉淀整条回答'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setDistillMenu(null)}
                                    className="rounded p-0.5 hover:bg-zinc-800 hover:text-zinc-200"
                                  >
                                    <X className="h-2.5 w-2.5" />
                                  </button>
                                </div>

                                {activeDoc && onSaveToPageAnnotation && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const body = distillMenu.selectedText || msg.content.trim()
                                      const prevUser = messages[idx - 1]?.role === 'user'
                                        ? messages[idx - 1].content.trim()
                                        : ''
                                      onSaveToPageAnnotation({
                                        docId: activeDoc.id,
                                        pageNumber: currentReadingPage ?? 1,
                                        quote: prevUser
                                          ? `AI 点拨：${prevUser.slice(0, 60)}`
                                          : `AI 点拨 · P${currentReadingPage ?? 1}`,
                                        comment: body,
                                      })
                                      setDistillMenu(null)
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11.5px] text-zinc-200 hover:bg-zinc-800 transition-colors"
                                  >
                                    <Highlighter className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                                    <span className="truncate">
                                      钉到当前页批注 (P{currentReadingPage ?? 1})
                                    </span>
                                  </button>
                                )}

                                {onSaveToNewNote && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const body = distillMenu.selectedText || msg.content.trim()
                                      const prevUser = messages[idx - 1]?.role === 'user'
                                        ? messages[idx - 1].content.replace(/\s+/g, ' ').trim()
                                        : ''
                                      const noteTitle =
                                        (prevUser || activeSession?.title || 'AI 学习沉淀').slice(
                                          0,
                                          28,
                                        )
                                      const md = prevUser
                                        ? `> 问题：${prevUser}\n\n${body}`
                                        : body
                                      onSaveToNewNote({
                                        folderId: activeFolder?.id ?? '',
                                        title: noteTitle,
                                        content: md,
                                      })
                                      setDistillMenu(null)
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11.5px] text-zinc-200 hover:bg-zinc-800 transition-colors"
                                  >
                                    <NotebookPen className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                                    <span>存为独立新笔记</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {msg.modelUsed && <span className="font-mono">{msg.modelUsed}</span>}
                      </div>
                    )}
                  </div>
                )
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Ultra-Minimal Floating Composer: ONLY [本地 | 云端] + Send */}
          <div className="shrink-0 border-t border-zinc-800/80 bg-[#0b0d12] p-2.5 space-y-2">
            {activeDoc && (
              <label className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/70 px-2.5 py-0.5 text-[11px] text-zinc-300 cursor-pointer max-w-full">
                <input
                  type="checkbox"
                  checked={attachDocContext}
                  onChange={(e) => setAttachDocContext(e.target.checked)}
                  className="accent-blue-500"
                />
                <FileText className="h-3 w-3 text-blue-400 shrink-0" />
                <span className="truncate">
                  附带当前页：{activeDoc.title}
                  {currentReadingPage ? ` P${currentReadingPage}` : ''}
                </span>
              </label>
            )}

            <div className="rounded-xl border border-zinc-800 bg-[#10131a] focus-within:border-zinc-600 transition-colors">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    void handleSend()
                  }
                }}
                placeholder="直接提问… Enter 发送，Shift+Enter 换行"
                className="w-full bg-transparent px-3 pt-2.5 pb-1 text-[13px] text-zinc-100 placeholder:text-zinc-500 outline-none resize-none max-h-36"
              />

              <div className="flex items-center justify-between gap-2 px-2.5 pb-2 pt-1">
                {/* Clean 2-way Local / Cloud switch */}
                <div className="inline-flex items-center rounded-lg bg-zinc-900 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setRunTarget('local')
                      saveAgentRunTarget('local')
                    }}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition-colors ${
                      runTarget === 'local'
                        ? 'bg-zinc-700 text-zinc-100 font-medium'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                    title="本机 RTX 4060 自训学生模型（零 API 费用、离线可用）"
                  >
                    <Laptop className="h-3 w-3" />
                    本地
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRunTarget('cloud')
                      saveAgentRunTarget('cloud')
                    }}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition-colors ${
                      runTarget === 'cloud'
                        ? 'bg-blue-600/80 text-white font-medium'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                    title="强开源云端模型池 / 直连 BYOK（复杂推导更精准）"
                  >
                    <Cloud className="h-3 w-3" />
                    云端
                  </button>
                </div>

                {streaming ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="h-7 w-7 rounded-full bg-zinc-100 text-zinc-900 flex items-center justify-center hover:opacity-85"
                    title="停止"
                  >
                    <Square className="h-2.5 w-2.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!input.trim()}
                    onClick={() => void handleSend()}
                    className="h-7 w-7 rounded-full bg-zinc-100 text-zinc-900 flex items-center justify-center disabled:opacity-25 hover:opacity-90"
                    title="发送"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* TAB 2: Transparent Local Learner Profile & Course Compression */}
      {subTab === 'profile' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-200">《{courseName}》本地学习画像</span>
            <button
              type="button"
              onClick={() => {
                clearCourseTelemetry(learnerProfile.folderId)
                onNotify?.(`已清空《${courseName}》的行为统计记录`, 'info')
              }}
              className="text-[11px] text-zinc-500 hover:text-rose-400"
            >
              清空记录
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5">
              <div className="text-[10.5px] text-zinc-500">有效专注</div>
              <div className="text-sm font-semibold text-zinc-100 mt-0.5">
                {learnerProfile.totalActiveSeconds > 0
                  ? formatStudyDuration(learnerProfile.totalActiveSeconds)
                  : '刚开始'}
              </div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5">
              <div className="text-[10.5px] text-zinc-500">已读进度</div>
              <div className="text-sm font-semibold text-zinc-100 mt-0.5">
                {learnerProfile.docsTouched}/{learnerProfile.totalDocs}
              </div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5">
              <div className="text-[10.5px] text-zinc-500">疑问批注</div>
              <div className="text-sm font-semibold text-zinc-100 mt-0.5">
                {learnerProfile.questionAnnotations.length}
              </div>
            </div>
          </div>

          {/* Struggle / Hotspot Pages */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-2.5 space-y-2">
            <div className="text-[11.5px] font-medium text-zinc-300">高停留 / 卡壳页面</div>
            {learnerProfile.hotspotPages.length === 0 ? (
              <p className="text-[11px] text-zinc-500">
                正常阅读 PDF、划词翻译或回翻页面时，这里会自动记录你的卡壳热点（纯本地存储）。
              </p>
            ) : (
              learnerProfile.hotspotPages.map((h) => (
                <button
                  key={`${h.docId}-${h.pageNumber}`}
                  type="button"
                  onClick={() =>
                    void handleSend(
                      `我在《${courseName}》「${h.docTitle}」第 ${h.pageNumber} 页停留较久（有效 ${formatStudyDuration(h.activeSeconds)}，回翻 ${h.revisits} 次，查词 ${h.lookups} 次），请帮我用直觉讲透这一页并出 1 道自测题。`,
                    )
                  }
                  className="w-full text-left rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-2 hover:border-zinc-700 transition-colors"
                >
                  <div className="text-xs font-medium text-zinc-200 truncate">
                    {h.docTitle} · 第 {h.pageNumber} 页
                  </div>
                  <div className="text-[10.5px] text-zinc-500 mt-0.5">
                    停留 {formatStudyDuration(h.activeSeconds)} · 回翻 {h.revisits} 次 · 查词{' '}
                    {h.lookups} 次
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Top Lookup Terms */}
          {learnerProfile.topLookups.length > 0 && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-2.5 space-y-1.5">
              <div className="text-[11.5px] font-medium text-zinc-300">高频查词 / 听读概念</div>
              <div className="flex flex-wrap gap-1.5">
                {learnerProfile.topLookups.map((item) => (
                  <button
                    key={item.term}
                    type="button"
                    onClick={() =>
                      void handleSend(
                        `我在《${courseName}》里多次查到「${item.term}」，请简洁讲清它的含义、几何/学科直觉和常见考法。`,
                      )
                    }
                    className="rounded-md border border-zinc-800 bg-zinc-950/70 px-2 py-0.5 text-[11px] text-zinc-300 hover:border-blue-500/40 hover:text-blue-200"
                  >
                    {item.term} <span className="text-zinc-500">×{item.count}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Compressed Course Map */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-zinc-300">
                <BookOpen className="h-3.5 w-3.5 text-blue-400" />
                本课压缩知识地图
              </span>
              <button
                type="button"
                disabled={compressingMap}
                onClick={() => void handleCompressCourseMap()}
                className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10.5px] text-blue-300 hover:bg-blue-500/20 disabled:opacity-40"
              >
                {compressingMap ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                {compressingMap ? '压缩中...' : 'AI 精炼'}
              </button>
            </div>
            <div
              className="qs-markdown-preview max-h-56 overflow-y-auto text-[11.5px] leading-relaxed text-zinc-400 space-y-1.5"
              dangerouslySetInnerHTML={{
                __html: renderMarkdownWithMath(
                  learnerProfile.aiCourseMap?.summaryMarkdown || learnerProfile.localCourseDigest,
                ),
              }}
            />
          </div>
        </div>
      )}

      {/* TAB 3: Agent-Platform Conversation Manager */}
      {subTab === 'history' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Top Search + New Chat */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                placeholder="搜索对话、课程或内容..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-7 text-[11.5px] text-zinc-200 placeholder-zinc-500 outline-none focus:border-zinc-600"
              />
              {historyQuery && (
                <button
                  type="button"
                  onClick={() => setHistoryQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={handleNewChat}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-2.5 py-1.5 text-[11px] font-medium text-zinc-950 hover:bg-white transition-colors"
            >
              <MessageSquarePlus className="h-3 w-3" />
              新对话
            </button>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 text-[11px]">
            {(
              [
                { id: 'all', label: `全部 ${activeCount}` },
                { id: 'course', label: `${courseName} ${courseCount}` },
                { id: 'archived', label: `已归档 ${archivedCount}` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setHistoryFilter(f.id)}
                className={`rounded-md px-2 py-1 transition-colors truncate max-w-[140px] ${
                  historyFilter === f.id
                    ? 'bg-zinc-800 text-zinc-100 font-medium'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Grouped Conversation List */}
          {groupedSessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
              {historyQuery
                ? '没有匹配的对话'
                : historyFilter === 'archived'
                  ? '暂无已归档对话'
                  : '暂无历史对话，发送消息后会自动存档'}
            </div>
          ) : (
            <div className="space-y-3">
              {groupedSessions.map(({ group, items }) => (
                <div key={group} className="space-y-1.5">
                  <div className="px-1 text-[10.5px] font-medium text-zinc-500">{group}</div>
                  {items.map((s) => {
                    const isActive = s.id === activeSessionId
                    const isRenaming = renamingId === s.id
                    return (
                      <div
                        key={s.id}
                        onClick={() => {
                          if (isRenaming) return
                          abortRef.current?.abort()
                          setActiveSessionId(s.id)
                          setSubTab('chat')
                        }}
                        className={`group rounded-xl border px-3 py-2 cursor-pointer transition-colors ${
                          isActive
                            ? 'border-zinc-700 bg-zinc-800/80'
                            : 'border-zinc-800/70 bg-zinc-900/40 hover:bg-zinc-900'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            {isRenaming ? (
                              <input
                                autoFocus
                                value={renameDraft}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onBlur={() => handleCommitRename(s.id)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault()
                                    handleCommitRename(s.id)
                                  } else if (e.key === 'Escape') {
                                    setRenamingId(null)
                                  }
                                }}
                                className="w-full rounded border border-zinc-600 bg-zinc-950 px-1.5 py-0.5 text-xs text-zinc-100 outline-none"
                              />
                            ) : (
                              <div className="flex items-center gap-1.5 min-w-0">
                                {s.pinned && (
                                  <Pin className="h-2.5 w-2.5 shrink-0 text-blue-400" />
                                )}
                                <span className="text-xs font-medium text-zinc-200 truncate">
                                  {s.title}
                                </span>
                              </div>
                            )}
                            <div className="mt-1 flex items-center gap-1.5 text-[10.5px] text-zinc-500 truncate">
                              <span className="truncate max-w-[96px]">{s.subject}</span>
                              <span>·</span>
                              <span>{s.source === 'cloud' ? '云端' : '本地'}</span>
                              {s.modelUsed && (
                                <>
                                  <span>·</span>
                                  <span className="truncate font-mono max-w-[110px]">
                                    {s.modelUsed}
                                  </span>
                                </>
                              )}
                              {typeof s.messageCount === 'number' && s.messageCount > 0 && (
                                <>
                                  <span>·</span>
                                  <span className="shrink-0">{s.messageCount} 条</span>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Hover Action Bar */}
                          {!isRenaming && (
                            <div
                              className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {!s.archived && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = updateArchivedConversationMeta(s.id, {
                                      pinned: !s.pinned,
                                    })
                                    setSessions(updated.sessions)
                                  }}
                                  className={`rounded p-1 hover:bg-zinc-800 ${
                                    s.pinned ? 'text-blue-400' : 'text-zinc-400 hover:text-zinc-200'
                                  }`}
                                  title={s.pinned ? '取消置顶' : '置顶'}
                                >
                                  {s.pinned ? (
                                    <PinOff className="h-3 w-3" />
                                  ) : (
                                    <Pin className="h-3 w-3" />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingId(s.id)
                                  setRenameDraft(s.title)
                                }}
                                className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                                title="重命名"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextArchived = !s.archived
                                  const updated = updateArchivedConversationMeta(s.id, {
                                    archived: nextArchived,
                                    ...(nextArchived ? { pinned: false } : {}),
                                  })
                                  setSessions(updated.sessions)
                                  if (nextArchived && activeSessionId === s.id) {
                                    setActiveSessionId(null)
                                    setMessages([])
                                  }
                                  onNotify?.(
                                    nextArchived ? '已归档该对话' : '已恢复到对话列表',
                                    'info',
                                  )
                                }}
                                className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                                title={s.archived ? '取消归档' : '归档'}
                              >
                                {s.archived ? (
                                  <ArchiveRestore className="h-3 w-3" />
                                ) : (
                                  <Archive className="h-3 w-3" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleExportSession(s)}
                                className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                                title="导出 Markdown"
                              >
                                <Download className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!s.id.startsWith('byok-')) {
                                    await agentApi.deleteSession(baseUrl, s.id).catch(() => undefined)
                                  }
                                  const updated = deleteArchivedConversation(s.id)
                                  setSessions(updated.sessions)
                                  if (activeSessionId === s.id) {
                                    setActiveSessionId(null)
                                    setMessages([])
                                  }
                                }}
                                className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400"
                                title="删除"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Settings (BYOK Cloud Direct + Optional Local Model Service) */}
      {subTab === 'settings' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* BYOK Cloud Direct Config (works with ZERO Python backend!) */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-200">云端 API</span>
              <button
                type="button"
                onClick={() => {
                  const saved = saveByokConfig(byok)
                  setByok(saved)
                  onNotify?.('云端 API 配置已保存', 'success')
                }}
                className="rounded-md bg-blue-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-blue-500"
              >
                保存
              </button>
            </div>
            <AiModelConfigFields
              compact
              baseUrl={byok.baseUrl}
              model={byok.model}
              apiKey={byok.apiKey}
              onChange={(patch) => setByok((p) => ({ ...p, ...patch }))}
            />
          </div>

          {/* Optional Local Backend & Self-Trained Model Status */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-200">本地服务</span>
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort()
                  const saved = saveAgentBaseUrl(baseUrlInput)
                  setBaseUrlInput(saved)
                  setBaseUrl(saved)
                  setDraftModels(null)
                  setTestMap({})
                  void refreshBackend(saved)
                }}
                className="inline-flex items-center gap-1 rounded border border-zinc-700 px-1.5 py-0.5 text-[10.5px] text-zinc-300 hover:bg-zinc-800"
              >
                <RefreshCw className="h-2.5 w-2.5" /> 重连
              </button>
            </div>
            <input
              value={baseUrlInput}
              onChange={(e) => setBaseUrlInput(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] font-mono text-zinc-300 outline-none"
            />
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>状态：{health?.ok ? '已连接' : '未连接'}</span>
              {training?.adapterReady && (
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" /> LoRA 就绪
                </span>
              )}
            </div>
            {training?.trainingMetrics && lossPoints.length >= 2 && (
              <div className="pt-1 space-y-1">
                <div className="text-[10.5px] text-zinc-500">
                  RTX 4060 微调 Loss: {training.trainingMetrics.initialLoss?.toFixed(2)} →{' '}
                  <span className="text-emerald-400">
                    {training.trainingMetrics.finalLoss?.toFixed(2)}
                  </span>
                </div>
                <DarkLossSparkline points={lossPoints} />
              </div>
            )}
          </div>

          {/* Local Backend Model Pool (only when backend is online) */}
          {health?.ok && activeModels.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-400">本机后端模型池路由</span>
                {draftModels && (
                  <button
                    type="button"
                    disabled={savingModels}
                    onClick={async () => {
                      setSavingModels(true)
                      try {
                        const res = await agentApi.saveModels(baseUrl, draftModels)
                        setModels(res.models)
                        setDraftModels(null)
                        onNotify?.('后端模型池已更新', 'success')
                      } finally {
                        setSavingModels(false)
                      }
                    }}
                    className="rounded-md bg-blue-600 px-2 py-0.5 text-[11px] text-white"
                  >
                    {savingModels ? '保存中...' : '保存池配置'}
                  </button>
                )}
              </div>
              {activeModels.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-200 truncate">{m.name}</span>
                    <button
                      type="button"
                      disabled={testingId === m.id}
                      onClick={async () => {
                        setTestingId(m.id)
                        try {
                          const r = await agentApi.testModel(baseUrl, m.id)
                          setTestMap((p) => ({
                            ...p,
                            [m.id]: r.ok ? `在线 ${r.latencyMs ?? 0}ms` : r.error || '不可达',
                          }))
                        } finally {
                          setTestingId(null)
                        }
                      }}
                      className="rounded border border-zinc-700 px-1.5 py-0.5 text-[10px] text-zinc-300 hover:bg-zinc-800"
                    >
                      {testingId === m.id ? '...' : testMap[m.id] || '测速'}
                    </button>
                  </div>
                  <input
                    type="password"
                    value={m.apiKey ?? ''}
                    onChange={(e) => {
                      const base = draftModels ?? models
                      setDraftModels(
                        base.map((x) => (x.id === m.id ? { ...x, apiKey: e.target.value } : x)),
                      )
                    }}
                    placeholder={
                      m.hasApiKey ? `已配置 (${m.apiKeyMasked || '***'})` : '可选 API Key'
                    }
                    className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] font-mono text-zinc-300 outline-none"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </aside>
  )
}

function CompactTracePill({
  trace,
  streaming,
}: {
  trace: AgentTraceEvent[]
  streaming?: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  if (!trace.length) return null

  const resultIds = new Set(trace.filter((t) => t.kind === 'tool_result').map((t) => t.id))
  const visible = trace.filter((t) => !(t.kind === 'tool_call' && resultIds.has(t.id)))

  const routeEvt = visible.find((t) => t.kind === 'route')
  const toolCount = visible.filter((t) => t.kind === 'tool_result').length
  const running = visible.find((t) => t.status === 'running')

  const label =
    streaming && running
      ? running.title
      : [routeEvt?.title, toolCount > 0 ? `${toolCount} 项工具` : null].filter(Boolean).join(' · ') ||
        `${visible.length} 步骤`

  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/90 px-2.5 py-0.5 text-[11px] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200 transition-colors"
      >
        {streaming ? (
          <Loader2 className="h-3 w-3 animate-spin text-blue-400" />
        ) : (
          <Check className="h-3 w-3 text-emerald-400" />
        )}
        <span className="truncate max-w-[290px]">{label}</span>
        {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
      </button>

      {expanded && (
        <div className="mt-1.5 rounded-xl border border-zinc-800/90 bg-zinc-900/60 px-2.5 py-2 space-y-1.5 text-[11px] text-zinc-400">
          {visible.map((item, idx) => (
            <div key={`${item.id}-${idx}`} className="flex items-start gap-1.5">
              <span className="mt-0.5 shrink-0">
                {item.kind === 'route' ? (
                  <PanelRight className="h-3 w-3 text-blue-400" />
                ) : item.kind === 'tool_call' || item.kind === 'tool_result' ? (
                  <Wrench className="h-3 w-3 text-amber-400" />
                ) : item.status === 'error' ? (
                  <AlertCircle className="h-3 w-3 text-rose-400" />
                ) : (
                  <Check className="h-3 w-3 text-emerald-400" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-zinc-200 font-medium">{item.title}</div>
                {item.detail && (
                  <div className="mt-0.5 text-[10.5px] text-zinc-400 whitespace-pre-wrap break-words max-h-24 overflow-y-auto">
                    {item.detail}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function DarkLossSparkline({ points }: { points: Array<{ step: number; loss: number }> }) {
  const w = 300
  const h = 56
  const pad = 6
  const vals = points.map((p) => p.loss)
  const minV = Math.min(...vals)
  const maxV = Math.max(...vals)
  const span = Math.max(maxV - minV, 0.05)

  const poly = points
    .map((p, i) => {
      const x = pad + (i / Math.max(points.length - 1, 1)) * (w - pad * 2)
      const y = h - pad - ((p.loss - minV) / span) * (h - pad * 2)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[56px]">
      <polyline
        fill="none"
        stroke="#60a5fa"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={poly}
      />
    </svg>
  )
}
