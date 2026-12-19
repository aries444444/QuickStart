import { loadChatArchive } from './chatArchive'
import { loadTelemetryStore, toLocalDateKey, type DailyStudyBucket } from './learnerTelemetry'
import type { CourseNote, DocumentAnnotation } from '../types'

export type HeatmapIntensity = 0 | 1 | 2 | 3 | 4
export type HeatmapPalette = 'emerald' | 'cyan' | 'amber'

export interface HeatmapDayCell {
  dateKey: string
  date: Date
  weekday: number // 0 = Sun, 1 = Mon, ... 6 = Sat
  inRange: boolean
  isToday: boolean
  isFuture: boolean
  activeSeconds: number
  lookups: number
  annotations: number
  notes: number
  chats: number
  /** Weighted study workload score used to compute 0-4 intensity */
  score: number
  /** Total discrete study actions + reading minutes */
  eventsCount: number
  level: HeatmapIntensity
}

export interface HeatmapMonthLabel {
  weekIndex: number
  label: string
}

export interface MonthlyContributionSummary {
  monthKey: string
  label: string
  activeDays: number
  totalMinutes: number
  annotations: number
  notes: number
  chats: number
  lookups: number
  totalActions: number
}

export interface StudyHeatmapData {
  weeks: HeatmapDayCell[][]
  monthLabels: HeatmapMonthLabel[]
  monthlyActivity: MonthlyContributionSummary[]
  todayKey: string
  todayActive: boolean
  currentStreak: number
  longestStreak: number
  activeDays: number
  totalEvents: number
  totalMinutes: number
  bestDay: HeatmapDayCell | null
}

function emptyBucket(): DailyStudyBucket {
  return { activeSeconds: 0, lookups: 0, annotations: 0, notes: 0, chats: 0 }
}

function ensure(map: Map<string, DailyStudyBucket>, key: string): DailyStudyBucket {
  let b = map.get(key)
  if (!b) {
    b = emptyBucket()
    map.set(key, b)
  }
  return b
}

function computeScore(b: DailyStudyBucket): number {
  const readingPts = Math.floor(b.activeSeconds / 60) * 1.0 + (b.activeSeconds >= 15 ? 1 : 0)
  return Math.round(
    readingPts + b.annotations * 2.5 + b.notes * 4 + b.chats * 2 + b.lookups * 0.75,
  )
}

function computeEventsCount(b: DailyStudyBucket): number {
  const readUnits = b.activeSeconds >= 30 ? Math.max(1, Math.round(b.activeSeconds / 300)) : 0
  return readUnits + b.annotations + b.notes + b.chats + b.lookups
}

/**
 * Merges live daily telemetry buckets with historical timestamps from annotations,
 * notes, chat archives, and reading telemetry (using Math.max per metric so
 * existing study history shows up immediately without double-counting).
 */
