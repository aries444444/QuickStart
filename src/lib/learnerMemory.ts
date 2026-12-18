import { expandBilingualQuery, tokenizeForRag } from './courseRag'
import { getDesktopBridge } from './export'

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
  hits?: number
  lastUsedAt?: string
  archived?: boolean
}

const MEMORY_STORAGE_KEY = 'qs_learner_memory_v1'
const MAX_MEMORIES = 240
const MAX_ACTIVE_PER_SCOPE = 45
const MAX_PINNED = 5
const DAY_MS = 86_400_000

export function loadLearnerMemories(): LearnerMemoryItem[] {
  try {
    const raw = localStorage.getItem(MEMORY_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (m): m is LearnerMemoryItem =>
          typeof m?.id === 'string' && typeof m.fact === 'string' &&
          ['preference', 'weakness', 'mastered'].includes(m.category),
      )
      .map((m) => ({
        ...m,
        hits: Number.isSafeInteger(m.hits) && (m.hits ?? 0) > 0 ? m.hits : 0,
        lastUsedAt: m.lastUsedAt || m.updatedAt,
        archived: m.archived === true,
      }))
  } catch {
    return []
  }
}

function lastUse(m: LearnerMemoryItem): number {
  return Date.parse(m.lastUsedAt || m.updatedAt) || 0
}

function mostRecent(a: LearnerMemoryItem, b: LearnerMemoryItem): number {
  return lastUse(b) - lastUse(a) || (b.hits ?? 0) - (a.hits ?? 0)
}

function saveLearnerMemories(items: LearnerMemoryItem[], quiet = false): void {
  try {
    if (items.length > MAX_MEMORIES) {
      // Evict archived history first, then stale course items, protecting preferences.
      const tier = (m: LearnerMemoryItem) => m.archived ? 2 : m.category === 'preference' ? 0 : 1
      items.sort((a, b) => tier(a) - tier(b) || mostRecent(a, b))
      items.length = MAX_MEMORIES
      items.sort(mostRecent)
    }
    localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(items))
    if (!quiet) window.dispatchEvent(new CustomEvent('qs-memory-updated'))
  } catch {
    // Storage can be unavailable or full.
  }
}

export function getMemoriesForCourse(
  folderId: string,
  opts: { includeArchived?: boolean } = {},
): LearnerMemoryItem[] {
  return loadLearnerMemories().filter(
    (m) => (m.scope === folderId || m.scope === 'global') && (opts.includeArchived || !m.archived),
  )
}

function pinnedPreferences(items: LearnerMemoryItem[]) {
  return items
    .filter((m) => m.category === 'preference' && !m.archived)
    .sort(mostRecent)
    .slice(0, MAX_PINNED)
}

export function getMemoryStatsForCourse(folderId: string) {
  const items = getMemoriesForCourse(folderId, { includeArchived: true })
  const archived = items.filter((m) => m.archived).length
  return { active: items.length - archived, archived, pinnedPreferences: pinnedPreferences(items).length }
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let shared = 0
  for (const token of a) if (b.has(token)) shared++
  return shared / Math.max(1, a.size + b.size - shared)
}

// Remove common descriptions of learning state before comparing concepts.
// A four-character Chinese term spans three overlapping tokenizer bigrams.
const STATE_WORDS = /\b(?:student|learner|struggles?|struggling|mastered|understands?|understanding|needs?|practice|review|still|often|confused|about|with|using|weakness|concept|problem|solve|solving)\b|(?:学生|经常|容易|已经|仍然|还没|掌握了?|理解了?|不熟悉|不熟练|需要|复习|练习|混淆|薄弱点|的问题|的概念|的计算|的应用)/gi

