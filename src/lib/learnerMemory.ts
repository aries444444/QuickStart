/**
 * Structured Semantic Learner Memory Store (local-first, transparent, user-editable).
 *
 * Complements behavioral telemetry (dwell/revisits/lookups) with semantic conclusions:
 * - mastered: concepts the student has demonstrated solid understanding of
 * - weakness: recurring misconceptions, skipped conditions, or tricky concepts
 * - preference: explanation style & learning preferences (e.g. geometry intuition before formal proof)
 */

export type MemoryCategory = 'mastered' | 'weakness' | 'preference'

export interface LearnerMemoryItem {
  id: string
  /** Course folder ID, or 'global' for cross-course preferences */
  scope: string
  category: MemoryCategory
  fact: string
  source: 'agent' | 'user'
  createdAt: string
  updatedAt: string
}

const MEMORY_STORAGE_KEY = 'qs_learner_memory_v1'
const MAX_MEMORIES = 120

export function loadLearnerMemories(): LearnerMemoryItem[] {
  try {
    const raw = localStorage.getItem(MEMORY_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (x): x is LearnerMemoryItem =>
        Boolean(x) &&
        typeof x.id === 'string' &&
        typeof x.fact === 'string' &&
        typeof x.category === 'string',
    )
  } catch {
    return []
  }
}

function saveLearnerMemories(items: LearnerMemoryItem[]): void {
  try {
    localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(items.slice(0, MAX_MEMORIES)))
    window.dispatchEvent(new CustomEvent('qs-memory-updated'))
  } catch {
    // Ignore storage quota errors
  }
}

export function getMemoriesForCourse(folderId: string): LearnerMemoryItem[] {
  const all = loadLearnerMemories()
  return all.filter((m) => m.scope === folderId || m.scope === 'global')
}

export function upsertLearnerMemory(params: {
  folderId: string
  category: MemoryCategory
  fact: string
  source?: 'agent' | 'user'
}): LearnerMemoryItem {
  const cleanFact = params.fact.replace(/\s+/g, ' ').trim().slice(0, 180)
  const scope = params.category === 'preference' ? 'global' : params.folderId || 'global'
  const now = new Date().toISOString()
  const all = loadLearnerMemories()

  const norm = cleanFact.toLowerCase()
  const existing = all.find(
    (m) =>
      m.scope === scope &&
      m.category === params.category &&
      (m.fact.toLowerCase() === norm ||
        (norm.length >= 8 && m.fact.toLowerCase().includes(norm.slice(0, 14)))),
  )

  if (existing) {
    existing.fact = cleanFact
    existing.updatedAt = now
    saveLearnerMemories(all)
    return existing
  }

  const item: LearnerMemoryItem = {
    id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    scope,
    category: params.category,
    fact: cleanFact,
    source: params.source ?? 'agent',
    createdAt: now,
    updatedAt: now,
  }
  saveLearnerMemories([item, ...all])
  return item
}

export function deleteLearnerMemory(id: string): LearnerMemoryItem[] {
  const next = loadLearnerMemories().filter((m) => m.id !== id)
  saveLearnerMemories(next)
  return next
}

export function formatLearnerMemoryForPrompt(folderId: string): string {
  const items = getMemoriesForCourse(folderId).slice(0, 18)
  if (items.length === 0) return ''

  const byCat: Record<MemoryCategory, string[]> = {
    weakness: [],
    mastered: [],
    preference: [],
  }
  for (const m of items) {
    byCat[m.category]?.push(m.fact)
  }

  const lines: string[] = ['【长期学习记忆】']
  if (byCat.weakness.length) lines.push(`- 易错/薄弱点：${byCat.weakness.join('；')}`)
  if (byCat.mastered.length) lines.push(`- 已掌握：${byCat.mastered.join('；')}`)
  if (byCat.preference.length) lines.push(`- 偏好：${byCat.preference.join('；')}`)
  return lines.join('\n')
}
