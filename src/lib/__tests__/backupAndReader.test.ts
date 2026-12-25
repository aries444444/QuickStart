import { beforeEach, describe, expect, it } from 'vitest'
import {
  applyWorkspaceBackup,
  createWorkspaceBackup,
  parseWorkspaceBackup,
} from '../backup'
import { loadLearnerMemories, upsertLearnerMemory } from '../learnerMemory'
import {
  DEFAULT_SETTINGS,
  loadAnnotationsMap,
  loadFolders,
  loadSettings,
  saveAnnotationsMap,
  saveFolders,
  saveSettings,
} from '../storage'
import { normalizeSelectionRects } from '../../components/reader/ReaderPrimitives'

function installMockLocalStorage() {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      get length() {
        return store.size
      },
      clear: () => store.clear(),
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      removeItem: (k: string) => store.delete(k),
      setItem: (k: string, v: string) => store.set(k, String(v)),
    },
    configurable: true,
    writable: true,
  })
}

describe('Workspace backup export and restore', () => {
  beforeEach(() => {
    installMockLocalStorage()
  })

  it('exports full workspace without leaking API keys and restores cleanly on another device', async () => {
    saveFolders([{ id: 'c1', name: 'Probability', createdAt: '2026-12-01T00:00:00.000Z' }])
    saveAnnotationsMap({
      'doc-1': [
        {
          id: 'ann-1',
          docId: 'doc-1',
          pageNumber: 3,
          quote: 'Bayes theorem',
          comment: '重点掌握',
          color: 'yellow',
          rects: [],
          createdAt: '2026-12-02T00:00:00.000Z',
          updatedAt: '2026-12-02T00:00:00.000Z',
        },
      ],
    })
    saveSettings({
      ...DEFAULT_SETTINGS,
      theme: 'light',
      closeToTray: true,
      aiApiKey: 'sk-secret-key-do-not-export',
    })
    upsertLearnerMemory({
      folderId: 'c1',
      category: 'weakness',
      fact: '条件期望全期望公式推导',
    })

    const exported = await createWorkspaceBackup()
    expect(exported.settings.aiApiKey).toBeUndefined()
    expect(exported.folders).toHaveLength(1)
    expect(exported.learnerMemories).toHaveLength(1)

    const rawJson = JSON.stringify(exported)
    expect(rawJson).not.toContain('sk-secret-key-do-not-export')

    // Simulate importing into a fresh machine that already has its own API key
    localStorage.clear()
    saveSettings({ ...DEFAULT_SETTINGS, aiApiKey: 'sk-new-machine-key' })

    const parsed = parseWorkspaceBackup(rawJson)
    const summary = await applyWorkspaceBackup(parsed)

    expect(summary.folders).toBe(1)
    expect(summary.annotations).toBe(1)
    expect(summary.memories).toBe(1)
    expect(loadFolders()?.[0].name).toBe('Probability')
    expect(loadAnnotationsMap()['doc-1']?.[0].comment).toBe('重点掌握')
    expect(loadLearnerMemories()).toHaveLength(1)
    expect(loadSettings().theme).toBe('light')
    expect(loadSettings().closeToTray).toBe(true)
    expect(loadSettings().aiApiKey).toBe('sk-new-machine-key')
  })

  it('rejects malformed or unsupported backup payloads clearly', () => {
    expect(() => parseWorkspaceBackup('{bad json')).toThrow('JSON')
    expect(() => parseWorkspaceBackup(JSON.stringify({ schema: 'other', version: 1 }))).toThrow(
      '版本',
    )
  })
})

describe('DocumentReader selection rect normalization', () => {
  it('merges adjacent same-line DOM selection spans into a single crisp band', () => {
    const surface = { left: 100, top: 200, width: 1000, height: 1000 }
    const rects = [
      { left: 150, top: 300, right: 250, bottom: 320, width: 100, height: 20 },
      { left: 255, top: 301, right: 400, bottom: 320, width: 145, height: 19 },
      // Tiny noise artifact should be filtered out
      { left: 500, top: 300, right: 501, bottom: 301, width: 1, height: 1 },
      // Second line should stay separate
      { left: 150, top: 360, right: 300, bottom: 380, width: 150, height: 20 },
    ]

    const normalized = normalizeSelectionRects(rects, surface)
    expect(normalized).toHaveLength(2)
    expect(normalized[0].left).toBeCloseTo(0.05, 3)
    expect(normalized[0].width).toBeCloseTo(0.25, 3)
    expect(normalized[1].top).toBeCloseTo(0.16, 3)
  })
})
