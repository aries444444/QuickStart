import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowUp,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  Copy,
  FileText,
  History,
  Laptop,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  PanelRight,
  Pin,
  PinOff,
  RefreshCw,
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
  loadLocalByokChats,
  saveAgentBaseUrl,
  saveAgentRunTarget,
  saveByokConfig,
  saveLocalByokChats,
  streamByokCloudChat,
  streamQuickStartAgent,
  type AgentHealth,
  type AgentMessage,
  type AgentModelEntry,
  type AgentRunTarget,
  type AgentSession,
  type AgentTraceEvent,
  type AgentTrainingStatus,
  type ByokConfig,
} from '../api/agentClient'
import {
  buildAdaptivePromptContext,
  buildCourseLearnerProfile,
  clearCourseTelemetry,
  dismissSuggestionTip,
  formatStudyDuration,
  saveCourseMap,
} from '../lib/learnerTelemetry'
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
  onNotify,
}: StudentAgentDockProps) {
  const [baseUrl, setBaseUrl] = useState<string>(() => loadAgentBaseUrl())
  const [baseUrlInput, setBaseUrlInput] = useState<string>(() => loadAgentBaseUrl())
  const [runTarget, setRunTarget] = useState<AgentRunTarget>(() => loadAgentRunTarget())
  const [byok, setByok] = useState<ByokConfig>(() => loadByokConfig(qsSettings))
  const [subTab, setSubTab] = useState<DockSubTab>('chat')
  const [width, setWidth] = useState<number>(416)

  const [health, setHealth] = useState<AgentHealth | null>(null)
  const [sessions, setSessions] = useState<AgentSession[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<AgentMessage[]>([])
  const [models, setModels] = useState<AgentModelEntry[]>([])
  const [training, setTraining] = useState<AgentTrainingStatus | null>(null)

  const [attachDocContext, setAttachDocContext] = useState<boolean>(false)
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [compressingMap, setCompressingMap] = useState(false)
  const [telemetryTick, setTelemetryTick] = useState(0)

  const [draftModels, setDraftModels] = useState<AgentModelEntry[] | null>(null)
  const [savingModels, setSavingModels] = useState(false)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [testMap, setTestMap] = useState<Record<string, string>>({})

  const abortRef = useRef<AbortController | null>(null)
  const sendingRef = useRef<boolean>(false)
  const skipNextHistoryFetchRef = useRef<string | null>(null)
  const bottomRef = useRef<HTMLDivElement | null>(null)
  const draggingWidthRef = useRef(false)
  const prevUserSelectRef = useRef<string>('')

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

        const localStore = loadLocalByokChats()
        const mergedSessions = [
          ...(sRes?.sessions ?? []),
          ...localStore.sessions.filter(
            (ls) => !(sRes?.sessions ?? []).some((rs) => rs.id === ls.id),
          ),
        ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        setSessions(mergedSessions)
      } catch {
        setHealth(null)
        setSessions(loadLocalByokChats().sessions)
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
    if (!activeSessionId) {
      setMessages([])
      return
    }
    if (skipNextHistoryFetchRef.current === activeSessionId) {
      skipNextHistoryFetchRef.current = null
      return
    }
    if (activeSessionId.startsWith('byok-')) {
      const store = loadLocalByokChats()
      setMessages(store.messagesBySession[activeSessionId] ?? [])
      return
    }
    let cancelled = false
    agentApi
      .getMessages(baseUrl, activeSessionId)
      .then((res) => {
        if (!cancelled) setMessages(res.messages)
      })
      .catch(() => {
        if (!cancelled) setMessages([])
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
        const created: AgentSession = {
          id: sessionId,
          title: safeTitle,
          subject: safeSubject,
          mode: 'explain',
          createdAt: now,
          updatedAt: now,
        }
        skipNextHistoryFetchRef.current = sessionId
        setActiveSessionId(sessionId)
        setSessions((prev) => [created, ...prev])
        const localStore = loadLocalByokChats()
        localStore.sessions = [created, ...localStore.sessions].slice(0, 40)
        saveLocalByokChats(localStore)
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
          setSessions((prev) => [created, ...prev])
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

    setInput('')
    setSubTab('chat')
    setMessages((prev) => [...prev, userMsg, asstMsg])
    setStreaming(true)

    const ctrl = new AbortController()
    abortRef.current = ctrl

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
          if (useByokDirect && sessionId) {
            const store = loadLocalByokChats()
            store.messagesBySession[sessionId] = next
            store.sessions = store.sessions.map((s) =>
              s.id === sessionId ? { ...s, updatedAt: new Date().toISOString() } : s,
            )
            saveLocalByokChats(store)
          }
          return next
        })
      },
      onError: (msg: string) =>
        setMessages((prev) =>
          prev.map((m) => (m.id === asstId ? { ...m, content: m.content || `请求出错：${msg}` } : m)),
        ),
    }

    try {
      if (useByokDirect) {
        await streamByokCloudChat(byok, prevMessagesForByok, adaptiveCtx, callbacks, ctrl.signal)
      } else {
        // Inject compact adaptive context quietly for backend too
        const backendMsg = adaptiveCtx
          ? `${enrichedMessage}\n\n[学习画像参考] ${adaptiveCtx.replace(/\n+/g, ' | ').slice(0, 600)}`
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
        setMessages((prev) =>
          prev.map((m) =>
            m.id === asstId
              ? {
                  ...m,
                  content:
                    m.content ||
                    `${err instanceof Error ? err.message : '请求失败，请检查「设置」中的模型配置'}`,
                }
              : m,
          ),
        )
      }
    } finally {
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
          <span className="text-xs font-semibold tracking-tight text-zinc-100 truncate">
            AI 导师
          </span>
          <span className="text-[10.5px] text-zinc-500 truncate">{courseName}</span>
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
                          onClick={() => void handleSend(sug.prompt)}
                          className="w-full text-left pr-5"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="shrink-0 whitespace-nowrap rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-medium text-blue-300">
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
                          onClick={() => dismissSuggestionTip(sug.id)}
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
                      <div className="flex items-center gap-2.5 pt-0.5 opacity-0 group-hover:opacity-100 transition-opacity text-[11px] text-zinc-500">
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

      {/* TAB 3: History */}
      {subTab === 'history' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">对话历史 ({sessions.length})</span>
            <button
              type="button"
              onClick={handleNewChat}
              className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-800"
            >
              + 新对话
            </button>
          </div>
          {sessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
              暂无历史对话
            </div>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                onClick={() => {
                  abortRef.current?.abort()
                  setActiveSessionId(s.id)
                  setSubTab('chat')
                }}
                className={`group flex items-center justify-between rounded-xl border px-3 py-2 cursor-pointer transition-colors ${
                  s.id === activeSessionId
                    ? 'border-zinc-700 bg-zinc-800/80'
                    : 'border-zinc-800/70 bg-zinc-900/40 hover:bg-zinc-900'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-zinc-200 truncate">{s.title}</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {s.subject} · {s.id.startsWith('byok-') ? '云端直连' : '本地服务'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async (e) => {
                    e.stopPropagation()
                    if (s.id.startsWith('byok-')) {
                      const store = loadLocalByokChats()
                      store.sessions = store.sessions.filter((x) => x.id !== s.id)
                      delete store.messagesBySession[s.id]
                      saveLocalByokChats(store)
                    } else {
                      await agentApi.deleteSession(baseUrl, s.id).catch(() => undefined)
                    }
                    setSessions((prev) => prev.filter((x) => x.id !== s.id))
                    if (activeSessionId === s.id) {
                      setActiveSessionId(null)
                      setMessages([])
                    }
                  }}
                  className="opacity-0 group-hover:opacity-70 hover:!opacity-100 hover:text-rose-400 p-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: Settings (BYOK Cloud Direct + Optional Local Model Service) */}
      {subTab === 'settings' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* BYOK Cloud Direct Config (works with ZERO Python backend!) */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-200">云端开源模型直连（免后端）</span>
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
            <p className="text-[11px] text-zinc-500">
              点选下方预设后粘贴 API Key 即可在「云端」模式直连（无需后端）：
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[
                {
                  label: 'Gemini',
                  baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
                  model: 'gemini-2.5-flash',
                },
                {
                  label: 'OpenAI',
                  baseUrl: 'https://api.openai.com/v1',
                  model: 'gpt-4o-mini',
                },
                {
                  label: 'DeepSeek',
                  baseUrl: 'https://api.deepseek.com/v1',
                  model: 'deepseek-chat',
                },
                {
                  label: '硅基流动',
                  baseUrl: 'https://api.siliconflow.cn/v1',
                  model: 'Qwen/Qwen2.5-72B-Instruct',
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setByok((p) => ({
                      ...p,
                      baseUrl: preset.baseUrl,
                      model: preset.model,
                    }))
                  }
                  className={`rounded-md border px-2 py-0.5 text-[10.5px] transition-colors ${
                    byok.baseUrl.includes(preset.baseUrl.replace(/^https?:\/\//, '').split('/')[0])
                      ? 'border-blue-500/50 bg-blue-500/15 text-blue-300'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <input
              value={byok.baseUrl}
              onChange={(e) => setByok((p) => ({ ...p, baseUrl: e.target.value }))}
              placeholder="Base URL (如 https://api.deepseek.com/v1)"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-[11px] font-mono text-zinc-200 outline-none"
            />
            <input
              value={byok.model}
              onChange={(e) => setByok((p) => ({ ...p, model: e.target.value }))}
              placeholder="Model (如 deepseek-chat / Qwen/Qwen2.5-72B-Instruct)"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-[11px] font-mono text-zinc-200 outline-none"
            />
            <input
              type="password"
              value={byok.apiKey}
              onChange={(e) => setByok((p) => ({ ...p, apiKey: e.target.value }))}
              placeholder="API Key (sk-...)"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-[11px] font-mono text-zinc-200 outline-none"
            />
          </div>

          {/* Optional Local Backend & Self-Trained Model Status */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-200">本机增强服务（可选）</span>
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
              <span>状态：{health?.ok ? '已连接本机后端' : '未运行（可用上方云端直连）'}</span>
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
