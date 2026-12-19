/**
 * Open Research & Local-First Connectors for QuickStart.
 *
 * Strictly limited to zero-risk, open-protocol or pure-local integrations:
 *  - Local Math Verifier (pure in-process TypeScript, zero network)
 *  - arXiv Open Atom API (public research papers, no API key)
 *  - Wikipedia REST API (public academic definitions, no API key)
 *  - Local Obsidian / Markdown Vault (pure local filesystem folder)
 *  - Local AnkiConnect (localhost 127.0.0.1:8765 only)
 */

import { getDesktopBridge } from './export'

const CONNECTOR_SETTINGS_KEY = 'qs_open_connectors_v1'

export interface OpenConnectorsConfig {
  mathVerifierEnabled: boolean
  arxivEnabled: boolean
  wikipediaEnabled: boolean
  obsidianEnabled: boolean
  obsidianVaultDir: string
  obsidianExportSubfolder: string
  ankiEnabled: boolean
  ankiEndpoint: string
  ankiDefaultDeck: string
}

export const DEFAULT_CONNECTORS_CONFIG: OpenConnectorsConfig = {
  mathVerifierEnabled: true,
  arxivEnabled: true,
  wikipediaEnabled: true,
  obsidianEnabled: false,
  obsidianVaultDir: '',
  obsidianExportSubfolder: 'QuickStart',
  ankiEnabled: false,
  ankiEndpoint: 'http://127.0.0.1:8765',
  ankiDefaultDeck: 'QuickStart',
}

export function loadConnectorsConfig(): OpenConnectorsConfig {
  try {
    const raw = localStorage.getItem(CONNECTOR_SETTINGS_KEY)
    if (!raw) return { ...DEFAULT_CONNECTORS_CONFIG }
    const parsed = JSON.parse(raw) as Partial<OpenConnectorsConfig>
    return {
      ...DEFAULT_CONNECTORS_CONFIG,
      ...parsed,
    }
  } catch {
    return { ...DEFAULT_CONNECTORS_CONFIG }
  }
}

export function saveConnectorsConfig(next: OpenConnectorsConfig): OpenConnectorsConfig {
  const normalized: OpenConnectorsConfig = {
    ...DEFAULT_CONNECTORS_CONFIG,
    ...next,
    obsidianVaultDir: String(next.obsidianVaultDir || '').trim(),
    obsidianExportSubfolder: String(next.obsidianExportSubfolder || 'QuickStart').trim() || 'QuickStart',
    ankiEndpoint: String(next.ankiEndpoint || 'http://127.0.0.1:8765').trim() || 'http://127.0.0.1:8765',
    ankiDefaultDeck: String(next.ankiDefaultDeck || 'QuickStart').trim() || 'QuickStart',
  }
  try {
    localStorage.setItem(CONNECTOR_SETTINGS_KEY, JSON.stringify(normalized))
  } catch {
    // ignore storage quota errors
  }
  return normalized
}

export function getActiveConnectorNames(cfg: OpenConnectorsConfig = loadConnectorsConfig()): string[] {
  const names: string[] = []
  if (cfg.mathVerifierEnabled) names.push('公式验算')
  if (cfg.arxivEnabled) names.push('arXiv')
  if (cfg.wikipediaEnabled) names.push('Wikipedia')
  if (cfg.obsidianEnabled && cfg.obsidianVaultDir) names.push('Obsidian')
  if (cfg.ankiEnabled) names.push('Anki')
  return names
}

export interface ArxivPaperItem {
  id: string
  title: string
  authors: string[]
  published: string
  summary: string
  absUrl: string
  pdfUrl: string
}

function decodeXml(str: string): string {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function xmlTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'))
  return m ? decodeXml(m[1]) : ''
}

