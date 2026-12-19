import fs from 'node:fs'
import path from 'node:path'

const FETCH_TIMEOUT_MS = 12_000
const MAX_DOWNLOAD_BYTES = 15 * 1024 * 1024 // 15 MB safety cap for Skill Pack zips

let activeFetch = (...args) => fetch(...args)

/**
 * Allows Electron main process to inject `net.fetch` so external downloads & research
 * connectors automatically inherit Windows/macOS system proxy, VPN, and OS certificates.
 */
export function setConnectorFetch(fetchFn) {
  if (typeof fetchFn === 'function') {
    activeFetch = fetchFn
  }
}

function assertSafeHttpUrl(rawUrl, allowLocalhostOnly = false) {
  let parsed
  try {
    parsed = new URL(String(rawUrl || '').trim())
  } catch {
    throw new Error('无效的 URL 地址')
  }
  if (allowLocalhostOnly) {
    const isLocalHost =
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '::1'
    if (!isLocalHost || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) {
      throw new Error('AnkiConnect 仅允许连接本机地址（127.0.0.1 / localhost）')
    }
    return parsed
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('仅支持 http/https 协议')
  }
  return parsed
}

async function fetchWithTimeout(url, init = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await activeFetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'User-Agent': 'QuickStart-Desktop/1.3 (+https://github.com/aries444444/QuickStart)',
        ...(init.headers || {}),
      },
    })
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchUrlText(rawUrl) {
  const parsed = assertSafeHttpUrl(rawUrl)
  const res = await fetchWithTimeout(parsed.toString())
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${res.statusText}`)
  }
  const text = await res.text()
  if (text.length > MAX_DOWNLOAD_BYTES) {
    throw new Error('响应内容超过大小限制')
  }
  return { ok: true, text }
}

export async function fetchUrlBase64(rawUrl) {
  const parsed = assertSafeHttpUrl(rawUrl)
  const res = await fetchWithTimeout(parsed.toString(), {}, 25_000)
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${res.statusText}`)
  }
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.byteLength > MAX_DOWNLOAD_BYTES) {
    throw new Error('扩展包大小超过 15 MB 上限')
  }
  return { ok: true, base64: buf.toString('base64'), byteLength: buf.byteLength }
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function extractXmlTag(block, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i')
  const m = block.match(re)
  return m ? decodeXmlEntities(m[1]) : ''
}

/**
 * Official arXiv Open Atom API (public, no key required).
 */
