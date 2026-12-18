import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowUp,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  FileText,
  FlaskConical,
  History,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  PanelRight,
  Pin,
  PinOff,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react'
import {
  agentApi,
  loadAgentBaseUrl,
  saveAgentBaseUrl,
  streamQuickStartAgent,
  type AgentDoc,
  type AgentHealth,
  type AgentMessage,
  type AgentMode,
  type AgentModelEntry,
  type AgentSession,
  type AgentTraceEvent,
  type AgentTrainingStatus,
} from '../api/agentClient'
import { renderMarkdownWithMath } from '../lib/markdownMath'
import type { DocumentItem } from '../types'

type DockSubTab = 'chat' | 'history' | 'docs' | 'models' | 'training'

const MODE_LABELS: Record<AgentMode, { label: string; hint: string }> = {
  socratic: { label: '苏格拉底', hint: '分步引导提问，不直接抛答案' },
  explain: { label: '深度精讲', hint: '直觉 → 定义 → 例题 → 易错点' },
  coach: { label: '刷题诊断', hint: '错因定位与变式微练' },
  sprint: { label: '考前复习', hint: '高频考点提炼与主动回忆' },
}

export interface StudentAgentDockProps {
  open: boolean
  pinned: boolean
  allowPin?: boolean
  onTogglePin: () => void
  onClose: () => void
  /** Read-only context from QuickStart (never mutates QuickStart state or files) */
  activeCourseName?: string
  activeDoc?: DocumentItem | null
  onNotify?: (text: string, type?: 'info' | 'success' | 'error') => void
}