function features(fact: string) {
  const text = fact.toLowerCase().normalize('NFKC')
  const tokens = new Set(tokenizeForRag(text))
  const subject = text.replace(STATE_WORDS, ' ').replace(/\s+/g, ' ').trim()
  const concepts = new Set(tokenizeForRag(subject))
  const keys = new Set([...concepts].filter((t) => /^[a-z][\w^-]{3,}$/.test(t)))
  // Keep meaningful terms that the general tokenizer stems too aggressively
  // (e.g. Bayes, eigenvalues).
  for (const term of subject.match(/\b[a-z]{4,}\b/g) ?? []) {
    if (!tokenizeForRag(term).length) continue
    keys.add(term)
    if (term.length > 4 && term.endsWith('s')) keys.add(term.slice(0, -1))
  }
  for (const span of subject.match(/[\u4e00-\u9fff]{4,}/g) ?? []) {
    for (let i = 0; i <= span.length - 4; i++) keys.add(span.slice(i, i + 4))
  }
  return { text, tokens, subject, concepts, keys }
}

type Features = ReturnType<typeof features>

function sameConcept(a: Features, b: Features) {
  if (a.text === b.text || jaccard(a.tokens, b.tokens) >= 0.45) return true
  if (jaccard(a.concepts, b.concepts) >= 0.45) return true
  for (const key of a.keys) if (b.keys.has(key)) return true
  return false
}

function similarity(a: Features, b: Features) {
  if (a.text === b.text) return 1
  const [short, long] = a.text.length <= b.text.length ? [a.text, b.text] : [b.text, a.text]
  // Avoid treating numbered topics such as "Chapter 1" and "Chapter 10" as identical.
  const index = long.indexOf(short)
  const partialNumber = /\d$/.test(short) && /\d/.test(long.charAt(index + short.length))
  if (short.length >= 8 && index >= 0 && !partialNumber) return 0.99
  // Both descriptions may add context around the same phrase. Ignore boilerplate,
  // partial words and numbered labels when comparing these internal spans.
  for (const phrase of a.subject.match(/[\u4e00-\u9fff]{8,}/g) ?? []) {
    for (let i = 0; i <= phrase.length - 8; i++) {
      if (b.subject.includes(phrase.slice(i, i + 8))) return 0.95
    }
  }
  if (!/\d/.test(a.subject + b.subject)) {
    const pairs = a.subject.matchAll(/(?=\b([a-z]{2,} [a-z]{2,})\b)/g)
    for (const [, pair] of pairs) {
      if (pair.length >= 8 && new RegExp('\\b' + pair + '\\b').test(b.subject)) return 0.95
    }
  }
  return jaccard(a.tokens, b.tokens)
}