export async function searchArxiv(query, maxResults = 4) {
  const q = String(query || '').trim()
  if (!q) return { ok: true, items: [] }

  const limit = Math.max(1, Math.min(8, Number(maxResults) || 4))
  // Support direct arXiv ID lookup (e.g., "1706.03762" or "arXiv:1706.03762")
  const idMatch = q.match(/^(?:arxiv:)?(\d{4}\.\d{4,5}(?:v\d+)?)$/i)
  const apiUrl = idMatch
    ? `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(idMatch[1])}`
    : `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(q)}&start=0&max_results=${limit}&sortBy=relevance&sortOrder=descending`

  const res = await fetchWithTimeout(apiUrl, {}, 15_000)
  if (!res.ok) {
    throw new Error(`arXiv 接口返回 HTTP ${res.status}`)
  }
  const xml = await res.text()
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || []

  const items = entries.slice(0, limit).map((entry) => {
    const idUrl = extractXmlTag(entry, 'id')
    const shortId = idUrl.replace(/^https?:\/\/arxiv\.org\/abs\//i, '')
    const title = extractXmlTag(entry, 'title')
    const summary = extractXmlTag(entry, 'summary')
    const published = extractXmlTag(entry, 'published').slice(0, 10)
    const authorBlocks = entry.match(/<author>[\s\S]*?<\/author>/gi) || []
    const authors = authorBlocks.map((a) => extractXmlTag(a, 'name')).filter(Boolean)
    const pdfUrl = shortId ? `https://arxiv.org/pdf/${shortId}.pdf` : idUrl
    return {
      id: shortId,
      title,
      authors: authors.slice(0, 5),
      published,
      summary: summary.slice(0, 900),
      absUrl: idUrl,
      pdfUrl,
    }
  })

  return { ok: true, items }
}

/**
 * Official Wikimedia / Wikipedia public REST & search API (no key required).
 */
export async function lookupWikipedia(query, lang = 'en') {
  const q = String(query || '').trim()
  if (!q) return { ok: true, found: false }

  const safeLang = lang === 'zh' ? 'zh' : 'en'
  const directUrl = `https://${safeLang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(q.replace(/\s+/g, '_'))}`

  try {
    const directRes = await fetchWithTimeout(directUrl, {
      headers: { Accept: 'application/json' },
    })
    if (directRes.ok) {
      const data = await directRes.json()
      if (data && data.type !== 'disambiguation' && data.extract) {
        return {
          ok: true,
          found: true,
          title: data.title || q,
          description: data.description || '',
          extract: String(data.extract).slice(0, 1400),
          url: data.content_urls?.desktop?.page || `https://${safeLang}.wikipedia.org/wiki/${encodeURIComponent(data.title || q)}`,
          lang: safeLang,
        }
      }
    }
  } catch {
    // Fall through to official search API
  }

  const searchUrl = `https://${safeLang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=3&format=json`
  const searchRes = await fetchWithTimeout(searchUrl)
  if (!searchRes.ok) {
    throw new Error(`Wikipedia 接口返回 HTTP ${searchRes.status}`)
  }
  const searchJson = await searchRes.json()
  const hits = searchJson?.query?.search || []
  if (hits.length === 0) {
    return { ok: true, found: false, lang: safeLang }
  }

  const topTitle = hits[0].title
  const summaryRes = await fetchWithTimeout(
    `https://${safeLang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(String(topTitle).replace(/\s+/g, '_'))}`,
    { headers: { Accept: 'application/json' } },
  )
  if (summaryRes.ok) {
    const data = await summaryRes.json()
    if (data?.extract) {
      return {
        ok: true,
        found: true,
        title: data.title || topTitle,
        description: data.description || '',
        extract: String(data.extract).slice(0, 1400),
        url: data.content_urls?.desktop?.page || `https://${safeLang}.wikipedia.org/wiki/${encodeURIComponent(topTitle)}`,
        lang: safeLang,
      }
    }
  }

  return {
    ok: true,
    found: true,
    title: topTitle,
    description: '',
    extract: String(hits[0].snippet || '').replace(/<[^>]+>/g, ''),
    url: `https://${safeLang}.wikipedia.org/wiki/${encodeURIComponent(topTitle)}`,
    lang: safeLang,
  }
}

/**
 * Local Obsidian / Markdown Vault Connector (100% local filesystem, zero network).
 */
export async function selectLocalVaultDir(dialogApi, mainWindow, currentDir) {
  const result = await dialogApi.showOpenDialog(mainWindow || undefined, {
    title: '选择本地 Obsidian 笔记库文件夹',
    defaultPath: currentDir && fs.existsSync(currentDir) ? currentDir : undefined,
    properties: ['openDirectory'],
  })
  if (result.canceled || !result.filePaths?.[0]) return null
  return result.filePaths[0]
}

function collectMarkdownFiles(rootDir, maxFiles = 600) {
  const results = []
  const queue = [rootDir]
  const skipDirs = new Set(['.git', '.obsidian', '.trash', 'node_modules', '.Trash'])

  while (queue.length > 0 && results.length < maxFiles) {
    const dir = queue.shift()
    let entries
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const ent of entries) {
      if (results.length >= maxFiles) break
      if (ent.name.startsWith('.') && skipDirs.has(ent.name)) continue
      const full = path.join(dir, ent.name)
      if (ent.isDirectory()) {
        if (!skipDirs.has(ent.name)) queue.push(full)
      } else if (ent.isFile() && /\.(md|markdown)$/i.test(ent.name)) {
        results.push(full)
      }
    }
  }
  return results
}

function tokenizeQuery(query) {
  const lower = String(query || '').toLowerCase()
  const latin = lower.match(/[a-z0-9_]{2,}/g) || []
  const cjkRaw = lower.match(/[\u4e00-\u9fff]+/g) || []
  const cjk = []
  for (const seg of cjkRaw) {
    if (seg.length <= 2) {
      cjk.push(seg)
    } else {
      for (let i = 0; i < seg.length - 1; i++) cjk.push(seg.slice(i, i + 2))
    }
  }
  return [...new Set([...latin, ...cjk])].slice(0, 24)
}