export function StudentAgentDock({
  open,
  pinned,
  allowPin = true,
  onTogglePin,
  onClose,
  activeCourseName,
  activeDoc,
  onNotify,
}: StudentAgentDockProps) {
  const [baseUrl, setBaseUrl] = useState<string>(() => loadAgentBaseUrl())
  const [baseUrlInput, setBaseUrlInput] = useState<string>(() => loadAgentBaseUrl())
  const [subTab, setSubTab] = useState<DockSubTab>('chat')
  const [width, setWidth] = useState<number>(420)

  const [health, setHealth] = useState<AgentHealth | null>(null)
  const [sessions, setSessions] = useState<AgentSession[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<AgentMessage[]>([])
  const [models, setModels] = useState<AgentModelEntry[]>([])
  const [docs, setDocs] = useState<AgentDoc[]>([])
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([])
  const [training, setTraining] = useState<AgentTrainingStatus | null>(null)

  const [mode, setMode] = useState<AgentMode>('socratic')
  const [modelOverride, setModelOverride] = useState<string>('auto')
  const [subject, setSubject] = useState<string>(activeCourseName || '综合学习')
  const [attachDocContext, setAttachDocContext] = useState<boolean>(false)
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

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

  // Follow active QuickStart course name passively when switching courses
  useEffect(() => {
    if (activeCourseName && !activeSessionId) {
      setSubject(activeCourseName)
    }
  }, [activeCourseName, activeSessionId])

  // Reset opt-in doc context whenever the active document changes or closes (prevents cross-doc leakage)
  useEffect(() => {
    setAttachDocContext(false)
  }, [activeDoc?.id])

  // Abort any in-flight SSE stream on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const refreshAll = useCallback(
    async (targetBase = baseUrl) => {
      try {
        const [h, sRes, mRes, dRes, tRes] = await Promise.all([
          agentApi.health(targetBase).catch(() => null),
          agentApi.listSessions(targetBase).catch(() => ({ sessions: [] })),
          agentApi.listModels(targetBase).catch(() => ({ models: [] })),
          agentApi.listDocs(targetBase).catch(() => ({ docs: [] })),
          agentApi.trainingStatus(targetBase).catch(() => null),
        ])
        setHealth(h)
        setSessions(sRes.sessions)
        setModels(mRes.models)
        setDocs(dRes.docs)
        setTraining(tRes)
      } catch {
        setHealth(null)
      }
    },
    [baseUrl],
  )

  useEffect(() => {
    if (open) {
      void refreshAll()
    }
  }, [open, refreshAll])

  useEffect(() => {
    if (!activeSessionId) {
      setMessages([])
      return
    }
    if (skipNextHistoryFetchRef.current === activeSessionId) {
      skipNextHistoryFetchRef.current = null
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

  // Drag left edge to resize dock width cleanly (safely restores userSelect even on unmount)
  useEffect(() => {
    const restoreSelection = () => {
      if (draggingWidthRef.current) {
        draggingWidthRef.current = false
        document.body.style.userSelect = prevUserSelectRef.current
      }
    }
    const onMove = (e: MouseEvent) => {
      if (!draggingWidthRef.current) return
      const maxAllowed = Math.max(340, Math.min(640, Math.floor(window.innerWidth * 0.52)))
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

  const docExcerpt = useMemo(() => {
    if (!activeDoc) return ''
    if (activeDoc.extractedPages) {
      const joined = Object.entries(activeDoc.extractedPages)
        .sort(([a], [b]) => Number(a) - Number(b))
        .slice(0, 3)
        .map(([p, text]) => `[P${p}] ${text.slice(0, 450)}`)
        .join('\n')
      if (joined.trim()) return joined.slice(0, 1400)
    }
    if (activeDoc.rawText) return activeDoc.rawText.slice(0, 1400)
    return ''
  }, [activeDoc])

  if (!open) return null

  const activeModels = draftModels ?? models

  const handleNewChat = () => {
    if (streaming) abortRef.current?.abort()
    setActiveSessionId(null)
    setMessages([])
    setSubTab('chat')
    setSubject(activeCourseName || '综合学习')
  }

  const handleSend = async (overridePrompt?: string) => {
    const rawText = (overridePrompt ?? input).trim()
    if (!rawText || streaming || sendingRef.current) return
    sendingRef.current = true

    let finalMessage = rawText
    if (attachDocContext && activeDoc) {
      const ctxHeader = docExcerpt
        ? `【当前 QuickStart 阅读文档：${activeDoc.title}】\n${docExcerpt}\n\n【我的问题】\n`
        : `【当前 QuickStart 阅读文档：${activeDoc.title}】\n`
      finalMessage = `${ctxHeader}${rawText}`
    }

    let sessionId = activeSessionId
    if (!sessionId) {
      try {
        const created = await agentApi.createSession(baseUrl, {
          title: rawText.slice(0, 26),
          subject: subject || activeCourseName || '综合学习',
          mode,
        })
        sessionId = created.id
        skipNextHistoryFetchRef.current = created.id
        setActiveSessionId(created.id)
        setSessions((prev) => [created, ...prev])
      } catch (err) {
        sendingRef.current = false
        onNotify?.(
          `AI 导师后端未连接 (${baseUrl})：${err instanceof Error ? err.message : '请先启动 student-agent 后端'}`,
          'error',
        )
        return
      }
    }

    const now = new Date().toISOString()
    const userMsg: AgentMessage = {
      id: `u-${Date.now()}`,
      sessionId,
      role: 'user',
      content: rawText,
      mode,
      trace: [],
      createdAt: now,
    }
    const asstId = `a-${Date.now()}`
    const asstMsg: AgentMessage = {
      id: asstId,
      sessionId,
      role: 'assistant',
      content: '',
      mode,
      trace: [],
      createdAt: now,
    }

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

    try {
      await streamQuickStartAgent(
        baseUrl,
        {
          sessionId,
          message: finalMessage,
          mode,
          modelOverride,
          subject: subject || activeCourseName || '综合学习',
          docIds: selectedDocIds,
        },
        {
          onRoute: (d) =>
            upsertTrace({
              id: 'route',
              kind: 'route',
              title: `路由至 ${d.modelName}`,
              detail: `${d.provider} · ${d.taskType} — ${d.reason}`,
              status: 'done',
            }),
          onStep: (d) =>
            upsertTrace({
              id: d.id,
              kind: 'step',
              title: d.title,
              detail: d.detail,
              status: d.status,
            }),
          onToolCall: (d) =>
            upsertTrace({
              id: `tool-${d.id}`,
              kind: 'tool_call',
              title: `调用工具: ${d.name}`,
              detail: JSON.stringify(d.args),
              status: 'running',
            }),
          onToolResult: (d) =>
            upsertTrace({
              id: `tool-${d.id}`,
              kind: 'tool_result',
              title: `${d.name} ${d.ok ? '已完成' : '异常'}`,
              detail: d.summary,
              status: d.ok ? 'done' : 'error',
            }),
          onToken: (d) =>
            setMessages((prev) =>
              prev.map((m) => (m.id === asstId ? { ...m, content: m.content + d.text } : m)),
            ),
          onDone: (d) =>
            setMessages((prev) =>
              prev.map((m) =>
                m.id === asstId
                  ? {
                      ...m,
                      id: d.messageId || m.id,
                      content: d.fullText || m.content,
                      modelUsed: d.modelUsed,
                    }
                  : m,
              ),
            ),
          onError: (msg) =>
            setMessages((prev) =>
              prev.map((m) =>
                m.id === asstId ? { ...m, content: m.content || `请求出错：${msg}` } : m,
              ),
            ),
        },
        ctrl.signal,
      )
      const sRes = await agentApi.listSessions(baseUrl).catch(() => null)
      if (sRes) setSessions(sRes.sessions)
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === asstId
              ? {
                  ...m,
                  content:
                    m.content ||
                    `未能连接到本地学习 Agent 后端 (${baseUrl})，请确认已运行 \`student-agent\\scripts\\dev.ps1\`。`,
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

  const updateDraftModel = (id: string, patch: Partial<AgentModelEntry>) => {
    const base = draftModels ?? models
    setDraftModels(base.map((m) => (m.id === id ? { ...m, ...patch } : m)))
  }

  const handleSaveModels = async () => {
    if (!draftModels) return
    setSavingModels(true)
    try {
      const res = await agentApi.saveModels(baseUrl, draftModels)
      setModels(res.models)
      setDraftModels(null)
      onNotify?.('开源模型池配置已保存', 'success')
    } catch (err) {
      onNotify?.(`保存失败：${err instanceof Error ? err.message : '未知错误'}`, 'error')
    } finally {
      setSavingModels(false)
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
        title="拖拽调整 AI 导师面板宽度"
      />

      {/* Clean Antigravity-style Dock Header */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-zinc-800/90 px-3">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`h-1.5 w-1.5 rounded-full shrink-0 ${
              health?.ok ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
            title={health?.ok ? `Agent 在线 (${baseUrl})` : 'Agent 后端未连接'}
          />
          <span className="text-xs font-semibold tracking-tight text-zinc-100 truncate">
            AI 导师
          </span>
          {training?.adapterReady && (
            <span className="rounded-full bg-emerald-500/10 border border-emerald-500/25 px-1.5 py-0.5 text-[10px] text-emerald-300 shrink-0">
              LoRA
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={handleNewChat}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100 transition-colors"
            title="新建学习对话"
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
              title={pinned ? '切换为右侧悬浮抽屉（不挤占主窗口）' : '固定为 Antigravity 并排分栏'}
            >
              {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100 transition-colors"
            title="收起 AI 导师 (Alt+A)"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Slim Sub-Navigation Bar */}
      <div className="flex items-center justify-between border-b border-zinc-800/70 px-2.5 py-1.5 text-[11px]">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'chat', label: '对话', icon: MessageSquare },
              { id: 'history', label: '历史', icon: History },
              { id: 'docs', label: `资料${docs.length ? ` ${docs.length}` : ''}`, icon: BookOpen },
              { id: 'models', label: '模型池', icon: Cpu },
              { id: 'training', label: '专训', icon: FlaskConical },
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
        <span className="text-[10px] text-zinc-500 hidden sm:inline">
          {pinned ? '并排分栏' : '悬浮不挤窗'}
        </span>
      </div>

      {/* Main Dock Body */}
      {subTab === 'chat' && (
        <>
          <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4">
            {messages.length === 0 ? (
              <div className="pt-8 space-y-5">
                <div className="text-center space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/70 px-2.5 py-0.5 text-[11px] text-zinc-400">
                    <Sparkles className="h-3 w-3 text-blue-400" />
                    纯语言开源池 · 9 门本地课程库 · 自训 LoRA
                  </div>
                  <h3 className="text-[15px] font-semibold text-zinc-100">
                    不打断阅读，随时发问
                  </h3>
                  <p className="text-[12px] text-zinc-500">
                    当前为{pinned ? '并排停靠' : '右侧悬浮抽屉'}模式，按{' '}
                    <kbd className="rounded bg-zinc-800 px-1 py-0.5 text-[10px] text-zinc-300">
                      Alt+A
                    </kbd>{' '}
                    随时收合。
                  </p>
                </div>

                <div className="space-y-2">
                  {[
                    {
                      title: '苏格拉底引导特征值几何意义',
                      prompt:
                        '帮我用苏格拉底的方式理解特征值和特征向量的几何意义，先别直接给完整答案。',
                    },
                    {
                      title: 'SymPy 验算微积分推导',
                      prompt:
                        '请分步讲解 integrate(x * exp(x), x) 并调用符号验算核对最终结果。',
                    },
                    {
                      title: '从本地课程库检索考点',
                      prompt:
                        '结合我本地 MTH113 和南瓜书的笔记，帮我梳理贝叶斯公式与极大似然估计的联系。',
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
                      <div className="text-xs text-zinc-500 animate-pulse">正在思考与核验...</div>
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

          {/* Unified Antigravity-Style Floating Composer Pill */}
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
                <span className="truncate">附带当前文档：{activeDoc.title}</span>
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
                placeholder={`${MODE_LABELS[mode].hint}… Enter 发送`}
                className="w-full bg-transparent px-3 pt-2.5 pb-1 text-[13px] text-zinc-100 placeholder:text-zinc-500 outline-none resize-none max-h-36"
              />

              <div className="flex items-center justify-between gap-1.5 px-2 pb-2 pt-1 flex-wrap">
                <div className="flex items-center gap-1 flex-wrap">
                  <div className="inline-flex rounded-lg bg-zinc-900 p-0.5">
                    {(Object.keys(MODE_LABELS) as AgentMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        className={`rounded-md px-1.5 py-0.5 text-[10.5px] transition-colors ${
                          mode === m
                            ? 'bg-zinc-700 text-zinc-100 font-medium'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {MODE_LABELS[m].label}
                      </button>
                    ))}
                  </div>

                  <select
                    value={modelOverride}
                    onChange={(e) => setModelOverride(e.target.value)}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10.5px] text-zinc-300 outline-none max-w-[120px]"
                    title="选择纯语言开源模型或自动路由"
                  >
                    <option value="auto">Auto 路由</option>
                    {models
                      .filter((m) => m.enabled)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-16 rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10.5px] text-zinc-300 text-center outline-none"
                    title="学科上下文"
                  />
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
          </div>
        </>
      )}

      {subTab === 'history' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">学习对话历史 ({sessions.length})</span>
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
                  setSubject(s.subject || activeCourseName || '综合学习')
                  setMode(s.mode || 'socratic')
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
                    {s.subject} · {MODE_LABELS[s.mode]?.label || s.mode}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async (e) => {
                    e.stopPropagation()
                    await agentApi.deleteSession(baseUrl, s.id)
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

      {subTab === 'docs' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-zinc-400 truncate">本地 FTS5 课程知识库</span>
            <label className="cursor-pointer inline-flex items-center gap-1 rounded-md bg-zinc-100 text-zinc-900 px-2 py-1 text-[11px] font-medium whitespace-nowrap">
              <Upload className="h-3 w-3" /> 导入文本
              <input
                type="file"
                accept=".md,.txt,.pdf,.docx,.csv,.json"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (!f) return
                  try {
                    const doc = await agentApi.uploadDoc(baseUrl, f)
                    setDocs((prev) => [doc, ...prev])
                    onNotify?.(`已导入知识库：${doc.title}`, 'success')
                  } catch (err) {
                    onNotify?.(`导入失败：${err instanceof Error ? err.message : '错误'}`, 'error')
                  } finally {
                    e.target.value = ''
                  }
                }}
              />
            </label>
          </div>
          {docs.map((d) => {
            const checked = selectedDocIds.includes(d.id)
            return (
              <div
                key={d.id}
                className="flex items-start gap-2 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-2.5"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setSelectedDocIds((prev) =>
                      prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id],
                    )
                  }
                  className="mt-1 accent-blue-500"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-zinc-200 truncate">{d.title}</div>
                  <div className="text-[11px] text-zinc-500">
                    {d.chunkCount} 片段 · {(d.charCount / 1000).toFixed(1)}k 字
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await agentApi.deleteDoc(baseUrl, d.id)
                    setDocs((prev) => prev.filter((x) => x.id !== d.id))
                  }}
                  className="text-zinc-500 hover:text-rose-400 p-0.5"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {subTab === 'models' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-zinc-300">Agent 服务地址</span>
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort()
                  const saved = saveAgentBaseUrl(baseUrlInput)
                  setBaseUrlInput(saved)
                  setBaseUrl(saved)
                  setActiveSessionId(null)
                  setMessages([])
                  setDraftModels(null)
                  setSelectedDocIds([])
                  setTestMap({})
                  void refreshAll(saved)
                }}
                className="inline-flex items-center gap-1 rounded border border-zinc-700 px-1.5 py-0.5 text-[10.5px] text-zinc-300 hover:bg-zinc-800"
              >
                <RefreshCw className="h-2.5 w-2.5" /> 重连
              </button>
            </div>
            <input
              value={baseUrlInput}
              onChange={(e) => setBaseUrlInput(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] font-mono text-zinc-200 outline-none"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">纯语言开源模型池</span>
            {draftModels && (
              <button
                type="button"
                disabled={savingModels}
                onClick={() => void handleSaveModels()}
                className="rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white"
              >
                {savingModels ? '保存中...' : '保存'}
              </button>
            )}
          </div>

          {activeModels.map((m) => (
            <div
              key={m.id}
              className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-2.5 space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-200 truncate">{m.name}</span>
                <label className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                  <input
                    type="checkbox"
                    checked={m.enabled}
                    onChange={(e) => updateDraftModel(m.id, { enabled: e.target.checked })}
                    className="accent-blue-500"
                  />
                  启用
                </label>
              </div>
              <input
                value={m.baseUrl}
                onChange={(e) => updateDraftModel(m.id, { baseUrl: e.target.value })}
                className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] font-mono text-zinc-300 outline-none"
                placeholder="Base URL"
              />
              <input
                value={m.modelId}
                onChange={(e) => updateDraftModel(m.id, { modelId: e.target.value })}
                className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] font-mono text-zinc-300 outline-none"
                placeholder="Model ID"
              />
              <input
                type="password"
                value={m.apiKey ?? ''}
                onChange={(e) => updateDraftModel(m.id, { apiKey: e.target.value })}
                placeholder={
                  m.hasApiKey ? `已配置 (${m.apiKeyMasked || '***'})` : 'API Key（本地模型可留空）'
                }
                className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] font-mono text-zinc-300 outline-none"
              />
              <div className="flex items-center justify-between pt-0.5 text-[10.5px] text-zinc-500">
                <span className="truncate max-w-[210px]">
                  {testMap[m.id] || (m.lastLatencyMs ? `最近 ${m.lastLatencyMs}ms` : '未测速')}
                </span>
                <button
                  type="button"
                  disabled={testingId === m.id}
                  onClick={async () => {
                    setTestingId(m.id)
                    try {
                      const r = await agentApi.testModel(baseUrl, m.id)
                      setTestMap((p) => ({
                        ...p,
                        [m.id]: r.ok ? `在线 · ${r.latencyMs ?? 0}ms` : `失败: ${r.error || '不可达'}`,
                      }))
                    } finally {
                      setTestingId(null)
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded border border-zinc-700 px-2 py-0.5 text-zinc-300 hover:bg-zinc-800"
                >
                  {testingId === m.id && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                  测速
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'training' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">学生专训闭环（QLoRA + DPO）</span>
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="inline-flex items-center gap-1 rounded border border-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300 hover:bg-zinc-800"
            >
              <RefreshCw className="h-3 w-3" /> 刷新
            </button>
          </div>

          {training ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5">
                  <div className="text-[10.5px] text-zinc-500">SFT 样本</div>
                  <div className="text-base font-semibold text-zinc-100 mt-0.5">
                    {training.sftSeedCount + training.distilledCount}
                  </div>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5">
                  <div className="text-[10.5px] text-zinc-500">DPO 偏好</div>
                  <div className="text-base font-semibold text-zinc-100 mt-0.5">
                    {training.dpoSeedCount}
                  </div>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5">
                  <div className="text-[10.5px] text-zinc-500">LoRA 状态</div>
                  <div className="text-xs font-medium text-emerald-400 mt-1 flex items-center gap-1">
                    {training.adapterReady ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> 已就绪
                      </>
                    ) : (
                      <span className="text-zinc-500">待训练</span>
                    )}
                  </div>
                </div>
              </div>

              {training.trainingMetrics && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-200 shrink-0">RTX 4060 微调</span>
                    <span className="text-[10.5px] font-mono text-zinc-500 truncate">
                      {training.trainingMetrics.hardware}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Loss: {training.trainingMetrics.initialLoss?.toFixed(3)} →{' '}
                    <span className="text-emerald-400 font-semibold">
                      {training.trainingMetrics.finalLoss?.toFixed(3)}
                    </span>{' '}
                    ({training.trainingMetrics.totalSteps} steps)
                  </div>
                  {lossPoints.length >= 2 && <DarkLossSparkline points={lossPoints} />}
                </div>
              )}

              {training.evalReport?.summary && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2">
                  <div className="text-xs font-medium text-zinc-200">Base vs Student-LoRA</div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-zinc-800 p-2">
                      <div className="text-[10.5px] text-zinc-500">教学结构分</div>
                      <div className="font-mono mt-0.5 text-zinc-200">
                        {training.evalReport.summary.baseAvgScore.toFixed(1)} →{' '}
                        <span className="text-blue-400 font-semibold">
                          {training.evalReport.summary.tunedAvgScore.toFixed(1)}
                        </span>
                      </div>
                    </div>
                    <div className="rounded-lg border border-zinc-800 p-2">
                      <div className="text-[10.5px] text-zinc-500">苏格拉底率</div>
                      <div className="font-mono mt-0.5 text-zinc-200">
                        {Math.round(training.evalReport.summary.baseSocraticRate * 100)}% →{' '}
                        <span className="text-emerald-400 font-semibold">
                          {Math.round(training.evalReport.summary.tunedSocraticRate * 100)}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-zinc-800 p-5 text-center text-xs text-zinc-500">
              未连接到本地 Agent 服务 ({baseUrl})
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
  const h = 72
  const pad = 8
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
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[72px]">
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
