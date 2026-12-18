import type { CourseFolder, CourseNote, DocumentAnnotation, DocumentItem } from '../types'

const TELEMETRY_KEY = 'qs_learner_telemetry_v1'
const COURSE_MAP_KEY = 'qs_course_maps_v1'

export interface PageTelemetry {
  activeSeconds: number
  revisits: number
  lookups: number
  lastVisitedAt: string
}

export interface LookupRecord {
  term: string
  docId: string
  docTitle: string
  pageNumber: number
  kind: 'translate' | 'speech'
  count: number
  lastAt: string
}

export interface DocumentTelemetry {
  docId: string
  folderId: string
  docTitle: string
  totalActiveSeconds: number
  lastPage: number
  pages: Record<number, PageTelemetry>
  updatedAt: string
}

export interface ReviewTopicRecord {
  id: string
  folderId: string
  topic: string
  contextHint?: string
  createdAt: string
  lastReviewedAt: string
  intervalDays: number
  reviewCount: number
}

export interface DailyStudyBucket {
  activeSeconds: number
  lookups: number
  annotations: number
  notes: number
  chats: number
}

export interface LearnerTelemetryStore {
  docs: Record<string, DocumentTelemetry>
  lookupsByCourse: Record<string, LookupRecord[]>
  reviewTopicsByCourse?: Record<string, ReviewTopicRecord[]>
  dailyActivity?: Record<string, DailyStudyBucket>
  dismissedTips: string[]
  updatedAt: string
}