export function upsertLearnerMemory(params: {
  folderId: string
  category: MemoryCategory
  fact: string
  source?: 'agent' | 'user'
}): LearnerMemoryItem {
  const fact = params.fact.replace(/\s+/g, ' ').trim().slice(0, 180)
  const { category } = params
  const scope = category === 'preference' ? 'global' : params.folderId || 'global'
  const now = new Date().toISOString()
  const all = loadLearnerMemories()
  const incoming = features(fact)
  let existing: LearnerMemoryItem | undefined
  let best = 0
  for (const m of all) {
    if (m.scope !== scope) continue
    if (m.category === category) {
      const score = similarity(incoming, features(m.fact))
      if (score < 0.62) continue
      // Prefer a live match, otherwise revive the closest historical record.
      const priority = score + (m.archived ? 0 : 1)
      if (priority > best) {
        existing = m
        best = priority
      }
    } else if (
      !m.archived &&
      category !== 'preference' &&
      m.category !== 'preference' &&
      sameConcept(incoming, features(m.fact))
    ) {
      m.archived = true
    }
  }

  const item: LearnerMemoryItem = {
    id: existing?.id ?? `mem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    scope,
    category,
    fact,
    source: params.source ?? existing?.source ?? 'agent',
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    lastUsedAt: now,
    hits: existing?.hits ?? 0,
    archived: false,
  }
  const next = [item, ...all.filter((m) => m !== existing)]
  // Reserve a slot for a new course item even if several writes share a timestamp.
  const remaining = category === 'preference' ? MAX_ACTIVE_PER_SCOPE : MAX_ACTIVE_PER_SCOPE - 1
  const others = next.filter(
    (m) => m !== item && m.scope === scope && !m.archived && m.category !== 'preference',
  )
  if (others.length > remaining) {
    for (const stale of others.sort(mostRecent).slice(remaining)) stale.archived = true
  }
  saveLearnerMemories(next)
  return item
}

export function deleteLearnerMemory(id: string): LearnerMemoryItem[] {
  const next = loadLearnerMemories().filter((m) => m.id !== id)
  saveLearnerMemories(next)
  return next
}

function formatMemory(items: LearnerMemoryItem[], concise = false): string {
  if (!items.length) return ''
  const groups: Record<MemoryCategory, string[]> = { preference: [], weakness: [], mastered: [] }
  // Allocate equal space to each point, budgeting more for Latin text than CJK.
  const budget = Math.floor(480 / items.length)
  for (const m of items) {
    let fact = m.fact
    if (concise) {
      let used = 0
      fact = ''
      for (const ch of m.fact) {
        used += ch.charCodeAt(0) < 128 ? 1 : 3
        if (used > budget) {
          fact += '…'
          break
        }
        fact += ch
      }
    }
    groups[m.category].push(fact)
  }
  const lines = ['【长期学习记忆】']
  if (groups.preference.length) lines.push('- 偏好：' + groups.preference.join('；'))
  if (groups.weakness.length) lines.push('- 易错/薄弱点：' + groups.weakness.join('；'))
  if (groups.mastered.length) lines.push('- 已掌握：' + groups.mastered.join('；'))
  return lines.join('\n')
}

export function formatLearnerMemoryForPrompt(folderId: string): string {
  return formatMemory(getMemoriesForCourse(folderId).slice(0, 18))
}

function lifecycleWeight(m: LearnerMemoryItem, now: number): number {
  const ageDays = Math.max(0, now - lastUse(m)) / DAY_MS
  const weakness = m.category === 'weakness'
  const decay = Math.exp(-(weakness ? 0.015 : 0.035) * ageDays)
  return (weakness ? 1.25 : 1) * decay * (1 + 0.2 * Math.log1p(m.hits ?? 0))
}

async function denseScores(query: string, pool: LearnerMemoryItem[]) {
  const scores = new Map<string, number>()
  try {
    const result = await getDesktopBridge()?.ragSearch?.({
      query,
      chunks: pool.map((m) => ({ id: m.id, text: m.fact })),
      topK: Math.min(pool.length, 20),
    })
    if (result?.ok && result.available) {
      // Use the same cosine floor as course retrieval.
      const floor = Math.max(0.28, (result.results[0]?.score ?? 0) * 0.65)
      for (const { id, score } of result.results) {
        if (Number.isFinite(score) && score >= floor) scores.set(id, score)
      }
    }
  } catch {
    // Lexical retrieval remains available if desktop search fails.
  }
  return scores
}

export async function retrieveDynamicMemoriesForQuery(params: {
  folderId: string
  query: string
  topK?: number
}): Promise<{ pinned: LearnerMemoryItem[]; recalled: LearnerMemoryItem[]; promptBlock: string }> {
  const { folderId, topK = 5 } = params
  const query = params.query.trim()
  const limit = Math.max(0, Math.floor(topK))
  const items = getMemoriesForCourse(folderId)
  const pool = items.filter((m) => m.category !== 'preference')
  if (!query || !pool.length || !limit) {
    const pinned = pinnedPreferences(items)
    return { pinned, recalled: [], promptBlock: formatMemory(pinned, true) }
  }

  const dense = await denseScores(query, pool)
  // IPC can overlap another recall, a deletion or a state change. Only update
  // current records, and never reuse a vector score for an edited fact.
  const original = new Map(pool.map((m) => [m.id, m.fact]))
  const all = loadLearnerMemories()
  const active = all.filter((m) => !m.archived && (m.scope === folderId || m.scope === 'global'))
  const pinned = pinnedPreferences(active)
  const now = Date.now()
  const terms = new Set(tokenizeForRag(query))
  const expanded = new Set(tokenizeForRag(expandBilingualQuery(query)))
  const ranked = active.filter((m) => m.category !== 'preference').map((m) => {
    const tokens = new Set(tokenizeForRag(m.fact))
    const lexical = Math.max(jaccard(terms, tokens), 0.8 * jaccard(expanded, tokens))
    const semantic = original.get(m.id) === m.fact ? dense.get(m.id) ?? 0 : 0
    const relevance = lexical + semantic
    const weight = lifecycleWeight(m, now)
    return { m, weight, relevance, score: relevance * weight }
  })
  const direct = ranked.filter((r) => r.relevance >= 0.025).sort((a, b) => b.score - a.score)
  const selected = direct.length
    ? direct.slice(0, limit)
    : ranked.filter((r) => r.m.category === 'weakness')
        .sort((a, b) => b.weight - a.weight || mostRecent(a.m, b.m))
        .slice(0, Math.min(2, limit))
  const recalled = selected.map(({ m }) => {
    m.hits = (m.hits ?? 0) + 1
    m.lastUsedAt = new Date(now).toISOString()
    return m
  })
  if (recalled.length) saveLearnerMemories(all, true)
  const promptBlock = formatMemory([...pinned, ...recalled].slice(0, 12), true)
  return { pinned, recalled, promptBlock }
}

const SUMMARY_SECTIONS = new Map<string, MemoryCategory>([
  ['待继续的问题', 'weakness'],
  ['薄弱点', 'weakness'],
  ['易错点', 'weakness'],
  ['核心结论', 'mastered'],
  ['核心结论与推导', 'mastered'],
  ['已掌握', 'mastered'],
  ['已掌握的知识点', 'mastered'],
])

export function spilloverMemoriesFromCompactSummary(
  folderId: string,
  compactMarkdown: string,
): { added: number; resolved: number } {
  const before = getMemoriesForCourse(folderId)
  const seen = new Set<string>()
  let section: MemoryCategory | undefined
  let fenced = false
  for (const raw of compactMarkdown.split(/\r?\n/)) {
    const line = raw.trim()
    if (/^(?:~~~|```)/.test(line)) {
      fenced = !fenced
      continue
    }
    if (!line || fenced) continue
    const title = line.replace(/^#{1,6}\s*/, '').replace(/[*_]/g, '')
      .replace(/^(?:[一二三四五六\d]+[、.)）])\s*/, '').replace(/[：:]+$/, '').trim()
    if (SUMMARY_SECTIONS.has(title) || /^(?:#|\*\*|__)|[：:]$/.test(line) ||
        /^(?:关键公式与概念|已引用页码)$/.test(title)) {
      section = SUMMARY_SECTIONS.get(title)
      continue
    }
    if (!section) continue
    const bullet = /^(?:[-*+•]|\d+[.)、）])\s+(.+)$/.exec(line)
    if (!bullet) continue
    const fact = bullet[1]
      .replace(/\[[^\]]*?·\s*P\d+[^\]]*]/gi, '')
      .replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim()
    if (fact.length > 100 || !/[\p{L}]/u.test(fact) ||
        /^(?:无|暂无|没有|略|无内容|暂无问题|未提及|待补充|不适用|none|n\/a|todo)[。.!！]?$/i.test(fact) ||
        /https?:\/\/|^[/#>]|^[-=]+$/.test(fact)) continue
    const key = fact.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    upsertLearnerMemory({ folderId, category: section, fact })
    if (seen.size === 3) break
  }

  if (!seen.size) return { added: 0, resolved: 0 }
  const after = getMemoriesForCourse(folderId)
  const previousIds = new Set(before.map((m) => m.id))
  const currentIds = new Set(after.map((m) => m.id))
  const added = after.filter((m) => !previousIds.has(m.id))
  // Count only genuine weakness -> mastery transitions, never quota evictions.
  const mastered = after.filter((m) => m.category === 'mastered' && seen.has(m.fact.toLowerCase()))
  const resolved = before.filter((m) => m.category === 'weakness' && !currentIds.has(m.id) &&
    mastered.some((point) => point.scope === m.scope && sameConcept(features(m.fact), features(point.fact))))
  return { added: added.length, resolved: resolved.length }
}
