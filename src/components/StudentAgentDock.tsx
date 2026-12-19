import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  BookOpen,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Highlighter,
  Loader2,
  MessageSquarePlus,
  Mic,
  NotebookPen,
  Pencil,
  Pin,
  PinOff,
  RefreshCw,
  Search,
  Sigma,
  Square,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react'
import {
  compactConversationWithAi,
  compressCourseMapWithAi,
  loadByokConfig,
  saveByokConfig,
  streamAgentWithTools,
  type AgentMessage,
  type AgentTraceEvent,
  type ByokConfig,
} from '../api/agentClient'
import {
  buildLocalFallbackCompactSummary,
  estimateTokens,
  formatHelpMarkdown,
  matchSlashCommands,
  parseSlashCommand,
  selectActiveHistoryForApi,
  type SlashCommandDef,
} from '../lib/slashCommands'
import {
  executeAgentTool,
  getAvailableAgentTools,
  getFriendlyToolTitle,
  resolveCitationToDocPage,
} from '../lib/agentTools'
import {
  deleteArchivedConversation,
  formatConversationMarkdown,
  groupConversationsByTime,
  loadChatArchive,
  matchesConversationQuery,
  sanitizeDisplayModel,
  saveConversationMessages,
  setLastActiveConversationId,
  updateArchivedConversationMeta,
  upsertArchivedConversation,
  type ArchivedConversation,
} from '../lib/chatArchive'
import { getDesktopBridge, saveExportFile, type McpServerConfig } from '../lib/export'
import {
  getActiveConnectorNames,
  loadConnectorsConfig,
  pickObsidianVaultFolder,
  saveConnectorsConfig,
  testAnkiConnection,
  type OpenConnectorsConfig,
} from '../lib/connectors'
import { formatRagPromptContext, retrieveCourseContextHybrid } from '../lib/courseRag'
import { getDisciplinePack, retrieveDisciplineReferences } from '../lib/disciplinePacks'
import {
  DEFAULT_SKILL_REGISTRY_URL,
  downloadAndInstallSkillPack,
  fetchSkillPackRegistry,
  formatSkillPackStatusLines,
  getCourseEnabledSkillPackIds,
  installSkillPack,
  listInstalledSkillPacks,
  parseSkillPackFiles,
  retrieveSkillPackContext,
  toggleCourseSkillPack,
  uninstallSkillPack,
  type InstalledSkillPack,
  type SkillPackRegistryEntry,
} from '../lib/skillPacks'
import {
  deleteLearnerMemory,
  getMemoriesForCourse,
  getMemoryStatsForCourse,
  retrieveDynamicMemoriesForQuery,
  spilloverMemoriesFromCompactSummary,
  upsertLearnerMemory,
  type LearnerMemoryItem,
} from '../lib/learnerMemory'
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
import { hasMathExpression, renderMarkdownWithMath } from '../lib/markdownMath'
import { normalizeTextForAgentUnderstanding } from '../lib/mathNormalize'
import {
  detectVoiceProviderId,
  getVoiceProviderPreset,
  loadVoiceInputConfig,
  resolveEffectiveVoiceConfig,
  saveVoiceInputConfig,
  startMicRecording,
  transcribeVoiceBlob,
  VOICE_CUSTOM_PROVIDER_ID,
  VOICE_PROVIDER_PRESETS,
  type ActiveVoiceRecording,
  type VoiceInputConfig,
} from '../lib/voiceInput'
import { getDocumentReadingState } from '../lib/storage'

const MathFormulaModal = lazy(() =>
  import('./MathFormulaModal').then((m) => ({ default: m.MathFormulaModal })),
)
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
  fullHeight?: boolean
  onTogglePin: () => void
  onClose: () => void
  /** Strictly read-only QuickStart workspace data for adaptive personalization */
  activeFolder: CourseFolder | null
  documents: DocumentItem[]
  notes: CourseNote[]
  annotationsMap: Record<string, DocumentAnnotation[]>
  activeDoc?: DocumentItem | null
  qsSettings: AppSettings
  onSyncApiSettings?: (cfg: ByokConfig) => void
  onSaveToNewNote?: (payload: { title: string; content: string; folderId: string }) => void
  onSaveToPageAnnotation?: (payload: {
    docId: string
    pageNumber: number
    quote: string
    comment: string
  }) => void
  onJumpToPage?: (docId: string, pageNumber: number) => void
  onUpdateDocumentPages?: (docId: string, pages: Record<number, string>) => void
  onNotify?: (text: string, type?: 'info' | 'success' | 'error') => void
}