export async function runArxivSearch(
  query: string,
  maxResults = 4,
): Promise<{ ok: boolean; items: ArxivPaperItem[]; error?: string }> {
  const bridge = getDesktopBridge()
  if (bridge?.connectorArxivSearch) {
    return bridge.connectorArxivSearch({ query, maxResults })
  }

  // Browser fallback (arXiv Atom API)
  try {
    const q = query.trim()
    if (!q) return { ok: true, items: [] }
    const limit = Math.max(1, Math.min(8, maxResults))
    const idMatch = q.match(/^(?:arxiv:)?(\d{4}\.\d{4,5}(?:v\d+)?)$/i)
    const url = idMatch
      ? `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(idMatch[1])}`
      : `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(q)}&start=0&max_results=${limit}&sortBy=relevance&sortOrder=descending`
    const res = await fetch(url)
    if (!res.ok) return { ok: false, items: [], error: `HTTP ${res.status}` }
    const xml = await res.text()
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || []
    const items: ArxivPaperItem[] = entries.slice(0, limit).map((entry) => {
      const absUrl = xmlTag(entry, 'id')
      const shortId = absUrl.replace(/^https?:\/\/arxiv\.org\/abs\//i, '')
      const authorBlocks = entry.match(/<author>[\s\S]*?<\/author>/gi) || []
      return {
        id: shortId,
        title: xmlTag(entry, 'title'),
        authors: authorBlocks.map((a) => xmlTag(a, 'name')).filter(Boolean).slice(0, 5),
        published: xmlTag(entry, 'published').slice(0, 10),
        summary: xmlTag(entry, 'summary').slice(0, 900),
        absUrl,
        pdfUrl: shortId ? `https://arxiv.org/pdf/${shortId}.pdf` : absUrl,
      }
    })
    return { ok: true, items }
  } catch (err) {
    return {
      ok: false,
      items: [],
      error: err instanceof Error ? err.message : '浏览器环境无法直连 arXiv，请在桌面端使用',
    }
  }
}

export interface WikipediaResult {
  ok: boolean
  found: boolean
  title?: string
  description?: string
  extract?: string
  url?: string
  lang?: string
  error?: string
}

export async function runWikipediaLookup(
  query: string,
  lang: 'en' | 'zh' = 'en',
): Promise<WikipediaResult> {
  const bridge = getDesktopBridge()
  if (bridge?.connectorWikiLookup) {
    return bridge.connectorWikiLookup({ query, lang })
  }

  // Browser fallback (Wikimedia REST API supports CORS origin=*)
  try {
    const q = query.trim()
    if (!q) return { ok: true, found: false }
    const safeLang = lang === 'zh' ? 'zh' : 'en'
    const res = await fetch(
      `https://${safeLang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(q.replace(/\s+/g, '_'))}`,
    )
    if (res.ok) {
      const data = await res.json()
      if (data?.extract && data.type !== 'disambiguation') {
        return {
          ok: true,
          found: true,
          title: data.title || q,
          description: data.description || '',
          extract: String(data.extract).slice(0, 1400),
          url: data.content_urls?.desktop?.page,
          lang: safeLang,
        }
      }
    }
    const searchRes = await fetch(
      `https://${safeLang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=3&format=json&origin=*`,
    )
    if (!searchRes.ok) return { ok: false, found: false, error: `HTTP ${searchRes.status}` }
    const searchJson = await searchRes.json()
    const top = searchJson?.query?.search?.[0]
    if (!top) return { ok: true, found: false, lang: safeLang }
    return {
      ok: true,
      found: true,
      title: top.title,
      extract: String(top.snippet || '').replace(/<[^>]+>/g, ''),
      url: `https://${safeLang}.wikipedia.org/wiki/${encodeURIComponent(top.title)}`,
      lang: safeLang,
    }
  } catch (err) {
    return { ok: false, found: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function pickObsidianVaultFolder(currentDir?: string): Promise<string | null> {
  const bridge = getDesktopBridge()
  if (!bridge?.connectorObsidianSelect) return null
  return bridge.connectorObsidianSelect(currentDir)
}

export async function searchObsidianNotes(
  query: string,
  limit = 4,
  cfg: OpenConnectorsConfig = loadConnectorsConfig(),
) {
  const bridge = getDesktopBridge()
  if (!bridge?.connectorObsidianSearch) {
    return { ok: false, items: [], error: '本地 Obsidian 检索仅在桌面端可用' }
  }
  if (!cfg.obsidianVaultDir) {
    return { ok: false, items: [], error: '请先在连接器设置中选择本地 Obsidian 文件夹' }
  }
  return bridge.connectorObsidianSearch({
    vaultDir: cfg.obsidianVaultDir,
    query,
    limit,
  })
}

export async function exportMarkdownToObsidian(
  fileName: string,
  content: string,
  cfg: OpenConnectorsConfig = loadConnectorsConfig(),
) {
  const bridge = getDesktopBridge()
  if (!bridge?.connectorObsidianExport) {
    return { ok: false, error: '导出到本地 Obsidian 仅在桌面端可用' }
  }
  if (!cfg.obsidianVaultDir) {
    return { ok: false, error: '请先在连接器设置中选择本地 Obsidian 文件夹' }
  }
  return bridge.connectorObsidianExport({
    vaultDir: cfg.obsidianVaultDir,
    subFolder: cfg.obsidianExportSubfolder,
    fileName,
    content,
  })
}

export async function testAnkiConnection(endpoint?: string): Promise<{
  ok: boolean
  connected: boolean
  version?: number
  decks: string[]
  error?: string
}> {
  const bridge = getDesktopBridge()
  const ep = endpoint || loadConnectorsConfig().ankiEndpoint
  if (bridge?.connectorAnkiStatus) {
    return bridge.connectorAnkiStatus(ep)
  }
  try {
    const res = await fetch(ep, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'deckNames', version: 6 }),
    })
    if (!res.ok) return { ok: false, connected: false, decks: [], error: `HTTP ${res.status}` }
    const data = await res.json()
    if (data.error) return { ok: false, connected: false, decks: [], error: String(data.error) }
    return { ok: true, connected: true, decks: Array.isArray(data.result) ? data.result : [] }
  } catch (err) {
    return {
      ok: false,
      connected: false,
      decks: [],
      error: err instanceof Error ? err.message : '无法连接本机 AnkiConnect',
    }
  }
}

export async function pushCardToAnki(payload: {
  front: string
  back: string
  deckName?: string
  tags?: string[]
}) {
  const cfg = loadConnectorsConfig()
  const bridge = getDesktopBridge()
  const deckName = payload.deckName || cfg.ankiDefaultDeck || 'QuickStart'
  if (bridge?.connectorAnkiAdd) {
    return bridge.connectorAnkiAdd({
      endpoint: cfg.ankiEndpoint,
      deckName,
      front: payload.front,
      back: payload.back,
      tags: payload.tags,
    })
  }
  return { ok: false, error: '推送卡片到 Anki 仅在桌面端可用' }
}