export function toLocalDateKey(input: Date | string | number = new Date()): string {
  const d = input instanceof Date ? input : new Date(input)
  if (!Number.isFinite(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function bumpDailyBucket(
  store: LearnerTelemetryStore,
  patch: Partial<DailyStudyBucket>,
  dateKey = toLocalDateKey(),
): void {
  if (!dateKey) return
  if (!store.dailyActivity) store.dailyActivity = {}
  const curr = store.dailyActivity[dateKey] ?? {
    activeSeconds: 0,
    lookups: 0,
    annotations: 0,
    notes: 0,
    chats: 0,
  }
  curr.activeSeconds += patch.activeSeconds ?? 0
  curr.lookups += patch.lookups ?? 0
  curr.annotations += patch.annotations ?? 0
  curr.notes += patch.notes ?? 0
  curr.chats += patch.chats ?? 0
  store.dailyActivity[dateKey] = curr
}

export function recordDailyActivityEvent(
  kind: 'annotations' | 'notes' | 'chats' | 'lookups',
  delta = 1,
): void {
  if (delta <= 0) return
  const store = loadTelemetryStore()
  bumpDailyBucket(store, { [kind]: delta })
  saveTelemetryStore(store)
}

export interface StoredCourseMap {
  folderId: string
  summaryMarkdown: string
  generatedBy: 'local-rules' | 'ai'
  updatedAt: string
}

export interface HotspotPage {
  docId: string
  docTitle: string
  pageNumber: number
  activeSeconds: number
  revisits: number
  lookups: number
  questionAnnotations: number
  score: number
}

export interface DotSuggestion {
  id: string
  tag: string
  title: string
  detail: string
  prompt: string
  reviewTopicId?: string
}

export interface CourseLearnerProfile {
  folderId: string
  courseName: string
  totalActiveSeconds: number
  docsTouched: number
  totalDocs: number
  totalAnnotations: number
  questionAnnotations: Array<{
    docId: string
    docTitle: string
    pageNumber: number
    quote: string
    comment: string
    updatedAt: string
  }>
  hotspotPages: HotspotPage[]
  topLookups: LookupRecord[]
  localCourseDigest: string
  aiCourseMap: StoredCourseMap | null
  suggestions: DotSuggestion[]
}

const QUESTION_SIGNAL_RE = /[?？]|不懂|为什么|怎么|疑惑|疑问|容易错|易错|没懂|卡住|待查|再看|TODO|why|how/i

function emptyStore(): LearnerTelemetryStore {
  return {
    docs: {},
    lookupsByCourse: {},
    reviewTopicsByCourse: {},
    dailyActivity: {},
    dismissedTips: [],
    updatedAt: new Date().toISOString(),
  }
}

export function loadTelemetryStore(): LearnerTelemetryStore {
  try {
    const raw = localStorage.getItem(TELEMETRY_KEY)
    if (!raw) return emptyStore()
    const parsed = JSON.parse(raw) as Partial<LearnerTelemetryStore>
    return {
      docs: parsed.docs && typeof parsed.docs === 'object' ? parsed.docs : {},
      lookupsByCourse:
        parsed.lookupsByCourse && typeof parsed.lookupsByCourse === 'object'
          ? parsed.lookupsByCourse
          : {},
      reviewTopicsByCourse:
        parsed.reviewTopicsByCourse && typeof parsed.reviewTopicsByCourse === 'object'
          ? parsed.reviewTopicsByCourse
          : {},
      dailyActivity:
        parsed.dailyActivity && typeof parsed.dailyActivity === 'object'
          ? parsed.dailyActivity
          : {},
      dismissedTips: Array.isArray(parsed.dismissedTips) ? parsed.dismissedTips : [],
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    }
  } catch {
    return emptyStore()
  }
}

function saveTelemetryStore(store: LearnerTelemetryStore): void {
  try {
    store.updatedAt = new Date().toISOString()
    localStorage.setItem(TELEMETRY_KEY, JSON.stringify(store))
    window.dispatchEvent(new CustomEvent('qs-telemetry-updated'))
  } catch {
    // Ignore storage quota errors
  }
}

export function clearCourseTelemetry(folderId: string): void {
  const store = loadTelemetryStore()
  for (const [docId, rec] of Object.entries(store.docs)) {
    if (rec.folderId === folderId) delete store.docs[docId]
  }
  delete store.lookupsByCourse[folderId]
  if (store.reviewTopicsByCourse) delete store.reviewTopicsByCourse[folderId]
  saveTelemetryStore(store)
}

/**
 * Silently logs a meaningful question/topic so it can resurface days later
 * as a gentle, non-intrusive spaced-review prompt on the empty chat screen.
 */
export function recordStudyQuestionTopic(
  folderId: string,
  questionText: string,
  contextHint?: string,
): void {
  const clean = questionText
    .replace(/【[^】]+】/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (clean.length < 4) return

  const topic = clean.slice(0, 34)
  const store = loadTelemetryStore()
  if (!store.reviewTopicsByCourse) store.reviewTopicsByCourse = {}
  const list = store.reviewTopicsByCourse[folderId] ?? []
  const norm = topic.toLowerCase()
  const now = new Date().toISOString()

  const existing = list.find(
    (item) =>
      item.topic.toLowerCase() === norm ||
      item.topic.toLowerCase().includes(norm.slice(0, 12)),
  )
  if (existing) {
    existing.lastReviewedAt = now
    existing.contextHint = contextHint || existing.contextHint
  } else {
    list.unshift({
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      folderId,
      topic,
      contextHint,
      createdAt: now,
      lastReviewedAt: now,
      intervalDays: 1,
      reviewCount: 0,
    })
  }
  store.reviewTopicsByCourse[folderId] = list.slice(0, 24)
  bumpDailyBucket(store, { chats: 1 })
  saveTelemetryStore(store)
}

const SPACED_INTERVALS_DAYS = [1, 3, 7, 14, 30]

export function advanceReviewTopic(folderId: string, topicId: string): void {
  const store = loadTelemetryStore()
  const list = store.reviewTopicsByCourse?.[folderId]
  if (!list) return
  const target = list.find((t) => t.id === topicId)
  if (!target) return
  target.reviewCount += 1
  target.lastReviewedAt = new Date().toISOString()
  target.intervalDays =
    SPACED_INTERVALS_DAYS[Math.min(target.reviewCount, SPACED_INTERVALS_DAYS.length - 1)]
  saveTelemetryStore(store)
}

export function dismissSuggestionTip(tipId: string): void {
  const store = loadTelemetryStore()
  if (!store.dismissedTips.includes(tipId)) {
    store.dismissedTips = [...store.dismissedTips.slice(-40), tipId]
    saveTelemetryStore(store)
  }
}

/** Record verified active study seconds on a specific document page (AFK-filtered by caller) */
export function recordActiveDwell(
  folderId: string,
  docId: string,
  docTitle: string,
  pageNumber: number,
  deltaSeconds: number,
): void {
  if (!docId || !folderId || deltaSeconds <= 0) return
  const store = loadTelemetryStore()
  const now = new Date().toISOString()
  const existing = store.docs[docId] ?? {
    docId,
    folderId,
    docTitle,
    totalActiveSeconds: 0,
    lastPage: pageNumber,
    pages: {},
    updatedAt: now,
  }
  existing.folderId = folderId
  existing.docTitle = docTitle
  existing.lastPage = pageNumber
  existing.totalActiveSeconds += deltaSeconds
  existing.updatedAt = now

  const p = existing.pages[pageNumber] ?? {
    activeSeconds: 0,
    revisits: 0,
    lookups: 0,
    lastVisitedAt: now,
  }
  p.activeSeconds += deltaSeconds
  p.lastVisitedAt = now
  existing.pages[pageNumber] = p

  store.docs[docId] = existing
  bumpDailyBucket(store, { activeSeconds: deltaSeconds })
  saveTelemetryStore(store)
}

/** Record returning to a previously visited page within a document */
export function recordPageRevisit(
  folderId: string,
  docId: string,
  docTitle: string,
  pageNumber: number,
): void {
  if (!docId || !folderId) return
  const store = loadTelemetryStore()
  const now = new Date().toISOString()
  const existing = store.docs[docId] ?? {
    docId,
    folderId,
    docTitle,
    totalActiveSeconds: 0,
    lastPage: pageNumber,
    pages: {},
    updatedAt: now,
  }
  existing.folderId = folderId
  existing.docTitle = docTitle
  existing.lastPage = pageNumber
  existing.updatedAt = now

  const p = existing.pages[pageNumber] ?? {
    activeSeconds: 0,
    revisits: 0,
    lookups: 0,
    lastVisitedAt: now,
  }
  p.revisits += 1
  p.lastVisitedAt = now
  existing.pages[pageNumber] = p

  store.docs[docId] = existing
  saveTelemetryStore(store)
}

/** Record a cursor translation or pronunciation lookup */
export function recordStudyLookup(
  folderId: string,
  docId: string,
  docTitle: string,
  pageNumber: number,
  rawText: string,
  kind: 'translate' | 'speech',
): void {
  const clean = rawText.replace(/\s+/g, ' ').trim()
  if (!clean || !folderId || !docId) return
  const term = clean.length > 48 ? `${clean.slice(0, 48)}…` : clean
  const normKey = term.toLowerCase()
  const now = new Date().toISOString()

  const store = loadTelemetryStore()

  // Increment per-page lookup count
  const docRec = store.docs[docId] ?? {
    docId,
    folderId,
    docTitle,
    totalActiveSeconds: 0,
    lastPage: pageNumber,
    pages: {},
    updatedAt: now,
  }
  const p = docRec.pages[pageNumber] ?? {
    activeSeconds: 0,
    revisits: 0,
    lookups: 0,
    lastVisitedAt: now,
  }
  p.lookups += 1
  p.lastVisitedAt = now
  docRec.pages[pageNumber] = p
  docRec.updatedAt = now
  store.docs[docId] = docRec
  bumpDailyBucket(store, { lookups: 1 })

  // Upsert course lookup hotspot list
  const list = store.lookupsByCourse[folderId] ?? []
  const hit = list.find((item) => item.term.toLowerCase() === normKey)
  if (hit) {
    hit.count += 1
    hit.lastAt = now
    hit.pageNumber = pageNumber
    hit.docId = docId
    hit.docTitle = docTitle
  } else {
    list.unshift({
      term,
      docId,
      docTitle,
      pageNumber,
      kind,
      count: 1,
      lastAt: now,
    })
  }
  store.lookupsByCourse[folderId] = list
    .sort((a, b) => b.count - a.count || b.lastAt.localeCompare(a.lastAt))
    .slice(0, 40)

  saveTelemetryStore(store)
}

export function loadCourseMaps(): Record<string, StoredCourseMap> {
  try {
    const raw = localStorage.getItem(COURSE_MAP_KEY)
    return raw ? (JSON.parse(raw) as Record<string, StoredCourseMap>) : {}
  } catch {
    return {}
  }
}

export function saveCourseMap(map: StoredCourseMap): void {
  try {
    const all = loadCourseMaps()
    all[map.folderId] = map
    localStorage.setItem(COURSE_MAP_KEY, JSON.stringify(all))
    window.dispatchEvent(new CustomEvent('qs-telemetry-updated'))
  } catch {
    // Ignore quota errors
  }
}

export function formatStudyDuration(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} 秒`
  const mins = Math.round(seconds / 60)
  if (mins < 60) return `${mins} 分钟`
  const hrs = (seconds / 3600).toFixed(1)
  return `${hrs} 小时`
}

/**
 * Compiles a user's own local documents, annotations, notes, glossary, and reading telemetry
 * into a transparent, personalized Learner Profile + Dot-style study suggestions.
 */
export function buildCourseLearnerProfile(params: {
  folder: CourseFolder | null
  documents: DocumentItem[]
  notes: CourseNote[]
  annotationsMap: Record<string, DocumentAnnotation[]>
  telemetry?: LearnerTelemetryStore
}): CourseLearnerProfile {
  const { folder, documents, notes, annotationsMap } = params
  const telemetry = params.telemetry ?? loadTelemetryStore()
  const folderId = folder?.id ?? 'default'
  const courseName = folder?.name ?? '综合学习'

  const courseDocs = folder ? documents.filter((d) => d.folderId === folder.id) : documents
  const courseDocIds = new Set(courseDocs.map((d) => d.id))
  const docTitleById = new Map(courseDocs.map((d) => [d.id, d.title]))
  const courseNotes = folder ? notes.filter((n) => n.folderId === folder.id) : notes

  // 1. Gather annotations & question signals
  let totalAnnotations = 0
  const questionAnnotations: CourseLearnerProfile['questionAnnotations'] = []
  const questionCountByDocPage = new Map<string, number>()

  for (const docId of courseDocIds) {
    const anns = annotationsMap[docId] ?? []
    totalAnnotations += anns.length
    for (const ann of anns) {
      const combined = `${ann.comment || ''} ${ann.quote || ''}`
      if (ann.comment?.trim() && (QUESTION_SIGNAL_RE.test(combined) || ann.color === 'pink' || ann.color === 'purple')) {
        questionAnnotations.push({
          docId,
          docTitle: docTitleById.get(docId) ?? docId,
          pageNumber: ann.pageNumber,
          quote: ann.quote.slice(0, 80),
          comment: ann.comment.slice(0, 120),
          updatedAt: ann.updatedAt,
        })
        const key = `${docId}:${ann.pageNumber}`
        questionCountByDocPage.set(key, (questionCountByDocPage.get(key) ?? 0) + 1)
      }
    }
  }
  questionAnnotations.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

  // 2. Gather dwell time, revisits, and lookup hotspots
  let totalActiveSeconds = 0
  let docsTouched = 0
  const hotspotPages: HotspotPage[] = []

  for (const docRec of Object.values(telemetry.docs)) {
    if (folder && docRec.folderId !== folder.id) continue
    if (docRec.totalActiveSeconds > 0 || Object.keys(docRec.pages).length > 0) {
      docsTouched += 1
      totalActiveSeconds += docRec.totalActiveSeconds
    }
    for (const [pageStr, pt] of Object.entries(docRec.pages)) {
      const pageNum = Number(pageStr)
      const qCount = questionCountByDocPage.get(`${docRec.docId}:${pageNum}`) ?? 0
      const score = pt.activeSeconds + pt.revisits * 45 + pt.lookups * 30 + qCount * 55
      if (score >= 25) {
        hotspotPages.push({
          docId: docRec.docId,
          docTitle: docTitleById.get(docRec.docId) ?? docRec.docTitle,
          pageNumber: pageNum,
          activeSeconds: pt.activeSeconds,
          revisits: pt.revisits,
          lookups: pt.lookups,
          questionAnnotations: qCount,
          score,
        })
      }
    }
  }
  hotspotPages.sort((a, b) => b.score - a.score)

  const topLookups = (telemetry.lookupsByCourse[folderId] ?? []).slice(0, 8)

  // 3. Build compact local rule-based Course Digest (zero API cost, always fresh)
  const digestParts: string[] = [`# ${courseName} 本地课程浓缩概览`]
  if (courseDocs.length > 0) {
    digestParts.push(
      `## 资料目录 (${courseDocs.length} 份)\n` +
        courseDocs
          .slice(0, 18)
          .map((d) => `- ${d.title}`)
          .join('\n'),
    )
  }
  if (folder?.glossary && folder.glossary.length > 0) {
    digestParts.push(
      `## 课程术语表\n` +
        folder.glossary
          .slice(0, 15)
          .map((g) => `- ${g.term} → ${g.translation}`)
          .join('\n'),
    )
  }
  if (courseNotes.length > 0) {
    digestParts.push(
      `## 个人课程笔记摘录\n` +
        courseNotes
          .slice(0, 4)
          .map((n) => `- **${n.title}**：${n.content.replace(/\s+/g, ' ').slice(0, 180)}`)
          .join('\n'),
    )
  }
  if (questionAnnotations.length > 0) {
    digestParts.push(
      `## 重点与疑问批注\n` +
        questionAnnotations
          .slice(0, 6)
          .map((q) => `- [${q.docTitle} P${q.pageNumber}] 「${q.quote}」→ ${q.comment}`)
          .join('\n'),
    )
  }
  const localCourseDigest = digestParts.join('\n\n')

  const allMaps = loadCourseMaps()
  const aiCourseMap = allMaps[folderId] ?? null

  // 4. Generate Dot-style proactive, actionable next-step suggestions
  const dismissed = new Set(telemetry.dismissedTips)
  const suggestions: DotSuggestion[] = []

  if (hotspotPages[0]) {
    const h = hotspotPages[0]
    const id = `hotspot-${h.docId}-p${h.pageNumber}`
    if (!dismissed.has(id)) {
      const reasons: string[] = []
      if (h.activeSeconds >= 30) reasons.push(`有效停留 ${formatStudyDuration(h.activeSeconds)}`)
      if (h.revisits > 0) reasons.push(`回翻 ${h.revisits} 次`)
      if (h.lookups > 0) reasons.push(`查词/朗读 ${h.lookups} 次`)
      suggestions.push({
        id,
        tag: '卡壳页强化',
        title: `${h.docTitle} · 第 ${h.pageNumber} 页`,
        detail: `${reasons.join(' · ')}，适合做 2 分钟直觉梳理与变式自测`,
        prompt: `我在《${courseName}》的「${h.docTitle}」第 ${h.pageNumber} 页停留较久（${reasons.join('，')}）。请先帮我用通俗直觉梳理这一页的核心逻辑，再出一道针对性小测题帮我确认是否真的懂了。`,
      })
    }
  }

  if (questionAnnotations.length > 0) {
    const topQ = questionAnnotations[0]
    const id = `qann-${topQ.docId}-p${topQ.pageNumber}`
    if (!dismissed.has(id)) {
      suggestions.push({
        id,
        tag: '疑问批注复盘',
        title: `攻克 ${questionAnnotations.length} 处疑问批注`,
        detail: `最近标注：「${topQ.comment || topQ.quote}」`,
        prompt: `请帮我逐一解答我在《${courseName}》中标出的疑问批注：\n${questionAnnotations
          .slice(0, 3)
          .map((q, i) => `${i + 1}. [${q.docTitle} P${q.pageNumber}] 原文「${q.quote}」，我的疑问：${q.comment}`)
          .join('\n')}`,
      })
    }
  }

  if (topLookups.length > 0) {
    const terms = topLookups.slice(0, 4).map((l) => l.term)
    const id = `lookups-${folderId}-${terms[0]}`
    if (!dismissed.has(id)) {
      suggestions.push({
        id,
        tag: '高频查词串联',
        title: `串联 ${terms.length} 个高频查词概念`,
        detail: terms.join(' · '),
        prompt: `我在读《${courseName}》时反复查了这几个词/概念：${terms.join('、')}。请用一条清晰的知识主线把它们串联起来，解释它们之间的联系和常见考法。`,
      })
    }
  }

  // Gentle spaced-review prompt: mix at most 1 due past topic into the empty-chat prompt list
  const reviewTopics = telemetry.reviewTopicsByCourse?.[folderId] ?? []
  const nowMs = Date.now()
  const dueTopic = reviewTopics.find((t) => {
    const elapsedMs = nowMs - new Date(t.lastReviewedAt).getTime()
    const dueMs = Math.max(12, t.intervalDays * 24) * 3600 * 1000
    return Number.isFinite(elapsedMs) && elapsedMs >= dueMs && !dismissed.has(`review-${t.id}`)
  })
  if (dueTopic && suggestions.length < 3) {
    const daysAgo = Math.max(
      1,
      Math.round((nowMs - new Date(dueTopic.lastReviewedAt).getTime()) / (24 * 3600 * 1000)),
    )
    suggestions.push({
      id: `review-${dueTopic.id}`,
      tag: '顺手复测',
      title: dueTopic.topic,
      detail: `${daysAgo} 天前学过${dueTopic.contextHint ? ` · ${dueTopic.contextHint}` : ''}，做 1 道小变式巩固记忆`,
      prompt: `我之前在《${courseName}》问过「${dueTopic.topic}」${dueTopic.contextHint ? `（相关资料：${dueTopic.contextHint}）` : ''}。请给我出 1 道简短的概念辨析或变式小题（先别给答案），帮我自测是否已经真正掌握。`,
      reviewTopicId: dueTopic.id,
    })
  }

  return {
    folderId,
    courseName,
    totalActiveSeconds,
    docsTouched,
    totalDocs: courseDocs.length,
    totalAnnotations,
    questionAnnotations: questionAnnotations.slice(0, 12),
    hotspotPages: hotspotPages.slice(0, 5),
    topLookups,
    localCourseDigest,
    aiCourseMap,
    suggestions: suggestions.slice(0, 3),
  }
}

/**
 * Builds a concise (<1200 chars) hidden adaptive context block injected into every AI Tutor turn
 * so the model automatically knows the student's current course, weak spots, and study history.
 */
export function buildAdaptivePromptContext(
  profile: CourseLearnerProfile,
  activeDoc?: DocumentItem | null,
  currentPage?: number,
): string {
  const lines: string[] = [`当前学习课程：${profile.courseName}`]

  if (activeDoc) {
    lines.push(
      `当前打开文档：《${activeDoc.title}》${currentPage ? `（第 ${currentPage} 页）` : ''}`,
    )
  }

  if (profile.hotspotPages.length > 0) {
    const h = profile.hotspotPages
      .slice(0, 3)
      .map(
        (p) =>
          `${p.docTitle} P${p.pageNumber}(停留${formatStudyDuration(p.activeSeconds)}, 查词${p.lookups}次)`,
      )
      .join('；')
    lines.push(`学生近期卡壳/高频停留页：${h}`)
  }

  if (profile.topLookups.length > 0) {
    lines.push(`近期反复查阅概念：${profile.topLookups.slice(0, 5).map((l) => l.term).join('、')}`)
  }

  if (profile.questionAnnotations.length > 0) {
    const qs = profile.questionAnnotations
      .slice(0, 3)
      .map((q) => `「${q.quote.slice(0, 30)}」(${q.comment.slice(0, 40)})`)
      .join('；')
    lines.push(`学生历史疑问批注：${qs}`)
  }

  if (profile.aiCourseMap?.summaryMarkdown) {
    lines.push(`本课浓缩知识地图：\n${profile.aiCourseMap.summaryMarkdown.slice(0, 520)}`)
  }

  return lines.join('\n').slice(0, 1300)
}