export function StudentAgentDock({
  open,
  pinned,
  allowPin = true,
  fullHeight = false,
  onTogglePin,
  onClose,
  activeFolder,
  documents,
  notes,
  annotationsMap,
  activeDoc,
  qsSettings,
  onSyncApiSettings,
  onSaveToNewNote,
  onSaveToPageAnnotation,
  onJumpToPage,
  onUpdateDocumentPages,
  onNotify,
}: StudentAgentDockProps) {
  const [byok, setByok] = useState<ByokConfig>(() => loadByokConfig(qsSettings))
  const [subTab, setSubTab] = useState<DockSubTab>('chat')
  const [width, setWidth] = useState<number>(380)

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
  const [memoryTick, setMemoryTick] = useState(0)
  const [newMemoryDraft, setNewMemoryDraft] = useState('')
  const [mcpOpen, setMcpOpen] = useState(false)
  const [mcpJsonDraft, setMcpJsonDraft] = useState('{\n  "servers": []\n}')
  const [mcpStatuses, setMcpStatuses] = useState<
    Array<{ id: string; name: string; connected: boolean; toolCount: number; error?: string }>
  >([])
  const [savingMcp, setSavingMcp] = useState(false)
  const [skillsOpen, setSkillsOpen] = useState(false)
  const [installedSkills, setInstalledSkills] = useState<InstalledSkillPack[]>(() =>
    listInstalledSkillPacks(),
  )
  const [skillBindTick, setSkillBindTick] = useState(0)
  const [registryEntries, setRegistryEntries] = useState<SkillPackRegistryEntry[]>([])
  const [loadingRegistry, setLoadingRegistry] = useState(false)
  const [installingSkillId, setInstallingSkillId] = useState<string | null>(null)
  const [connectorsOpen, setConnectorsOpen] = useState(false)
  const [connectorsCfg, setConnectorsCfg] = useState<OpenConnectorsConfig>(() =>
    loadConnectorsConfig(),
  )
  const [ankiStatusMsg, setAnkiStatusMsg] = useState<string | null>(null)
  const [testingAnki, setTestingAnki] = useState(false)
  const [slashIndex, setSlashIndex] = useState(0)
  const [slashDismissed, setSlashDismissed] = useState(false)
  const [formulaModalOpen, setFormulaModalOpen] = useState(false)
  const [voiceOpen, setVoiceOpen] = useState(false)
  const [voiceCfg, setVoiceCfg] = useState<VoiceInputConfig>(() => loadVoiceInputConfig())
  const [forceCustomVoiceProvider, setForceCustomVoiceProvider] = useState(
    () => detectVoiceProviderId(loadVoiceInputConfig().baseUrl) === VOICE_CUSTOM_PROVIDER_ID,
  )
  const [voiceState, setVoiceState] = useState<'idle' | 'recording' | 'transcribing'>('idle')
  const [recordingSec, setRecordingSec] = useState(0)

  const skillFileInputRef = useRef<HTMLInputElement | null>(null)
  const skillFolderInputRef = useRef<HTMLInputElement | null>(null)
  const voiceRecorderRef = useRef<ActiveVoiceRecording | null>(null)
  const voiceTimerRef = useRef<number | null>(null)
  const voiceAbortRef = useRef<AbortController | null>(null)
  const cursorSelectionRef = useRef<{ start: number; end: number } | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const sendingRef = useRef<boolean>(false)
  const messagesRef = useRef<AgentMessage[]>(messages)
  const skipNextHistoryFetchRef = useRef<string | null>(null)
  const chatScrollRef = useRef<HTMLDivElement | null>(null)
  const autoScrollRef = useRef<boolean>(true)
  const programmaticScrollRef = useRef<boolean>(false)
  const scrollRafRef = useRef<number | null>(null)
  const [showScrollToBottom, setShowScrollToBottom] = useState(false)
  const bottomRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const draggingWidthRef = useRef(false)
  const prevUserSelectRef = useRef<string>('')

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  const courseName = activeFolder?.name || '综合学习'

  // Live refresh when DocumentReader writes new dwell/revisit/lookup telemetry or Agent updates memory
  useEffect(() => {
    const onTelemetry = () => setTelemetryTick((n) => n + 1)
    const onMemory = () => setMemoryTick((n) => n + 1)
    window.addEventListener('qs-telemetry-updated', onTelemetry)
    window.addEventListener('qs-memory-updated', onMemory)
    return () => {
      window.removeEventListener('qs-telemetry-updated', onTelemetry)
      window.removeEventListener('qs-memory-updated', onMemory)
    }
  }, [])

  // Load external MCP config/status when Settings tab opens in desktop app
  useEffect(() => {
    if (!open || subTab !== 'settings') return
    const bridge = getDesktopBridge()
    if (!bridge?.mcpGetConfig) return
    let cancelled = false
    Promise.all([
      bridge.mcpGetConfig().catch(() => ({ servers: [] as McpServerConfig[] })),
      bridge.mcpStatuses ? bridge.mcpStatuses().catch(() => []) : Promise.resolve([]),
    ]).then(([cfg, statuses]) => {
      if (cancelled) return
      setMcpJsonDraft(JSON.stringify(cfg, null, 2))
      setMcpStatuses(statuses)
    })
    return () => {
      cancelled = true
    }
  }, [open, subTab])

  const courseMemories: LearnerMemoryItem[] = useMemo(() => {
    void memoryTick
    return getMemoriesForCourse(activeFolder?.id ?? 'default')
  }, [activeFolder?.id, memoryTick])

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

  // Keep AI Tutor API config synchronized whenever user edits「系统设置 → 翻译与 OCR」
  useEffect(() => {
    const onApiUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<Partial<ByokConfig>>).detail
      if (!detail) return
      setByok((prev) => {
        const next: ByokConfig = {
          baseUrl: detail.baseUrl !== undefined ? detail.baseUrl : prev.baseUrl,
          model: detail.model !== undefined ? detail.model : prev.model,
          apiKey: detail.apiKey !== undefined ? detail.apiKey : prev.apiKey,
        }
        saveByokConfig(next)
        return next
      })
    }
    window.addEventListener('qs-api-config-updated', onApiUpdated)
    return () => window.removeEventListener('qs-api-config-updated', onApiUpdated)
  }, [])

  // Inherit QuickStart global AI settings on mount if dock has no key yet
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

  // Close distill menu on outside click or Escape
  useEffect(() => {
    if (!distillMenu) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDistillMenu(null)
    }
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (!target?.closest('[data-distill-menu]')) {
        setDistillMenu(null)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
    }
  }, [distillMenu])

  // Abort active SSE stream and mic recording on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      voiceAbortRef.current?.abort()
      voiceRecorderRef.current?.cancel()
      if (voiceTimerRef.current !== null) window.clearInterval(voiceTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (open) {
      setSessions(loadChatArchive().sessions)
    }
  }, [open])

  useEffect(() => {
    setLastActiveConversationId(activeSessionId)
    autoScrollRef.current = true
    setShowScrollToBottom(false)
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
  }, [activeSessionId])

  const pinChatToBottom = (smooth = false) => {
    const el = chatScrollRef.current
    if (!el) return
    programmaticScrollRef.current = true
    if (smooth) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
      window.setTimeout(() => {
        programmaticScrollRef.current = false
      }, 260)
    } else {
      el.scrollTop = el.scrollHeight
      requestAnimationFrame(() => {
        programmaticScrollRef.current = false
      })
    }
  }

  // Only follow new output while the user is already anchored at the bottom; never fight upward scroll
  useEffect(() => {
    if (!autoScrollRef.current) return
    if (scrollRafRef.current !== null) cancelAnimationFrame(scrollRafRef.current)
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null
      if (!autoScrollRef.current) return
      pinChatToBottom(false)
    })
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current)
        scrollRafRef.current = null
      }
    }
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
      const maxAllowed = Math.max(320, Math.min(580, Math.floor(window.innerWidth * 0.45)))
      const next = Math.min(maxAllowed, Math.max(320, window.innerWidth - e.clientX))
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
        .map((p) => `[P${p}] ${normalizeTextForAgentUnderstanding(activeDoc.extractedPages?.[p] || '').slice(0, 480)}`)
        .join('\n')
      if (joined.trim()) return joined.slice(0, 1400)
    }
    if (activeDoc.rawText) return normalizeTextForAgentUnderstanding(activeDoc.rawText).slice(0, 1400)
    return ''
  }, [activeDoc, currentReadingPage])

  const slashMatches: SlashCommandDef[] = useMemo(() => {
    if (slashDismissed || streaming) return []
    return matchSlashCommands(input)
  }, [input, slashDismissed, streaming])

  if (!open) return null

  const captureComposerSelection = () => {
    const el = inputRef.current
    if (!el) return
    cursorSelectionRef.current = {
      start: el.selectionStart ?? input.length,
      end: el.selectionEnd ?? input.length,
    }
  }

  const insertIntoComposer = (snippet: string) => {
    const clean = snippet
    if (!clean) return
    setInput((prev) => {
      const sel = cursorSelectionRef.current
      const start = sel ? Math.min(sel.start, prev.length) : prev.length
      const end = sel ? Math.min(sel.end, prev.length) : prev.length
      const next = prev.slice(0, start) + clean + prev.slice(end)
      const caret = start + clean.length
      cursorSelectionRef.current = { start: caret, end: caret }
      requestAnimationFrame(() => {
        const el = inputRef.current
        if (el) {
          el.focus()
          el.setSelectionRange(caret, caret)
        }
      })
      return next
    })
  }

  const clearVoiceTimer = () => {
    if (voiceTimerRef.current !== null) {
      window.clearInterval(voiceTimerRef.current)
      voiceTimerRef.current = null
    }
  }

  const handleCancelVoice = () => {
    clearVoiceTimer()
    voiceAbortRef.current?.abort()
    voiceAbortRef.current = null
    voiceRecorderRef.current?.cancel()
    voiceRecorderRef.current = null
    setVoiceState('idle')
    setRecordingSec(0)
  }

  const handleStopAndTranscribe = async () => {
    const rec = voiceRecorderRef.current
    if (!rec) return
    voiceRecorderRef.current = null
    clearVoiceTimer()
    setVoiceState('transcribing')

    const { cfg: effectiveCfg } = resolveEffectiveVoiceConfig(voiceCfg, byok)
    const ctrl = new AbortController()
    voiceAbortRef.current = ctrl
    try {
      const audioBlob = await rec.stop()
      const text = await transcribeVoiceBlob({
        audioBlob,
        cfg: effectiveCfg,
        courseName,
        glossary: activeFolder?.glossary,
        signal: ctrl.signal,
      })
      const needsSpace =
        input.length > 0 && !/[\s，。！？；：、\n]$/.test(input) && /^[A-Za-z0-9]/.test(text)
      insertIntoComposer(needsSpace ? ` ${text}` : text)
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        onNotify?.(err instanceof Error ? err.message : '语音识别失败', 'error')
      }
    } finally {
      voiceAbortRef.current = null
      setVoiceState('idle')
      setRecordingSec(0)
    }
  }

  const handleToggleVoiceInput = async () => {
    if (voiceState === 'transcribing') return
    if (voiceState === 'recording') {
      await handleStopAndTranscribe()
      return
    }

    const resolved = resolveEffectiveVoiceConfig(voiceCfg, byok)
    if (!resolved.ready) {
      setSubTab('settings')
      setVoiceOpen(true)
      onNotify?.('请先在「语音输入」填入 API Key', 'info')
      return
    }

    captureComposerSelection()
    try {
      const rec = await startMicRecording()
      voiceRecorderRef.current = rec
      setRecordingSec(0)
      setVoiceState('recording')
      const startedAt = Date.now()
      voiceTimerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - startedAt) / 1000)
        setRecordingSec(sec)
        if (sec >= 120) {
          void handleStopAndTranscribe()
        }
      }, 400)
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : '无法启动录音', 'error')
    }
  }

  const handleOpenFormulaModal = () => {
    captureComposerSelection()
    setFormulaModalOpen(true)
  }

  const handleNewChat = () => {
    if (streaming) abortRef.current?.abort()
    setActiveSessionId(null)
    setMessages([])
    messagesRef.current = []
    setSubTab('chat')
  }

  const appendNotice = (content: string) => {
    const noticeMsg: AgentMessage = {
      id: `notice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sessionId: activeSessionId ?? 'local',
      role: 'assistant',
      kind: 'notice',
      content,
      trace: [],
      createdAt: new Date().toISOString(),
    }
    setMessages((prev) => {
      const next = [...prev, noticeMsg]
      messagesRef.current = next
      return next
    })
  }

  const handleSlashCommand = async (rawText: string): Promise<boolean> => {
    const parsed = parseSlashCommand(rawText)
    if (!parsed) {
      // Only treat single-segment `/word` as an unknown command; allow file paths like `/a/b`
      if (/^\/[a-zA-Z][\w-]*(?:\s|$)/.test(rawText)) {
        const unknown = rawText.split(/\s+/)[0]
        setInput('')
        appendNotice(`未知指令 \`${unknown}\`，输入 \`/help\` 查看可用指令。`)
        return true
      }
      return false
    }

    const { command, args } = parsed
    setInput('')
    setSlashDismissed(false)
    setSlashIndex(0)
    setSubTab('chat')

    switch (command.name) {
      case 'start': {
        handleNewChat()
        if (args) {
          void handleSend(args, { forceNewSession: true })
        } else {
          onNotify?.('已开启新对话', 'info')
        }
        return true
      }

      case 'clear': {
        if (streaming) abortRef.current?.abort()
        setMessages([])
        messagesRef.current = []
        if (activeSessionId) {
          const updated = saveConversationMessages(activeSessionId, [])
          setSessions(updated.sessions)
        }
        onNotify?.('已清空当前对话', 'info')
        return true
      }

      case 'compact': {
        if (sendingRef.current) return true
        const activeHistory = selectActiveHistoryForApi(messagesRef.current)
        if (activeHistory.length < 2) {
          appendNotice('当前上下文较短，暂无需压缩。')
          return true
        }
        const beforeTokens = activeHistory.reduce((sum, m) => sum + estimateTokens(m.content), 0)
        sendingRef.current = true
        setStreaming(true)
        const ctrl = new AbortController()
        abortRef.current = ctrl
        try {
          let summary = ''
          let usedLocalFallback = false
          try {
            summary = await compactConversationWithAi(
              byok,
              activeHistory,
              args || undefined,
              ctrl.signal,
            )
          } catch (err) {
            if ((err as Error).name === 'AbortError') return true
            summary = buildLocalFallbackCompactSummary(activeHistory, args || undefined)
            usedLocalFallback = true
          }
          if (ctrl.signal.aborted) return true

          const afterTokens = estimateTokens(summary)
          const checkpointMsg: AgentMessage = {
            id: `compact-${Date.now()}`,
            sessionId: activeSessionId ?? 'local',
            role: 'assistant',
            kind: 'compact',
            content: summary,
            compactMeta: {
              compactedCount: activeHistory.length,
              beforeTokens,
              afterTokens,
            },
            trace: [],
            createdAt: new Date().toISOString(),
          }
          setMessages((prev) => {
            const next = [...prev, checkpointMsg]
            messagesRef.current = next
            if (activeSessionId) {
              const updated = saveConversationMessages(activeSessionId, next)
              setSessions(updated.sessions)
            }
            return next
          })
          const spillover = spilloverMemoriesFromCompactSummary(learnerProfile.folderId, summary)
          const spilloverHint =
            spillover.added > 0
              ? `，沉淀 ${spillover.added} 条长期记忆`
              : spillover.resolved > 0
                ? `，消解 ${spillover.resolved} 项薄弱点`
                : ''
          onNotify?.(
            usedLocalFallback
              ? `已使用本地摘要压缩上下文${spilloverHint}`
              : `上下文已压缩${spilloverHint}`,
            'success',
          )
        } finally {
          sendingRef.current = false
          setStreaming(false)
          abortRef.current = null
        }
        return true
      }

      case 'context': {
        const activeHistory = selectActiveHistoryForApi(messagesRef.current)
        const activeTokens = activeHistory.reduce((sum, m) => sum + estimateTokens(m.content), 0)
        const totalChatMsgs = messagesRef.current.filter((m) => m.kind !== 'notice').length
        const hasCompact = messagesRef.current.some((m) => m.kind === 'compact')
        const folderDocs = activeFolder
          ? documents.filter((d) => d.folderId === activeFolder.id)
          : documents
        const indexedPages = folderDocs.reduce(
          (sum, d) => sum + Object.keys(d.extractedPages ?? {}).length,
          0,
        )
        const bridge = getDesktopBridge()
        const statuses = bridge?.mcpStatuses ? await bridge.mcpStatuses().catch(() => []) : []
        const connectedMcp = statuses.filter((s) => s.connected)
        const mcpToolsCount = connectedMcp.reduce((sum, s) => sum + s.toolCount, 0)
        const memStats = getMemoryStatsForCourse(learnerProfile.folderId)
        const disciplinePack = getDisciplinePack(activeFolder?.discipline)
        const activeConnectors = getActiveConnectorNames(connectorsCfg)
        const enabledSkillIds = getCourseEnabledSkillPackIds(
          activeFolder?.id ?? '',
          activeFolder?.discipline,
        )
        const enabledSkillNames = installedSkills
          .filter((p) => enabledSkillIds.includes(p.manifest.id))
          .map((p) => p.manifest.name)

        const lines = [
          `**当前上下文状态**`,
          `- 模型：\`${byok.model}\``,
          `- 有效上下文：${activeHistory.length} 条消息（约 ${activeTokens} tokens）${hasCompact ? `，已压缩（共 ${totalChatMsgs} 条记录）` : ''}`,
          `- 课程索引：《${courseName}》${folderDocs.length} 份资料，已提取 ${indexedPages} 页`,
          ...(disciplinePack
            ? [`- 学科参考：${disciplinePack.label}（已配备 ${disciplinePack.docs.length} 份参考文档）`]
            : []),
          `- 教材扩展包：${enabledSkillNames.length > 0 ? enabledSkillNames.join('、') : '未启用（可在设置中安装）'}`,
          `- 开放连接器：${activeConnectors.length > 0 ? activeConnectors.join('、') : '全部关闭'}`,
          `- 长期记忆：活跃 ${memStats.active} 条（常驻偏好 ${memStats.pinnedPreferences}${memStats.archived > 0 ? `，已归档 ${memStats.archived}` : ''}）`,
          `- MCP 工具：${connectedMcp.length > 0 ? `${connectedMcp.length} 个服务已连接（${mcpToolsCount} 个外部工具）` : '未连接外部服务'}`,
        ]
        appendNotice(lines.join('\n'))
        return true
      }

      case 'skills': {
        const packLines = formatSkillPackStatusLines(
          activeFolder?.id ?? '',
          activeFolder?.discipline,
        )
        const activeConns = getActiveConnectorNames(connectorsCfg)
        const lines = [
          `**教材扩展包与开放连接器**`,
          ...packLines,
          `- 已开启连接器：${activeConns.length > 0 ? activeConns.join('、') : '无'}`,
        ]
        appendNotice(lines.join('\n'))
        return true
      }

      case 'memory': {
        if (args) {
          upsertLearnerMemory({
            folderId: learnerProfile.folderId,
            category: 'preference',
            fact: args,
            source: 'user',
          })
          window.dispatchEvent(new CustomEvent('qs-memory-updated'))
          appendNotice(`已记入长期记忆：${args}`)
          return true
        }
        if (courseMemories.length === 0) {
          appendNotice(
            `当前课程暂无长期记忆。\n\n可直接输入 \`/memory 重点关注特征值推导\` 手动记录，或在「画像」中管理。`,
          )
          return true
        }
        const labelMap: Record<LearnerMemoryItem['category'], string> = {
          weakness: '薄弱点',
          mastered: '已掌握',
          preference: '偏好',
        }
        const lines = [
          `**《${courseName}》长期记忆（${courseMemories.length}）**`,
          ...courseMemories.map((m) => `- **[${labelMap[m.category]}]** ${m.fact}`),
        ]
        appendNotice(lines.join('\n'))
        return true
      }

      case 'search': {
        if (!args) {
          setInput('/search ')
          inputRef.current?.focus()
          return true
        }
        const ragRes = await retrieveCourseContextHybrid({
          query: args,
          folderId: activeFolder?.id ?? '',
          documents,
          notes,
          annotationsMap,
          glossary: activeFolder?.glossary,
          activeDocId: activeDoc?.id,
          topK: 5,
        })
        if (ragRes.hits.length === 0) {
          appendNotice(`未在《${courseName}》中检索到与「${args}」相关的内容。`)
          return true
        }
        const lines = [
          `**课程检索：${args}**（${ragRes.hits.length} 处命中）`,
          ...ragRes.hits.map(
            (h, i) =>
              `${i + 1}. [${h.chunk.citationLabel}] ${h.chunk.text.replace(/\s+/g, ' ').slice(0, 120)}…`,
          ),
        ]
        appendNotice(lines.join('\n\n'))
        return true
      }

      case 'mcp': {
        const bridge = getDesktopBridge()
        if (!bridge?.mcpStatuses) {
          appendNotice('MCP 外部工具服务仅在桌面客户端中可用。')
          return true
        }
        const statuses = await bridge.mcpStatuses().catch(() => [])
        const tools = bridge.mcpListTools ? await bridge.mcpListTools().catch(() => []) : []
        if (statuses.length === 0) {
          setSubTab('settings')
          setMcpOpen(true)
          onNotify?.('尚未配置 MCP 服务，可在下方粘贴配置 JSON', 'info')
          return true
        }
        const lines = [
          `**MCP 工具服务**`,
          ...statuses.map(
            (s) =>
              `- **${s.name}**：${s.connected ? `已连接（${s.toolCount} 个工具）` : s.error || '离线'}`,
          ),
          ...(tools.length > 0
            ? ['', `可用工具：${tools.map((t) => `\`${t.name}\``).join('、')}`]
            : []),
        ]
        appendNotice(lines.join('\n'))
        return true
      }

      case 'export': {
        const currentSession = sessions.find((s) => s.id === activeSessionId)
        if (currentSession) {
          await handleExportSession(currentSession)
          return true
        }
        const exportable = messagesRef.current.filter((m) => m.kind !== 'notice')
        if (exportable.length === 0) {
          onNotify?.('当前对话暂无可导出的消息', 'info')
          return true
        }
        const now = new Date().toISOString()
        const tempSession: ArchivedConversation = {
          id: 'temp-export',
          title: courseName,
          subject: courseName,
          mode: 'explain',
          source: 'cloud',
          modelUsed: byok.model,
          createdAt: now,
          updatedAt: now,
        }
        const md = formatConversationMarkdown(tempSession, exportable)
        const res = await saveExportFile({
          fileName: `${courseName.slice(0, 32)}.md`,
          content: md,
          mimeType: 'text/markdown;charset=utf-8',
          settings: qsSettings,
        })
        onNotify?.(res.savedPath ? `已导出至 ${res.savedPath}` : '已导出当前对话', 'success')
        return true
      }

      case 'help': {
        appendNotice(`**可用指令**\n\n${formatHelpMarkdown()}`)
        return true
      }
    }
  }

  const handleSend = async (
    overridePrompt?: string,
    options?: { forceNewSession?: boolean },
  ) => {
    const rawText = (overridePrompt ?? input).trim()
    if (!rawText || streaming || sendingRef.current) return

    if (!overridePrompt && rawText.startsWith('/')) {
      const handled = await handleSlashCommand(rawText)
      if (handled) return
    }

    if (!byok.apiKey.trim() && !/localhost|127\.0\.0\.1/i.test(byok.baseUrl)) {
      setSubTab('settings')
      onNotify?.('请先在「设置」填入 API Key', 'info')
      return
    }

    sendingRef.current = true
    const ctrl = new AbortController()
    abortRef.current = ctrl
    let sessionId = options?.forceNewSession ? null : activeSessionId
    let finalModelUsed: string | undefined = byok.model

    try {
      const adaptiveCtx = buildAdaptivePromptContext(learnerProfile, activeDoc, currentReadingPage)
      // Dynamic Long-Term Memory: L0 pinned preferences + L1 ONNX/BM25 query-time recall with decay
      const memoryRecall = await retrieveDynamicMemoriesForQuery({
        folderId: learnerProfile.folderId,
        query: rawText,
        topK: 5,
      })
      if (ctrl.signal.aborted) return
      const memoryBlock = memoryRecall.promptBlock

      // Hybrid Course RAG: Embedded ONNX semantic encoder + BM25 fused via RRF (falls back to BM25 on web)
      const ragResult = await retrieveCourseContextHybrid({
        query: rawText,
        folderId: activeFolder?.id ?? '',
        documents,
        notes,
        annotationsMap,
        glossary: activeFolder?.glossary,
        activeDocId: activeDoc?.id,
        topK: 4,
      })
      if (ctrl.signal.aborted) return

      const ragPromptBlock = formatRagPromptContext(ragResult)
      // External textbook Skill Packs enabled for this course (strictly lower priority than user course docs)
      const skillPackRef = await retrieveSkillPackContext(
        rawText,
        activeFolder?.id ?? '',
        activeFolder?.discipline,
        2,
      )
      if (ctrl.signal.aborted) return

      // On-demand discipline reference pack (only when the course has an explicit discipline)
      const disciplineRef = await retrieveDisciplineReferences({
        discipline: activeFolder?.discipline,
        query: rawText,
        topK: 2,
      })
      if (ctrl.signal.aborted) return

      const fullAdaptiveCtx = [
        adaptiveCtx,
        memoryBlock,
        ragPromptBlock,
        skillPackRef.promptBlock,
        disciplineRef.promptBlock,
      ]
        .filter(Boolean)
        .join('\n\n')
      const availableTools = await getAvailableAgentTools()
      if (ctrl.signal.aborted) return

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

      const safeTitle = rawText.replace(/\s+/g, ' ').trim().slice(0, 40) || '新对话'
      const safeSubject = courseName.replace(/\s+/g, ' ').trim().slice(0, 64) || '综合学习'
      const now = new Date().toISOString()
      let createdNewSession = false

      if (!sessionId) {
        sessionId = `chat-${Date.now()}`
        createdNewSession = true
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

      const baseMessages = createdNewSession ? [] : messagesRef.current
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

      const prevMessagesForApi = selectActiveHistoryForApi(
        [...baseMessages, userMsg],
        enrichedMessage,
      )

      const initialNextMessages = [...baseMessages, userMsg, asstMsg]
      messagesRef.current = initialNextMessages
      autoScrollRef.current = true
      setShowScrollToBottom(false)
      setInput('')
      setSubTab('chat')
      setMessages(initialNextMessages)
      // Persist user prompt immediately so it is never lost even if app closes mid-stream
      const afterSendArchive = saveConversationMessages(sessionId, [...baseMessages, userMsg])
      setSessions(afterSendArchive.sessions)
      setStreaming(true)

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
            title: d.name === 'search_knowledge_base' ? '检索资料中' : '处理中',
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

      if (ragResult.hits.length > 0) {
        upsertTrace({
          id: 'local-course-rag',
          kind: 'tool_result',
          title: `检索到 ${ragResult.hits.length} 处课程资料`,
          detail: ragResult.hits
            .map((h, i) => `[${i + 1}] ${h.chunk.citationLabel} — ${h.chunk.text.slice(0, 72)}...`)
            .join('\n'),
          status: 'done',
        })
      }

      try {
        await streamAgentWithTools({
          cfg: byok,
          history: prevMessagesForApi,
          adaptiveContext: fullAdaptiveCtx,
          tools: availableTools,
          getToolTitle: (name, args) => getFriendlyToolTitle(name, args),
          executeTool: (name, args) =>
            executeAgentTool(name, args, {
              folder: activeFolder,
              documents,
              notes,
              annotationsMap,
              activeDoc,
              currentPage: currentReadingPage,
              onJumpToPage,
              onUpdateDocumentPages,
            }),
          callbacks,
          signal: ctrl.signal,
        })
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
      }
    } finally {
      // Guarantee completed, partial (stopped), or error turns are archived locally
      if (sessionId && messagesRef.current.length > 0) {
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
    const msgs = loadChatArchive().messagesBySession[s.id] ?? []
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
    ? `relative shrink-0 ${
        fullHeight ? 'h-screen top-0' : 'h-[calc(100vh-48px)] top-12'
      } sticky border-l border-zinc-800/90 bg-[#0b0d12] flex flex-col text-zinc-100`
    : 'fixed top-12 right-0 bottom-0 z-40 border-l border-zinc-800/90 bg-[#0b0d12]/98 backdrop-blur-md shadow-[-12px_0_36px_rgba(0,0,0,0.45)] flex flex-col text-zinc-100'

  return (
    <aside className={containerClass} style={{ width: `${width}px`, maxWidth: '45vw' }}>
      {/* Left drag resize handle */}
      <div
        onMouseDown={() => {
          prevUserSelectRef.current = document.body.style.userSelect
          draggingWidthRef.current = true
          document.body.style.userSelect = 'none'
        }}
        className="absolute inset-y-0 left-0 w-1 cursor-ew-resize hover:bg-blue-500/40 transition-colors"
        title="调整宽度"
      />

      {/* Minimal Header */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-zinc-800/90 px-3">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`h-1.5 w-1.5 rounded-full shrink-0 ${
              byok.apiKey.trim() || /localhost|127\.0\.0\.1/i.test(byok.baseUrl)
                ? 'bg-emerald-400'
                : 'bg-zinc-600'
            }`}
          />
          <span
            className="text-xs font-medium tracking-tight text-zinc-100 truncate"
            title={activeSession ? activeSession.title : 'AI 导师'}
          >
            {activeSession ? activeSession.title : 'AI 导师'}
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={handleNewChat}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100 transition-colors"
            title="新对话"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
          </button>
          {allowPin && (
            <button
              type="button"
              onClick={onTogglePin}
              className={`rounded-md p-1.5 transition-colors ${
                pinned
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100'
              }`}
              title={pinned ? '切换悬浮窗口' : '切换并排分栏'}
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

      {/* Quiet Text Tabs */}
      <div className="flex items-center gap-1 border-b border-zinc-800/70 px-3 py-1.5 text-[11.5px]">
        {(
          [
            { id: 'chat', label: '对话' },
            { id: 'profile', label: '画像' },
            { id: 'history', label: '历史' },
            { id: 'settings', label: '设置' },
          ] as const
        ).map((t) => {
          const active = subTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`rounded-md px-2 py-0.5 transition-colors ${
                active
                  ? 'bg-zinc-800 text-zinc-100 font-medium'
                  : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          )
        })}
      </div>

      {/* TAB 1: Chat */}
      {subTab === 'chat' && (
        <>
          <div className="relative flex-1 min-h-0 flex flex-col">
          <div
            ref={chatScrollRef}
            onWheel={(e) => {
              if (e.deltaY < 0) {
                programmaticScrollRef.current = false
                autoScrollRef.current = false
                const el = e.currentTarget
                if (el.scrollHeight > el.clientHeight + 40) {
                  setShowScrollToBottom(true)
                }
              }
            }}
            onPointerDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              // Immediately yield if user grabs the scrollbar thumb
              if (e.clientX >= rect.right - 18) {
                programmaticScrollRef.current = false
                autoScrollRef.current = false
              }
            }}
            onScroll={(e) => {
              if (programmaticScrollRef.current) return
              const el = e.currentTarget
              const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
              const nearBottom = distFromBottom <= 36
              autoScrollRef.current = nearBottom
              setShowScrollToBottom(!nearBottom && el.scrollHeight > el.clientHeight + 80)
            }}
            className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4"
          >
            {messages.length === 0 ? (
              <div className="pt-8 space-y-4">
                <div className="px-0.5 text-xs text-zinc-500">{courseName}</div>

                {learnerProfile.suggestions.length > 0 ? (
                  <div className="space-y-1.5">
                    {learnerProfile.suggestions.map((sug) => (
                      <div
                        key={sug.id}
                        className="group relative rounded-lg border border-zinc-800/80 bg-zinc-900/35 px-3 py-2.5 hover:border-zinc-700 hover:bg-zinc-900/70 transition-colors"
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
                          <div className="text-[12.5px] font-medium text-zinc-200 truncate">
                            {sug.title}
                          </div>
                          <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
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
                          className="absolute top-2.5 right-2 rounded p-0.5 text-zinc-600 opacity-0 group-hover:opacity-100 hover:text-zinc-300"
                          title="忽略"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {[
                      {
                        title: `梳理《${courseName}》的核心概念`,
                        prompt: `请用清晰的直觉和公式，帮我梳理《${courseName}》最核心的概念和易错点。`,
                      },
                      {
                        title: '出一道练习题，分步引导我做',
                        prompt: `我想练一道《${courseName}》的典型题，请先出题并提示第一步思路，等我回答再继续。`,
                      },
                    ].map((s) => (
                      <button
                        key={s.title}
                        type="button"
                        onClick={() => void handleSend(s.prompt)}
                        className="w-full text-left rounded-lg border border-zinc-800/80 bg-zinc-900/35 px-3 py-2.5 text-[12.5px] text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900/70 hover:text-zinc-100 transition-colors"
                      >
                        {s.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isLastStreaming = streaming && idx === messages.length - 1
                if (msg.kind === 'compact') {
                  return (
                    <CompactCheckpointCard
                      key={msg.id}
                      msg={msg}
                      documents={documents}
                      folderId={activeFolder?.id}
                      onJumpToPage={onJumpToPage}
                    />
                  )
                }
                if (msg.kind === 'notice') {
                  return (
                    <div
                      key={msg.id}
                      className="rounded-xl border border-zinc-800/80 bg-zinc-900/45 px-3 py-2.5 text-[12px] leading-relaxed text-zinc-300"
                    >
                      <div
                        className="qs-markdown-preview space-y-1.5 break-words"
                        onClick={(e) => {
                          const btn = (e.target as HTMLElement | null)?.closest(
                            '[data-cite-doc]',
                          ) as HTMLElement | null
                          if (!btn || !onJumpToPage) return
                          const docId = btn.getAttribute('data-cite-doc')
                          const page = Number(btn.getAttribute('data-cite-page') || '1')
                          if (docId) onJumpToPage(docId, page)
                        }}
                        dangerouslySetInnerHTML={{
                          __html: decorateClickableCitations(
                            renderMarkdownWithMath(msg.content),
                            documents,
                            activeFolder?.id,
                          ),
                        }}
                      />
                    </div>
                  )
                }
                if (msg.role === 'user') {
                  const renderUserMath = hasMathExpression(msg.content)
                  return (
                    <div key={msg.id} className="flex justify-end">
                      {renderUserMath ? (
                        <div
                          className="qs-markdown-preview max-w-[88%] rounded-2xl bg-zinc-800/90 px-3.5 py-2 text-[13px] leading-relaxed text-zinc-100 break-words"
                          dangerouslySetInnerHTML={{
                            __html: renderMarkdownWithMath(msg.content),
                          }}
                        />
                      ) : (
                        <div className="max-w-[88%] rounded-2xl bg-zinc-800/90 px-3.5 py-2 text-[13px] leading-relaxed text-zinc-100 whitespace-pre-wrap break-words">
                          {msg.content}
                        </div>
                      )}
                    </div>
                  )
                }
                return (
                  <div key={msg.id} data-msg-id={msg.id} className="group space-y-1.5">
                    <CompactTracePill trace={msg.trace} streaming={isLastStreaming} />
                    {msg.content ? (
                      <div
                        className="qs-markdown-preview text-[13.5px] leading-relaxed text-zinc-200 space-y-2 break-words"
                        onClick={(e) => {
                          const btn = (e.target as HTMLElement | null)?.closest(
                            '[data-cite-doc]',
                          ) as HTMLElement | null
                          if (!btn || !onJumpToPage) return
                          const docId = btn.getAttribute('data-cite-doc')
                          const page = Number(btn.getAttribute('data-cite-page') || '1')
                          if (docId) onJumpToPage(docId, page)
                        }}
                        dangerouslySetInnerHTML={{
                          __html: decorateClickableCitations(
                            renderMarkdownWithMath(msg.content),
                            documents,
                            activeFolder?.id,
                          ),
                        }}
                      />
                    ) : isLastStreaming ? (
                      <div className="text-xs text-zinc-500">思考中…</div>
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
                          <div className="relative" data-distill-menu>
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault()
                              }}
                              onClick={(e) => {
                                const msgEl = (e.currentTarget as HTMLElement).closest(
                                  '[data-msg-id]',
                                )
                                const sel = window.getSelection()
                                const inThisMsg = Boolean(
                                  sel &&
                                    msgEl &&
                                    sel.anchorNode &&
                                    sel.focusNode &&
                                    msgEl.contains(sel.anchorNode) &&
                                    msgEl.contains(sel.focusNode),
                                )
                                const selectedText = inThisMsg ? (sel?.toString().trim() || '') : ''
                                setDistillMenu((curr) =>
                                  curr?.msgId === msg.id
                                    ? null
                                    : { msgId: msg.id, selectedText },
                                )
                              }}
                              className="inline-flex items-center gap-1 hover:text-zinc-200"
                              title="沉淀为当前页批注或独立新笔记"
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

                        {sanitizeDisplayModel(msg.modelUsed) && (
                          <span className="font-mono">{sanitizeDisplayModel(msg.modelUsed)}</span>
                        )}
                      </div>
                    )}
                  </div>
                )
              })
            )}
            <div ref={bottomRef} />
          </div>

          {showScrollToBottom && (
            <button
              type="button"
              onClick={() => {
                autoScrollRef.current = true
                setShowScrollToBottom(false)
                pinChatToBottom(true)
              }}
              className="absolute bottom-3 right-3.5 z-20 inline-flex h-7 w-7 items-center justify-center rounded-full border border-zinc-700/90 bg-[#12151e]/95 text-zinc-300 shadow-lg transition hover:border-zinc-500 hover:text-white"
              title="回到底部"
              aria-label="回到底部"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          )}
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

            <div className="relative rounded-xl border border-zinc-800 bg-[#10131a] focus-within:border-zinc-600 transition-colors">
              {slashMatches.length > 0 && (
                <div className="absolute bottom-full left-0 right-0 z-30 mb-1.5 overflow-hidden rounded-xl border border-zinc-800 bg-[#12151e] py-1 shadow-2xl">
                  {slashMatches.map((cmd, idx) => {
                    const active = idx === slashIndex % slashMatches.length
                    return (
                      <button
                        key={cmd.name}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseEnter={() => setSlashIndex(idx)}
                        onClick={() => {
                          if (cmd.requiresArgs) {
                            setInput(`/${cmd.name} `)
                            setSlashDismissed(false)
                            inputRef.current?.focus()
                          } else {
                            void handleSlashCommand(`/${cmd.name}`)
                          }
                        }}
                        className={`flex w-full items-center justify-between gap-3 px-3 py-1.5 text-left transition-colors ${
                          active ? 'bg-zinc-800/90 text-zinc-100' : 'text-zinc-300 hover:bg-zinc-800/60'
                        }`}
                      >
                        <span className="font-mono text-[11.5px] text-zinc-100">{cmd.usage}</span>
                        <span className="truncate text-[11px] text-zinc-400">{cmd.description}</span>
                      </button>
                    )
                  })}
                </div>
              )}

              <textarea
                ref={inputRef}
                rows={2}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value)
                  setSlashIndex(0)
                  setSlashDismissed(false)
                }}
                onKeyDown={(e) => {
                  if (slashMatches.length > 0 && !e.nativeEvent.isComposing) {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault()
                      setSlashIndex((i) => (i + 1) % slashMatches.length)
                      return
                    }
                    if (e.key === 'ArrowUp') {
                      e.preventDefault()
                      setSlashIndex((i) => (i - 1 + slashMatches.length) % slashMatches.length)
                      return
                    }
                    if (e.key === 'Escape') {
                      e.preventDefault()
                      setSlashDismissed(true)
                      return
                    }
                    if (e.key === 'Tab') {
                      e.preventDefault()
                      const picked = slashMatches[slashIndex % slashMatches.length]
                      if (picked) {
                        setInput(`/${picked.name}${picked.acceptsArgs ? ' ' : ''}`)
                        setSlashIndex(0)
                      }
                      return
                    }
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      const picked = slashMatches[slashIndex % slashMatches.length]
                      if (picked) {
                        if (picked.requiresArgs) {
                          setInput(`/${picked.name} `)
                          setSlashDismissed(false)
                        } else {
                          void handleSlashCommand(`/${picked.name}`)
                        }
                      }
                      return
                    }
                  }
                  if (e.altKey && e.key.toLowerCase() === 'm' && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    handleOpenFormulaModal()
                    return
                  }
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    void handleSend()
                  }
                }}
                placeholder="输入问题，或输入 / 使用指令…"
                className="w-full bg-transparent px-3 pt-2.5 pb-1 text-[13px] text-zinc-100 placeholder:text-zinc-500 outline-none resize-none max-h-36"
              />

              <div className="flex items-center justify-between gap-2 px-2.5 pb-2 pt-1">
                <div className="flex items-center gap-2 min-w-0">
                  {voiceState === 'recording' ? (
                    <div className="inline-flex items-center gap-1.5 text-[11px] text-rose-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
                      <span className="font-mono">
                        录音中 {Math.floor(recordingSec / 60)}:{String(recordingSec % 60).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        onClick={handleCancelVoice}
                        className="ml-1 text-[10.5px] text-zinc-400 hover:text-zinc-200"
                      >
                        取消
                      </button>
                    </div>
                  ) : voiceState === 'transcribing' ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      识别中…
                    </span>
                  ) : (
                    <span className="truncate font-mono text-[10.5px] text-zinc-500">
                      {byok.model}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleOpenFormulaModal}
                    disabled={streaming}
                    className="h-7 w-7 rounded-full text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100 flex items-center justify-center transition-colors disabled:opacity-30"
                    title="插入公式 (Alt+M)"
                    aria-label="插入公式"
                  >
                    <Sigma className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => void handleToggleVoiceInput()}
                    disabled={streaming || voiceState === 'transcribing'}
                    className={`h-7 w-7 rounded-full flex items-center justify-center transition-colors disabled:opacity-30 ${
                      voiceState === 'recording'
                        ? 'bg-rose-500/20 text-rose-400 ring-1 ring-rose-500/50 hover:bg-rose-500/30'
                        : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100'
                    }`}
                    title={voiceState === 'recording' ? '完成录音并转文字' : '语音输入'}
                    aria-label={voiceState === 'recording' ? '完成录音并转文字' : '语音输入'}
                  >
                    {voiceState === 'recording' ? (
                      <Square className="h-2.5 w-2.5 fill-current" />
                    ) : (
                      <Mic className="h-3.5 w-3.5" />
                    )}
                  </button>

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
                      disabled={!input.trim() || voiceState !== 'idle'}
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
                    {h.docTitle}（第 {h.pageNumber} 页）
                  </div>
                  <div className="text-[10.5px] text-zinc-500 mt-0.5">
                    停留 {formatStudyDuration(h.activeSeconds)}，回翻 {h.revisits} 次，查词{' '}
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

          {/* Structured Semantic Long-Term Memory (transparent & user-editable) */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-medium text-zinc-300">长期记忆</span>
              <span className="text-[10.5px] text-zinc-500">{courseMemories.length} 条</span>
            </div>
            {courseMemories.length === 0 ? (
              <p className="text-[11px] text-zinc-500">
                对话中识别到的易错点或讲解偏好会自动沉淀在这里，也可手动添加。
              </p>
            ) : (
              <div className="space-y-1">
                {courseMemories.slice(0, 12).map((mem) => (
                  <div
                    key={mem.id}
                    className="group flex items-start justify-between gap-2 rounded-lg bg-zinc-950/60 px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0 flex-1 text-zinc-300 leading-relaxed">
                      <span className="mr-1.5 text-[10px] text-zinc-500">
                        {mem.category === 'weakness'
                          ? '易错'
                          : mem.category === 'mastered'
                            ? '已掌握'
                            : '偏好'}
                      </span>
                      <span>{mem.fact}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteLearnerMemory(mem.id)}
                      className="mt-0.5 shrink-0 rounded p-0.5 text-zinc-600 opacity-0 group-hover:opacity-100 hover:text-zinc-300"
                      title="删除记忆"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <input
              value={newMemoryDraft}
              onChange={(e) => setNewMemoryDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newMemoryDraft.trim()) {
                  e.preventDefault()
                  upsertLearnerMemory({
                    folderId: learnerProfile.folderId,
                    category: 'preference',
                    fact: newMemoryDraft.trim(),
                    source: 'user',
                  })
                  setNewMemoryDraft('')
                }
              }}
              placeholder="手动添加一条偏好或薄弱点，回车保存…"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-[11px] text-zinc-200 placeholder-zinc-500 outline-none focus:border-zinc-600"
            />
          </div>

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
                className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800/80 px-2 py-0.5 text-[10.5px] text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
              >
                {compressingMap ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                {compressingMap ? '生成中…' : '生成摘要'}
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
          {/* Top Search (New Chat lives solely in the top header) */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
              placeholder="搜索对话、课程或内容…"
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
                            <div className="mt-1 flex items-center gap-2 text-[10.5px] text-zinc-500 truncate">
                              <span className="truncate max-w-[110px]">{s.subject}</span>
                              {sanitizeDisplayModel(s.modelUsed) && (
                                <span className="truncate font-mono max-w-[120px] text-zinc-400">
                                  {sanitizeDisplayModel(s.modelUsed)}
                                </span>
                              )}
                              {typeof s.messageCount === 'number' && s.messageCount > 0 && (
                                <span className="shrink-0">{s.messageCount} 条</span>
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
                                onClick={() => {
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

      {/* TAB 4: Settings (Single Model API Config) */}
      {subTab === 'settings' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-200">模型 API</span>
              <button
                type="button"
                onClick={() => {
                  const saved = saveByokConfig(byok)
                  setByok(saved)
                  onSyncApiSettings?.(saved)
                  onNotify?.('已保存', 'success')
                }}
                className="rounded-md bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-950 hover:bg-white transition-colors"
              >
                保存
              </button>
            </div>
            <AiModelConfigFields
              compact
              baseUrl={byok.baseUrl}
              model={byok.model}
              apiKey={byok.apiKey}
              onChange={(patch) => {
                const next = { ...byok, ...patch }
                setByok(next)
                saveByokConfig(next)
                onSyncApiSettings?.(next)
              }}
            />
          </div>

          {/* Collapsible Cloud Voice Input API Config */}
          {(() => {
            const effectiveVoice = resolveEffectiveVoiceConfig(voiceCfg, byok)
            const detectedVoiceId = detectVoiceProviderId(voiceCfg.baseUrl)
            const activeVoiceId =
              forceCustomVoiceProvider || detectedVoiceId === VOICE_CUSTOM_PROVIDER_ID
                ? VOICE_CUSTOM_PROVIDER_ID
                : detectedVoiceId
            const activeVoicePreset = getVoiceProviderPreset(activeVoiceId)
            const updateVoice = (patch: Partial<VoiceInputConfig>) => {
              const next = { ...voiceCfg, ...patch }
              setVoiceCfg(next)
              saveVoiceInputConfig(next)
            }

            return (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 space-y-2">
                <button
                  type="button"
                  onClick={() => setVoiceOpen((v) => !v)}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="text-xs font-medium text-zinc-200">语音输入</span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                    {effectiveVoice.ready
                      ? effectiveVoice.inheritedFromChat
                        ? '沿用对话 Key'
                        : '已配置'
                      : '未配置'}
                    {voiceOpen ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                  </span>
                </button>

                {voiceOpen && (
                  <div className="space-y-2 pt-1 text-[11px]">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[10.5px] text-zinc-400">服务商</label>
                        <select
                          value={activeVoiceId}
                          onChange={(e) => {
                            const nextId = e.target.value
                            if (nextId === VOICE_CUSTOM_PROVIDER_ID) {
                              setForceCustomVoiceProvider(true)
                              return
                            }
                            const preset = getVoiceProviderPreset(nextId)
                            if (!preset) return
                            setForceCustomVoiceProvider(false)
                            updateVoice({ baseUrl: preset.baseUrl, model: preset.model })
                          }}
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-[11px] text-zinc-200 outline-none focus:border-zinc-600"
                        >
                          {VOICE_PROVIDER_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                          <option value={VOICE_CUSTOM_PROVIDER_ID}>自定义</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-[10.5px] text-zinc-400">语种</label>
                        <select
                          value={voiceCfg.language}
                          onChange={(e) =>
                            updateVoice({
                              language: e.target.value as VoiceInputConfig['language'],
                            })
                          }
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-[11px] text-zinc-200 outline-none focus:border-zinc-600"
                        >
                          <option value="auto">自动识别</option>
                          <option value="zh">中文</option>
                          <option value="en">English</option>
                        </select>
                      </div>
                    </div>

                    {activeVoiceId === VOICE_CUSTOM_PROVIDER_ID && (
                      <div>
                        <label className="mb-1 block text-[10.5px] text-zinc-400">Base URL</label>
                        <input
                          value={voiceCfg.baseUrl}
                          onChange={(e) => updateVoice({ baseUrl: e.target.value })}
                          placeholder="https://api.example.com/v1"
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-[11px] text-zinc-200 placeholder-zinc-500 outline-none focus:border-zinc-600"
                        />
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-[10.5px] text-zinc-400">模型</label>
                      <input
                        value={voiceCfg.model}
                        onChange={(e) => updateVoice({ model: e.target.value })}
                        placeholder="FunAudioLLM/SenseVoiceSmall"
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-[11px] text-zinc-200 placeholder-zinc-500 outline-none focus:border-zinc-600"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="text-[10.5px] text-zinc-400">API Key</label>
                        {activeVoicePreset && (
                          <a
                            href={activeVoicePreset.keyUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-[10.5px] text-zinc-400 hover:text-zinc-200"
                          >
                            <span>获取 Key</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                      <input
                        type="password"
                        value={voiceCfg.apiKey}
                        onChange={(e) => updateVoice({ apiKey: e.target.value })}
                        placeholder={
                          effectiveVoice.inheritedFromChat
                            ? '已自动沿用上方对话 API Key'
                            : activeVoicePreset?.placeholder || 'sk-...'
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-[11px] text-zinc-200 placeholder-zinc-500 outline-none focus:border-zinc-600"
                      />
                    </div>
                  </div>
                )}
              </div>
            )
          })()}

          {/* Collapsible Discipline Skill Extension Packs */}
          {(() => {
            void skillBindTick
            const currentFolderId = activeFolder?.id ?? ''
            const enabledIds = getCourseEnabledSkillPackIds(currentFolderId, activeFolder?.discipline)
            const activeForCourse = installedSkills.filter((p) =>
              enabledIds.includes(p.manifest.id),
            ).length
            return (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 space-y-2">
                <button
                  type="button"
                  onClick={() => setSkillsOpen((v) => !v)}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="text-xs font-medium text-zinc-200">教材扩展包</span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                    {installedSkills.length > 0
                      ? `本课启用 ${activeForCourse}/${installedSkills.length}`
                      : '未安装'}
                    {skillsOpen ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                  </span>
                </button>

                {skillsOpen && (
                  <div className="space-y-2.5 pt-1">
                    <p className="text-[10.5px] leading-relaxed text-zinc-500">
                      作为外部补充参考，课程原件始终优先。
                    </p>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={loadingRegistry}
                        onClick={async () => {
                          setLoadingRegistry(true)
                          try {
                            const entries = await fetchSkillPackRegistry(DEFAULT_SKILL_REGISTRY_URL)
                            setRegistryEntries(entries)
                            if (entries.length === 0) {
                              onNotify?.('扩展包仓库暂无可下载条目', 'info')
                            }
                          } catch (err) {
                            onNotify?.(
                              err instanceof Error ? `拉取失败：${err.message}` : '无法连接 GitHub 仓库',
                              'error',
                            )
                          } finally {
                            setLoadingRegistry(false)
                          }
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-[11px] text-zinc-200 hover:border-zinc-500 disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3 w-3 ${loadingRegistry ? 'animate-spin' : ''}`} />
                        {loadingRegistry ? '拉取中…' : '从 GitHub 获取'}
                      </button>

                      <button
                        type="button"
                        onClick={() => skillFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-[11px] text-zinc-300 hover:border-zinc-600 hover:text-white"
                        title="导入 .zip 扩展包或单个/多个 .md / SKILL.md 文件"
                      >
                        <Upload className="h-3 w-3" />
                        导入文件
                      </button>
                      <button
                        type="button"
                        onClick={() => skillFolderInputRef.current?.click()}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-[11px] text-zinc-300 hover:border-zinc-600 hover:text-white"
                        title="导入整个本地 Skill 文件夹"
                      >
                        <FolderOpen className="h-3 w-3" />
                        文件夹
                      </button>
                      <input
                        ref={skillFileInputRef}
                        type="file"
                        accept=".zip,.md,.json"
                        multiple
                        className="hidden"
                        onChange={async (e) => {
                          const files = e.target.files
                          if (!files || files.length === 0) return
                          try {
                            const parsed = await parseSkillPackFiles(files)
                            const next = installSkillPack(parsed)
                            setInstalledSkills(next)
                            setSkillBindTick((t) => t + 1)
                            onNotify?.(`已导入扩展包「${parsed.manifest.name}」`, 'success')
                          } catch (err) {
                            onNotify?.(
                              err instanceof Error ? err.message : '导入扩展包失败',
                              'error',
                            )
                          } finally {
                            e.target.value = ''
                          }
                        }}
                      />
                      <input
                        ref={skillFolderInputRef}
                        type="file"
                        multiple
                        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                        className="hidden"
                        onChange={async (e) => {
                          const files = e.target.files
                          if (!files || files.length === 0) return
                          try {
                            const parsed = await parseSkillPackFiles(files)
                            const next = installSkillPack(parsed)
                            setInstalledSkills(next)
                            setSkillBindTick((t) => t + 1)
                            onNotify?.(`已导入扩展包「${parsed.manifest.name}」`, 'success')
                          } catch (err) {
                            onNotify?.(
                              err instanceof Error ? err.message : '导入文件夹失败',
                              'error',
                            )
                          } finally {
                            e.target.value = ''
                          }
                        }}
                      />
                    </div>

                    {/* Installed Packs */}
                    {installedSkills.length > 0 && (
                      <div className="space-y-1.5">
                        {installedSkills.map((pack) => {
                          const enabled = enabledIds.includes(pack.manifest.id)
                          return (
                            <div
                              key={pack.manifest.id}
                              className="rounded-lg border border-zinc-800/90 bg-zinc-950/60 px-2.5 py-2 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={enabled}
                                    onChange={() => {
                                      toggleCourseSkillPack(
                                        currentFolderId,
                                        pack.manifest.id,
                                        activeFolder?.discipline,
                                      )
                                      setSkillBindTick((t) => t + 1)
                                    }}
                                    className="h-3.5 w-3.5 rounded border-zinc-700 accent-zinc-200"
                                  />
                                  <span className="truncate text-[11.5px] font-medium text-zinc-200">
                                    {pack.manifest.name}
                                  </span>
                                </label>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <span className="text-[10px] text-zinc-500">
                                    {pack.chapters.length} 章
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInstalledSkills(uninstallSkillPack(pack.manifest.id))
                                      setSkillBindTick((t) => t + 1)
                                      onNotify?.(`已移除「${pack.manifest.name}」`, 'info')
                                    }}
                                    className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-300"
                                    title="移除扩展包"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                              {pack.manifest.sources.length > 0 && (
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pl-5">
                                  {pack.manifest.sources.slice(0, 2).map((src) => (
                                    <a
                                      key={src.url}
                                      href={src.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-0.5 text-[10px] text-zinc-500 hover:text-zinc-300"
                                    >
                                      <span>{src.title}</span>
                                      <ExternalLink className="h-2.5 w-2.5" />
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {/* Remote GitHub Registry Results */}
                    {registryEntries.length > 0 && (
                      <div className="space-y-1.5 border-t border-zinc-800/70 pt-2">
                        <div className="text-[10.5px] font-medium text-zinc-400">可下载扩展包</div>
                        {registryEntries.map((entry) => {
                          const isInstalled = installedSkills.some(
                            (p) => p.manifest.id === entry.id,
                          )
                          const isInstalling = installingSkillId === entry.id
                          return (
                            <div
                              key={entry.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-950/40 px-2.5 py-2"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[11px] font-medium text-zinc-200">
                                  {entry.name}
                                </div>
                                <div className="truncate text-[10px] text-zinc-500">
                                  {entry.description}
                                  {entry.sizeKb ? `（${entry.sizeKb} KB）` : ''}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={isInstalling}
                                onClick={async () => {
                                  setInstallingSkillId(entry.id)
                                  try {
                                    const pack = await downloadAndInstallSkillPack(entry)
                                    setInstalledSkills(listInstalledSkillPacks())
                                    setSkillBindTick((t) => t + 1)
                                    onNotify?.(`已安装「${pack.manifest.name}」`, 'success')
                                  } catch (err) {
                                    onNotify?.(
                                      err instanceof Error ? `安装失败：${err.message}` : '下载失败',
                                      'error',
                                    )
                                  } finally {
                                    setInstallingSkillId(null)
                                  }
                                }}
                                className="shrink-0 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10.5px] text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
                              >
                                {isInstalling ? '安装中…' : isInstalled ? '更新' : '安装'}
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })()}

          {/* Collapsible Open Research & Local Connectors */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 space-y-2">
            <button
              type="button"
              onClick={() => setConnectorsOpen((v) => !v)}
              className="flex w-full items-center justify-between text-left"
            >
              <span className="text-xs font-medium text-zinc-200">开放连接器</span>
              <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                {getActiveConnectorNames(connectorsCfg).length} 已开启
                {connectorsOpen ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
              </span>
            </button>

            {connectorsOpen && (
              <div className="space-y-2 pt-1 text-[11px]">
                <p className="text-[10.5px] leading-relaxed text-zinc-500">
                  仅接入本机开放工具与公开科研接口。
                </p>

                {/* Math Verifier */}
                <label className="flex cursor-pointer items-center justify-between rounded-lg bg-zinc-950/60 px-2.5 py-2">
                  <div>
                    <div className="text-zinc-200">公式验算</div>
                    <div className="text-[10px] text-zinc-500">矩阵与微积分本机核对</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={connectorsCfg.mathVerifierEnabled}
                    onChange={(e) =>
                      setConnectorsCfg(
                        saveConnectorsConfig({
                          ...connectorsCfg,
                          mathVerifierEnabled: e.target.checked,
                        }),
                      )
                    }
                    className="h-3.5 w-3.5 accent-zinc-200"
                  />
                </label>

                {/* arXiv */}
                <label className="flex cursor-pointer items-center justify-between rounded-lg bg-zinc-950/60 px-2.5 py-2">
                  <div>
                    <div className="text-zinc-200">arXiv</div>
                    <div className="text-[10px] text-zinc-500">查论文摘要与 PDF 链接</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={connectorsCfg.arxivEnabled}
                    onChange={(e) =>
                      setConnectorsCfg(
                        saveConnectorsConfig({ ...connectorsCfg, arxivEnabled: e.target.checked }),
                      )
                    }
                    className="h-3.5 w-3.5 accent-zinc-200"
                  />
                </label>

                {/* Wikipedia */}
                <label className="flex cursor-pointer items-center justify-between rounded-lg bg-zinc-950/60 px-2.5 py-2">
                  <div>
                    <div className="text-zinc-200">Wikipedia</div>
                    <div className="text-[10px] text-zinc-500">查词条摘要与出处</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={connectorsCfg.wikipediaEnabled}
                    onChange={(e) =>
                      setConnectorsCfg(
                        saveConnectorsConfig({
                          ...connectorsCfg,
                          wikipediaEnabled: e.target.checked,
                        }),
                      )
                    }
                    className="h-3.5 w-3.5 accent-zinc-200"
                  />
                </label>

                {/* Local Obsidian Vault (Desktop) */}
                {Boolean(getDesktopBridge()?.connectorObsidianSelect) && (
                  <div className="rounded-lg bg-zinc-950/60 px-2.5 py-2 space-y-1.5">
                    <label className="flex cursor-pointer items-center justify-between">
                      <div>
                        <div className="text-zinc-200">Obsidian</div>
                        <div className="text-[10px] text-zinc-500">读写本地 Markdown 目录</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={connectorsCfg.obsidianEnabled}
                        onChange={(e) =>
                          setConnectorsCfg(
                            saveConnectorsConfig({
                              ...connectorsCfg,
                              obsidianEnabled: e.target.checked,
                            }),
                          )
                        }
                        className="h-3.5 w-3.5 accent-zinc-200"
                      />
                    </label>
                    {connectorsCfg.obsidianEnabled && (
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <span
                          className="min-w-0 flex-1 truncate rounded border border-zinc-800 bg-zinc-900/70 px-2 py-1 font-mono text-[10px] text-zinc-400"
                          title={connectorsCfg.obsidianVaultDir || '未选择'}
                        >
                          {connectorsCfg.obsidianVaultDir || '未选择文件夹'}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            const dir = await pickObsidianVaultFolder(
                              connectorsCfg.obsidianVaultDir,
                            )
                            if (dir) {
                              setConnectorsCfg(
                                saveConnectorsConfig({ ...connectorsCfg, obsidianVaultDir: dir }),
                              )
                              onNotify?.('已绑定 Obsidian 目录', 'success')
                            }
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10.5px] text-zinc-200 hover:bg-zinc-800"
                        >
                          <FolderOpen className="h-3 w-3" />
                          选择
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Local AnkiConnect (Desktop) */}
                {Boolean(getDesktopBridge()?.connectorAnkiStatus) && (
                  <div className="rounded-lg bg-zinc-950/60 px-2.5 py-2 space-y-1.5">
                    <label className="flex cursor-pointer items-center justify-between">
                      <div>
                        <div className="text-zinc-200">Anki</div>
                        <div className="text-[10px] text-zinc-500">推送记忆卡片到本机 Anki</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={connectorsCfg.ankiEnabled}
                        onChange={(e) =>
                          setConnectorsCfg(
                            saveConnectorsConfig({
                              ...connectorsCfg,
                              ankiEnabled: e.target.checked,
                            }),
                          )
                        }
                        className="h-3.5 w-3.5 accent-zinc-200"
                      />
                    </label>
                    {connectorsCfg.ankiEnabled && (
                      <div className="space-y-1.5 pt-0.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            value={connectorsCfg.ankiDefaultDeck}
                            onChange={(e) =>
                              setConnectorsCfg(
                                saveConnectorsConfig({
                                  ...connectorsCfg,
                                  ankiDefaultDeck: e.target.value,
                                }),
                              )
                            }
                            placeholder="默认牌组名（如 QuickStart）"
                            className="min-w-0 flex-1 rounded border border-zinc-800 bg-zinc-900/80 px-2 py-1 text-[10.5px] text-zinc-200 outline-none focus:border-zinc-600"
                          />
                          <button
                            type="button"
                            disabled={testingAnki}
                            onClick={async () => {
                              setTestingAnki(true)
                              try {
                                const res = await testAnkiConnection(connectorsCfg.ankiEndpoint)
                                setAnkiStatusMsg(
                                  res.connected
                                    ? `已连接（${res.decks.length} 个牌组）`
                                    : res.error || '未检测到运行中的 Anki',
                                )
                              } finally {
                                setTestingAnki(false)
                              }
                            }}
                            className="shrink-0 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10.5px] text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
                          >
                            {testingAnki ? '检测中…' : '检测'}
                          </button>
                        </div>
                        {ankiStatusMsg && (
                          <div className="text-[10px] text-zinc-400">{ankiStatusMsg}</div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Collapsible External MCP Protocol Config (Desktop only, quiet by default) */}
          {Boolean(getDesktopBridge()?.mcpGetConfig) && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 space-y-2">
              <button
                type="button"
                onClick={() => setMcpOpen((v) => !v)}
                className="flex w-full items-center justify-between text-left"
              >
                <span className="text-xs font-medium text-zinc-200">MCP 工具服务</span>
                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                  {mcpStatuses.filter((s) => s.connected).length > 0
                    ? `${mcpStatuses.filter((s) => s.connected).length} 已连接`
                    : '未配置'}
                  {mcpOpen ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronRight className="h-3 w-3" />
                  )}
                </span>
              </button>

              {mcpOpen && (
                <div className="space-y-2 pt-1">
                  {mcpStatuses.length > 0 && (
                    <div className="space-y-1">
                      {mcpStatuses.map((st) => (
                        <div
                          key={st.id}
                          className="flex items-center justify-between rounded-lg bg-zinc-950/60 px-2 py-1 text-[11px]"
                        >
                          <span className="truncate text-zinc-300">{st.name}</span>
                          <span className={st.connected ? 'text-emerald-400' : 'text-zinc-500'}>
                            {st.connected ? `${st.toolCount} 工具` : st.error || '离线'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <textarea
                    rows={6}
                    value={mcpJsonDraft}
                    onChange={(e) => setMcpJsonDraft(e.target.value)}
                    spellCheck={false}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2 font-mono text-[10.5px] leading-relaxed text-zinc-300 outline-none focus:border-zinc-600"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-zinc-500">
                      支持标准 MCP stdio / HTTP 服务配置
                    </span>
                    <button
                      type="button"
                      disabled={savingMcp}
                      onClick={async () => {
                        const bridge = getDesktopBridge()
                        if (!bridge?.mcpSaveConfig) return
                        setSavingMcp(true)
                        try {
                          const parsed = JSON.parse(mcpJsonDraft) as {
                            servers?: McpServerConfig[]
                          }
                          if (!parsed || !Array.isArray(parsed.servers)) {
                            throw new Error('JSON 需包含 servers 数组')
                          }
                          const saved = await bridge.mcpSaveConfig({ servers: parsed.servers })
                          setMcpJsonDraft(JSON.stringify(saved, null, 2))
                          if (bridge.mcpListTools) await bridge.mcpListTools().catch(() => [])
                          if (bridge.mcpStatuses) {
                            setMcpStatuses(await bridge.mcpStatuses().catch(() => []))
                          }
                          onNotify?.('MCP 配置已生效', 'success')
                        } catch (err) {
                          onNotify?.(
                            err instanceof Error ? `配置无效：${err.message}` : 'JSON 格式错误',
                            'error',
                          )
                        } finally {
                          setSavingMcp(false)
                        }
                      }}
                      className="rounded-md bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-950 hover:bg-white disabled:opacity-40"
                    >
                      {savingMcp ? '连接中…' : '保存并连接'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {formulaModalOpen && (
        <Suspense fallback={null}>
          <MathFormulaModal
            open={formulaModalOpen}
            onClose={() => setFormulaModalOpen(false)}
            onConfirm={(latex, display) => {
              const trimmed = latex.trim()
              if (trimmed) {
                insertIntoComposer(display ? `\n$$${trimmed}$$\n` : `$${trimmed}$`)
              }
              setFormulaModalOpen(false)
            }}
          />
        </Suspense>
      )}
    </aside>
  )
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

/**
 * Turns inline [DocTitle · P12] citations in rendered HTML (outside HTML tags)
 * into clickable jump-to-page buttons.
 */
function decorateClickableCitations(
  html: string,
  documents: DocumentItem[],
  folderId?: string,
): string {
  if (!html || documents.length === 0) return html
  // Split by HTML tags so we only replace text nodes
  const parts = html.split(/(<[^>]+>)/g)
  let inCode = false
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i]
    if (seg.startsWith('<')) {
      if (/^<(?:code|pre)\b/i.test(seg)) inCode = true
      else if (/^<\/(?:code|pre)>/i.test(seg)) inCode = false
      continue
    }
    if (inCode || !seg.includes('[')) continue
    parts[i] = seg.replace(/\[([^\[\]]{2,80}\s*[·•,]\s*[Pp]\.?\d+)\]/g, (full, inner: string) => {
      const target = resolveCitationToDocPage(inner, documents, folderId)
      if (!target) return full
      return `<button type="button" data-cite-doc="${escapeAttr(target.docId)}" data-cite-page="${target.pageNumber}" class="inline-flex items-center rounded border border-blue-500/30 bg-blue-500/10 px-1.5 py-0 text-[11px] font-medium text-blue-300 hover:bg-blue-500/20 hover:text-blue-200 transition-colors align-baseline mx-0.5 cursor-pointer" title="跳转到 ${escapeAttr(target.docTitle)} 第 ${target.pageNumber} 页">${inner}</button>`
    })
  }
  return parts.join('')
}

function CompactCheckpointCard({
  msg,
  documents,
  folderId,
  onJumpToPage,
}: {
  msg: AgentMessage
  documents: DocumentItem[]
  folderId?: string
  onJumpToPage?: (docId: string, pageNumber: number) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const meta = msg.compactMeta
  const savedPct =
    meta && meta.beforeTokens > 0
      ? Math.max(0, Math.round(((meta.beforeTokens - meta.afterTokens) / meta.beforeTokens) * 100))
      : null

  return (
    <div className="py-1">
      <div className="flex items-center gap-2">
        <div className="h-px flex-1 bg-zinc-800/90" />
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900/70 px-2.5 py-0.5 text-[10.5px] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200 transition-colors"
        >
          <span>
            上下文已压缩
            {meta
              ? `（${meta.compactedCount} 条 → 摘要${savedPct !== null && savedPct > 0 ? `，约省 ${savedPct}%` : ''}）`
              : ''}
          </span>
          {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </button>
        <div className="h-px flex-1 bg-zinc-800/90" />
      </div>

      {expanded && (
        <div className="mt-2 rounded-xl border border-zinc-800/80 bg-zinc-900/40 px-3 py-2.5 text-[12px] leading-relaxed text-zinc-300">
          <div
            className="qs-markdown-preview space-y-1.5 break-words"
            onClick={(e) => {
              const btn = (e.target as HTMLElement | null)?.closest(
                '[data-cite-doc]',
              ) as HTMLElement | null
              if (!btn || !onJumpToPage) return
              const docId = btn.getAttribute('data-cite-doc')
              const page = Number(btn.getAttribute('data-cite-page') || '1')
              if (docId) onJumpToPage(docId, page)
            }}
            dangerouslySetInnerHTML={{
              __html: decorateClickableCitations(
                renderMarkdownWithMath(msg.content),
                documents,
                folderId,
              ),
            }}
          />
        </div>
      )}
    </div>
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

  // Only surface real retrieval / tool / reasoning steps — hide noisy routing metadata
  const resultIds = new Set(trace.filter((t) => t.kind === 'tool_result').map((t) => t.id))
  const visible = trace.filter(
    (t) =>
      t.kind !== 'route' &&
      !(t.kind === 'tool_call' && resultIds.has(t.id)),
  )
  if (!visible.length) return null

  const toolResults = visible.filter((t) => t.kind === 'tool_result')
  const running = visible.find((t) => t.status === 'running')

  const label =
    streaming && running
      ? running.title
      : toolResults.length === 1
        ? toolResults[0].title
        : toolResults.length > 1
          ? `已检索 ${toolResults.length} 项资料`
          : '过程'

  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors"
      >
        {streaming && running && <Loader2 className="h-3 w-3 animate-spin text-zinc-400" />}
        <span className="truncate max-w-[290px]">{label}</span>
        {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
      </button>

      {expanded && (
        <div className="mt-1.5 rounded-lg border border-zinc-800/80 bg-zinc-900/40 px-2.5 py-2 space-y-1.5 text-[11px] text-zinc-400">
          {visible.map((item, idx) => (
            <div key={`${item.id}-${idx}`} className="flex items-start gap-1.5">
              <span className="mt-0.5 shrink-0">
                {item.kind === 'tool_call' || item.kind === 'tool_result' ? (
                  <Wrench className="h-3 w-3 text-zinc-500" />
                ) : item.status === 'error' ? (
                  <AlertCircle className="h-3 w-3 text-rose-400" />
                ) : (
                  <Check className="h-3 w-3 text-zinc-500" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-zinc-300">{item.title}</div>
                {item.detail && (
                  <div className="mt-0.5 text-[10.5px] text-zinc-500 whitespace-pre-wrap break-words max-h-24 overflow-y-auto">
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
