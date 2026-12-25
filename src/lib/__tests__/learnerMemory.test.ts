import { beforeEach, describe, expect, it } from 'vitest'
import {
  compressMemoryFact,
  computeMemoryRetention,
  consolidateLearnerMemories,
  decodeCompactMemories,
  encodeCompactMemories,
  getMemoryStorageStats,
  loadLearnerMemories,
  replaceAllLearnerMemories,
  spilloverMemoriesFromCompactSummary,
  upsertLearnerMemory,
  type LearnerMemoryItem,
} from '../learnerMemory'

function installMemoryLocalStorage() {
  const store = new Map<string, string>()
  const mockStorage: Storage = {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  })
  return mockStorage
}

describe('learnerMemory space-efficient long-term memory', () => {
  beforeEach(() => {
    installMemoryLocalStorage()
  })

  it('encodes and decodes v2 compact format losslessly with significant space savings', () => {
    const sample: LearnerMemoryItem[] = Array.from({ length: 40 }, (_, i) => ({
      id: `mem-${i}`,
      scope: i % 5 === 0 ? 'global' : 'course-linear-algebra',
      category: i % 3 === 0 ? 'preference' : i % 3 === 1 ? 'weakness' : 'mastered',
      fact: `线性代数特征值分解与正交对角化第 ${i} 题易错点`,
      source: i % 2 === 0 ? 'agent' : 'user',
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-10T10:00:00.000Z',
      lastUsedAt: '2026-12-15T10:00:00.000Z',
      hits: i % 4,
      archived: i > 30,
    }))

    const legacyJson = JSON.stringify(sample)
    const compactJson = encodeCompactMemories(sample)
    const decoded = decodeCompactMemories(compactJson)

    expect(decoded).toHaveLength(sample.length)
    expect(decoded[0]).toEqual(sample[0])
    expect(decoded[35]).toEqual(sample[35])
    // Compact dictionary + tuple format saves at least 40% space vs verbose JSON
    expect(compactJson.length).toBeLessThan(legacyJson.length * 0.6)
  })

  it('migrates legacy v1 storage transparently into compact v2 format', () => {
    const legacyItems: LearnerMemoryItem[] = [
      {
        id: 'mem-legacy-1',
        scope: 'course-mth107',
        category: 'weakness',
        fact: '分部积分选 u 和 dv 容易选反',
        source: 'agent',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-02T00:00:00.000Z',
        hits: 2,
      },
    ]
    localStorage.setItem('qs_learner_memory_v1', JSON.stringify(legacyItems))

    const loaded = loadLearnerMemories()
    expect(loaded).toHaveLength(1)
    expect(loaded[0].fact).toBe('分部积分选 u 和 dv 容易选反')
    expect(localStorage.getItem('qs_learner_memory_v1')).toBeNull()
    expect(localStorage.getItem('qs_learner_memory_v2')).not.toBeNull()
  })

  it('strips conversational boilerplate via compressMemoryFact', () => {
    expect(compressMemoryFact('学生经常混淆梯度下降和牛顿法的收敛条件')).toBe(
      '混淆梯度下降和牛顿法的收敛条件',
    )
    expect(compressMemoryFact('用户偏好：先给几何直觉再写严谨证明')).toBe(
      '先给几何直觉再写严谨证明',
    )
    expect(compressMemoryFact('The student prefers concise step-by-step proofs')).toBe(
      'concise step-by-step proofs',
    )
  })

  it('models adaptive Ebbinghaus retention where spaced recall extends stability', () => {
    const now = Date.parse('2026-12-25T00:00:00.000Z')
    const base: LearnerMemoryItem = {
      id: 'm1',
      scope: 'course-1',
      category: 'mastered',
      fact: '洛必达法则适用条件',
      source: 'agent',
      createdAt: '2026-11-25T00:00:00.000Z',
      updatedAt: '2026-11-25T00:00:00.000Z',
      lastUsedAt: '2026-11-25T00:00:00.000Z',
      hits: 0,
    }
    const reinforced: LearnerMemoryItem = { ...base, hits: 6 }
    const preference: LearnerMemoryItem = { ...base, category: 'preference', scope: 'global' }

    const rBase = computeMemoryRetention(base, now)
    const rReinforced = computeMemoryRetention(reinforced, now)
    const rPref = computeMemoryRetention(preference, now)

    expect(rPref).toBe(1)
    expect(rReinforced).toBeGreaterThan(rBase)
    expect(rBase).toBeLessThan(0.5)
  })

  it('consolidates near-duplicates, archives decayed items, and evicts expired archives', () => {
    const now = Date.parse('2026-12-25T00:00:00.000Z')
    const dayMs = 86_400_000
    const isoDaysAgo = (days: number) => new Date(now - days * dayMs).toISOString()

    replaceAllLearnerMemories([
      {
        id: 'dup-1',
        scope: 'course-1',
        category: 'weakness',
        fact: '拉格朗日中值定理构造辅助函数不熟练',
        source: 'agent',
        createdAt: isoDaysAgo(2),
        updatedAt: isoDaysAgo(2),
        lastUsedAt: isoDaysAgo(1),
        hits: 2,
      },
      {
        id: 'dup-2',
        scope: 'course-1',
        category: 'weakness',
        fact: '拉格朗日中值定理构造辅助函数总是容易卡壳',
        source: 'agent',
        createdAt: isoDaysAgo(5),
        updatedAt: isoDaysAgo(5),
        lastUsedAt: isoDaysAgo(4),
        hits: 3,
      },
      {
        id: 'stale-active',
        scope: 'course-1',
        category: 'mastered',
        fact: '初等矩阵行变换基础规则',
        source: 'agent',
        createdAt: isoDaysAgo(80),
        updatedAt: isoDaysAgo(80),
        lastUsedAt: isoDaysAgo(80),
        hits: 0,
      },
      {
        id: 'expired-archived',
        scope: 'course-1',
        category: 'mastered',
        fact: '非常久远且已归档的一条旧记录',
        source: 'agent',
        createdAt: isoDaysAgo(120),
        updatedAt: isoDaysAgo(120),
        lastUsedAt: isoDaysAgo(120),
        hits: 0,
        archived: true,
      },
    ])

    const result = consolidateLearnerMemories(now)
    expect(result.merged).toBe(1)
    expect(result.archived).toBe(1)
    expect(result.evicted).toBe(1)

    const after = loadLearnerMemories()
    const mergedItem = after.find((m) => m.id === 'dup-1')
    expect(mergedItem?.hits).toBe(5)
    expect(after.find((m) => m.id === 'stale-active')?.archived).toBe(true)
    expect(after.find((m) => m.id === 'expired-archived')).toBeUndefined()

    const stats = getMemoryStorageStats()
    expect(stats.savedPercent).toBeGreaterThan(30)
  })

  it('archives superseded weakness when mastered concept arrives via spillover', () => {
    upsertLearnerMemory({
      folderId: 'course-calc',
      category: 'weakness',
      fact: '泰勒展开余项估计容易写错阶数',
    })

    const summary = `
### 核心结论
- 泰勒展开余项估计与拉格朗日余项阶数推导清晰
`
    const res = spilloverMemoriesFromCompactSummary('course-calc', summary)
    expect(res.added).toBe(1)
    expect(res.resolved).toBe(1)
  })
})