export async function searchLocalObsidianVault(vaultDir, query, limit = 4) {
  const resolvedRoot = path.resolve(String(vaultDir || '').trim())
  if (!resolvedRoot || !fs.existsSync(resolvedRoot) || !fs.statSync(resolvedRoot).isDirectory()) {
    throw new Error('未找到有效的本地 Obsidian 文件夹，请在设置中重新选择')
  }

  const tokens = tokenizeQuery(query)
  if (tokens.length === 0) return { ok: true, items: [] }

  const files = collectMarkdownFiles(resolvedRoot, 600)
  const scored = []

  for (const filePath of files) {
    let stat
    try {
      stat = fs.statSync(filePath)
      if (stat.size > 512 * 1024) continue // skip huge non-note files
    } catch {
      continue
    }

    let text
    try {
      text = fs.readFileSync(filePath, 'utf8')
    } catch {
      continue
    }

    const relPath = path.relative(resolvedRoot, filePath).replace(/\\/g, '/')
    const title = path.basename(filePath, path.extname(filePath))
    const lowerTitle = title.toLowerCase()
    const lowerBody = text.toLowerCase()

    let score = 0
    let firstHitIdx = -1
    for (const tok of tokens) {
      if (lowerTitle.includes(tok)) score += 6
      const idx = lowerBody.indexOf(tok)
      if (idx !== -1) {
        score += 2
        if (firstHitIdx === -1 || idx < firstHitIdx) firstHitIdx = idx
      }
    }
    if (score <= 0) continue

    const start = firstHitIdx > 80 ? firstHitIdx - 80 : 0
    const excerpt = text.slice(start, start + 700).trim()
    scored.push({
      title,
      relativePath: relPath,
      score,
      excerpt,
      updatedAt: stat.mtime.toISOString(),
    })
  }

  scored.sort((a, b) => b.score - a.score)
  return {
    ok: true,
    scannedCount: files.length,
    items: scored.slice(0, Math.max(1, Math.min(8, Number(limit) || 4))),
  }
}

export async function exportNoteToObsidianVault(vaultDir, subFolder, fileName, content) {
  const resolvedRoot = path.resolve(String(vaultDir || '').trim())
  if (!resolvedRoot || !fs.existsSync(resolvedRoot) || !fs.statSync(resolvedRoot).isDirectory()) {
    throw new Error('未配置有效的 Obsidian 文件夹')
  }

  const safeSub = String(subFolder || 'QuickStart')
    .replace(/[<>:"|?*]/g, '_')
    .replace(/\.\./g, '')
    .trim()
  const safeBase = String(fileName || 'note.md')
    .replace(/[<>:"/\\|?*]/g, '_')
    .trim()
  const finalName = /\.md$/i.test(safeBase) ? safeBase : `${safeBase}.md`

  const targetDir = path.resolve(resolvedRoot, safeSub || 'QuickStart')
  if (!targetDir.startsWith(resolvedRoot)) {
    throw new Error('目标路径超出 Obsidian 仓库范围')
  }
  fs.mkdirSync(targetDir, { recursive: true })
  const targetPath = path.join(targetDir, finalName)
  if (!path.resolve(targetPath).startsWith(resolvedRoot)) {
    throw new Error('目标文件超出 Obsidian 仓库范围')
  }

  fs.writeFileSync(targetPath, String(content || ''), 'utf8')
  return { ok: true, savedPath: targetPath }
}

/**
 * Local AnkiConnect (http://127.0.0.1:8765) open local bridge.
 */
async function invokeAnkiConnect(endpoint, action, params = {}) {
  const parsed = assertSafeHttpUrl(endpoint || 'http://127.0.0.1:8765', true)
  const res = await fetchWithTimeout(
    parsed.toString(),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, version: 6, params }),
    },
    4500,
  )
  if (!res.ok) {
    throw new Error(`AnkiConnect 返回 HTTP ${res.status}`)
  }
  const data = await res.json()
  if (data.error) {
    throw new Error(String(data.error))
  }
  return data.result
}

export async function checkAnkiStatus(endpoint) {
  try {
    const version = await invokeAnkiConnect(endpoint, 'version')
    const decks = await invokeAnkiConnect(endpoint, 'deckNames')
    return {
      ok: true,
      connected: true,
      version,
      decks: Array.isArray(decks) ? decks : [],
    }
  } catch (err) {
    return {
      ok: false,
      connected: false,
      decks: [],
      error: err instanceof Error ? err.message : '未检测到本地 AnkiConnect（请确认 Anki 已打开并安装插件 2055492159）',
    }
  }
}

export async function addAnkiCard({ endpoint, deckName, front, back, tags }) {
  const deck = String(deckName || 'QuickStart').trim() || 'QuickStart'
  await invokeAnkiConnect(endpoint, 'createDeck', { deck })
  const noteId = await invokeAnkiConnect(endpoint, 'addNote', {
    note: {
      deckName: deck,
      modelName: 'Basic',
      fields: {
        Front: String(front || '').trim(),
        Back: String(back || '').trim(),
      },
      options: { allowDuplicate: false },
      tags: Array.isArray(tags) ? tags.map((t) => String(t).replace(/\s+/g, '_')) : ['quickstart'],
    },
  })
  return { ok: true, noteId, deckName: deck }
}