export function buildStudyHeatmap(params: {
  annotationsMap: Record<string, DocumentAnnotation[]>
  notes: CourseNote[]
  weekCount?: number
  now?: Date
}): StudyHeatmapData {
  const weekCount = params.weekCount ?? 26
  const now = params.now ?? new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const todayKey = toLocalDateKey(today)

  const telemetry = loadTelemetryStore()
  const merged = new Map<string, DailyStudyBucket>()

  // 1. Seed from direct daily buckets
  for (const [key, b] of Object.entries(telemetry.dailyActivity ?? {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue
    merged.set(key, {
      activeSeconds: Math.max(0, Number(b.activeSeconds) || 0),
      lookups: Math.max(0, Number(b.lookups) || 0),
      annotations: Math.max(0, Number(b.annotations) || 0),
      notes: Math.max(0, Number(b.notes) || 0),
      chats: Math.max(0, Number(b.chats) || 0),
    })
  }

  // 2. Backfill historical annotations, notes, chats, and page dwell timestamps
  const hist = new Map<string, DailyStudyBucket>()

  for (const list of Object.values(params.annotationsMap)) {
    for (const ann of list) {
      const key = toLocalDateKey(ann.createdAt || ann.updatedAt)
      if (key) ensure(hist, key).annotations += 1
    }
  }

  for (const note of params.notes) {
    const createdKey = toLocalDateKey(note.createdAt)
    const updatedKey = toLocalDateKey(note.updatedAt)
    if (createdKey) ensure(hist, createdKey).notes += 1
    if (updatedKey && updatedKey !== createdKey) ensure(hist, updatedKey).notes += 1
  }

  const archive = loadChatArchive()
  for (const msgs of Object.values(archive.messagesBySession)) {
    for (const msg of msgs) {
      if (msg.role !== 'user' || msg.kind === 'notice') continue
      const key = toLocalDateKey(msg.createdAt)
      if (key) ensure(hist, key).chats += 1
    }
  }

  for (const docRec of Object.values(telemetry.docs)) {
    for (const p of Object.values(docRec.pages)) {
      const key = toLocalDateKey(p.lastVisitedAt)
      if (!key) continue
      const hb = ensure(hist, key)
      hb.activeSeconds += Math.max(0, p.activeSeconds || 0)
      hb.lookups += Math.max(0, p.lookups || 0)
    }
  }

  for (const [key, hb] of hist.entries()) {
    const target = ensure(merged, key)
    target.activeSeconds = Math.max(target.activeSeconds, hb.activeSeconds)
    target.lookups = Math.max(target.lookups, hb.lookups)
    target.annotations = Math.max(target.annotations, hb.annotations)
    target.notes = Math.max(target.notes, hb.notes)
    target.chats = Math.max(target.chats, hb.chats)
  }

  // 3. Build calendar grid ending on the Saturday of today's week (GitHub layout: Sun..Sat rows)
  const endOfWeek = new Date(today)
  endOfWeek.setDate(today.getDate() + (6 - today.getDay()))

  const startOfGrid = new Date(endOfWeek)
  startOfGrid.setDate(endOfWeek.getDate() - (weekCount * 7 - 1))

  const rawCells: HeatmapDayCell[] = []
  const positiveScores: number[] = []

  for (let i = 0; i < weekCount * 7; i++) {
    const d = new Date(startOfGrid)
    d.setDate(startOfGrid.getDate() + i)
    const key = toLocalDateKey(d)
    const isFuture = d.getTime() > today.getTime()
    const b = !isFuture ? merged.get(key) ?? emptyBucket() : emptyBucket()
    const score = computeScore(b)
    const eventsCount = computeEventsCount(b)
    if (score > 0 && !isFuture) positiveScores.push(score)

    rawCells.push({
      dateKey: key,
      date: d,
      weekday: d.getDay(),
      inRange: !isFuture,
      isToday: key === todayKey,
      isFuture,
      ...b,
      score,
      eventsCount,
      level: 0,
    })
  }

  // 4. Adaptive 4-level quantization (works gracefully for both fresh & heavy learners)
  const sortedScores = [...positiveScores].sort((a, b) => a - b)
  const q = (p: number) =>
    sortedScores.length > 0
      ? sortedScores[Math.min(sortedScores.length - 1, Math.floor(sortedScores.length * p))]
      : 0
  const t1 = Math.max(1, q(0.25))
  const t2 = Math.max(t1 + 2, q(0.55))
  const t3 = Math.max(t2 + 3, q(0.82))

  let activeDays = 0
  let totalEvents = 0
  let totalSeconds = 0
  let bestDay: HeatmapDayCell | null = null

  for (const cell of rawCells) {
    if (cell.isFuture || cell.score <= 0) {
      cell.level = 0
      continue
    }
    if (cell.score >= t3) cell.level = 4
    else if (cell.score >= t2) cell.level = 3
    else if (cell.score >= t1) cell.level = 2
    else cell.level = 1

    activeDays += 1
    totalEvents += Math.max(1, cell.eventsCount)
    totalSeconds += cell.activeSeconds
    if (!bestDay || cell.score > bestDay.score) bestDay = cell
  }

  // 5. Group into week columns + compute clean month labels
  const weeks: HeatmapDayCell[][] = []
  const monthLabels: HeatmapMonthLabel[] = []
  let lastMonth = -1

  for (let w = 0; w < weekCount; w++) {
    const col = rawCells.slice(w * 7, w * 7 + 7)
    weeks.push(col)
    // Label the column where a new month starts (prefer the 1st of month or first week)
    const firstOfMonth = col.find((c) => c.date.getDate() === 1 && !c.isFuture)
    const refCell = firstOfMonth ?? (w === 0 ? col[0] : null)
    if (refCell) {
      const m = refCell.date.getMonth()
      if (m !== lastMonth) {
        // Avoid overlapping adjacent month labels at column 0 and 1
        if (monthLabels.length === 0 || w - monthLabels[monthLabels.length - 1].weekIndex >= 2) {
          monthLabels.push({ weekIndex: w, label: `${m + 1}月` })
          lastMonth = m
        }
      }
    }
  }

  // 6. Compute current streak & longest streak across all recorded dates
  const activeKeySet = new Set<string>()
  for (const [key, b] of merged.entries()) {
    if (computeScore(b) > 0 && key <= todayKey) activeKeySet.add(key)
  }

  const todayActive = activeKeySet.has(todayKey)
  let currentStreak = 0
  const cursor = new Date(today)
  if (!todayActive) cursor.setDate(cursor.getDate() - 1)
  while (activeKeySet.has(toLocalDateKey(cursor))) {
    currentStreak += 1
    cursor.setDate(cursor.getDate() - 1)
  }

  let longestStreak = 0
  let run = 0
  for (const cell of rawCells) {
    if (cell.isFuture) continue
    if (cell.score > 0) {
      run += 1
      if (run > longestStreak) longestStreak = run
    } else {
      run = 0
    }
  }
  longestStreak = Math.max(longestStreak, currentStreak)

  // 7. Build concise GitHub-style monthly contribution summaries (newest month first)
  const monthBuckets = new Map<
    string,
    {
      label: string
      activeDays: number
      activeSeconds: number
      annotations: number
      notes: number
      chats: number
      lookups: number
      totalActions: number
    }
  >()
  for (const cell of rawCells) {
    if (cell.isFuture || cell.score <= 0) continue
    const y = cell.date.getFullYear()
    const m = cell.date.getMonth() + 1
    const monthKey = `${y}-${String(m).padStart(2, '0')}`
    let mb = monthBuckets.get(monthKey)
    if (!mb) {
      mb = {
        label: `${y}年${m}月`,
        activeDays: 0,
        activeSeconds: 0,
        annotations: 0,
        notes: 0,
        chats: 0,
        lookups: 0,
        totalActions: 0,
      }
      monthBuckets.set(monthKey, mb)
    }
    mb.activeDays += 1
    mb.activeSeconds += cell.activeSeconds
    mb.annotations += cell.annotations
    mb.notes += cell.notes
    mb.chats += cell.chats
    mb.lookups += cell.lookups
    mb.totalActions += Math.max(1, cell.eventsCount)
  }

  const monthlyActivity: MonthlyContributionSummary[] = Array.from(monthBuckets.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([monthKey, mb]) => ({
      monthKey,
      label: mb.label,
      activeDays: mb.activeDays,
      totalMinutes: Math.round(mb.activeSeconds / 60),
      annotations: mb.annotations,
      notes: mb.notes,
      chats: mb.chats,
      lookups: mb.lookups,
      totalActions: mb.totalActions,
    }))

  return {
    weeks,
    monthLabels,
    monthlyActivity,
    todayKey,
    todayActive,
    currentStreak,
    longestStreak,
    activeDays,
    totalEvents,
    totalMinutes: Math.round(totalSeconds / 60),
    bestDay,
  }
}

const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function formatChineseDay(d: Date): string {
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · ${WEEKDAY_CN[d.getDay()]}`
}
