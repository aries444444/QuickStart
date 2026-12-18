/**
 * Pure-Frontend Zero-Backend Course RAG Engine (BM25 + Bilingual/Math Tokenization + Diversity Rerank)
 *
 * Pipeline stages:
 *   1. Ingestion & Structure-Aware Chunking (PDF pages, Course Notes, Annotations)
 *   2. Bilingual (ZH bigrams + EN/Math terms) Tokenization
 *   3. Okapi BM25 Lexical Retrieval + Exact-Phrase / Title Boost
 *   4. Page/Source Diversity Deduplication (MMR-lite) + Grounded Citation Formatting
 */

import type { CourseNote, DocumentAnnotation, DocumentItem } from '../types'

export interface RagChunk {
  id: string
  sourceKind: 'doc' | 'note' | 'annotation'
  docId?: string
  title: string
  pageNumber?: number
  citationLabel: string
  text: string
  tokens: string[]
  tokenFreq: Map<string, number>
}

export interface RagHit {
  chunk: RagChunk
  score: number
  matchedTerms: string[]
}

export interface CourseRagResult {
  hits: RagHit[]
  totalChunksSearched: number
  totalSourcesIndexed: number
  elapsedMs: number
}

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'that',
  'this',
  'with',
  'from',
  'are',
  'was',
  'were',
  'have',
  'has',
  'had',
  'not',
  'but',
  'can',
  'will',
  'what',
  'how',
  'why',
  'when',
  'where',
  'which',
  'about',
  'into',
  'your',
  'please',
  'explain',
  'help',
  '什么',
  '怎么',
  '为什么',
  '帮我',
  '请问',
  '一下',
  '这个',
  '那个',
  '以及',
  '可以',
  '如何',
  '解释',
  '讲一下',
  '讲解',
  '总结',
])

const CHUNK_TARGET_CHARS = 440
const CHUNK_OVERLAP_CHARS = 80

/**
 * Bilingual + Math-aware tokenizer:
 * - English/ASCII words (with light suffix normalization)
 * - Math symbols (λ, ∑, ∫, ∇, ℝ, etc.)
 * - Chinese character bigrams (primary) + unigrams (fallback for 1-char concepts like 秩/核/迹)
 */
export function tokenizeForRag(input: string): string[] {
  const text = (input || '').toLowerCase()
  const tokens: string[] = []

  // 1. ASCII words / numbers / math identifiers (e.g., eigenvalue, mth107, a_ij, r^n)
  const latinMatches = text.match(/[a-z][a-z0-9_^-]{1,32}|[0-9]+(?:\.[0-9]+)?/g) ?? []
  for (let tok of latinMatches) {
    if (tok.length > 4 && tok.endsWith('ing')) tok = tok.slice(0, -3)
    else if (tok.length > 4 && tok.endsWith('ies')) tok = `${tok.slice(0, -3)}y`
    else if (tok.length > 3 && tok.endsWith('es') && !tok.endsWith('ses')) tok = tok.slice(0, -2)
    else if (tok.length > 3 && tok.endsWith('s') && !tok.endsWith('ss')) tok = tok.slice(0, -1)
    if (!STOPWORDS.has(tok)) tokens.push(tok)
  }

  // 2. Important Greek & math operators
  const mathSymbols = text.match(/[α-ωΑ-ΩλμσΣΠ∫∂∇ℝℂℤℕ∈∉⊂⊆∪∩∀∃⊥∥⊗⊕≈≠≤≥∞]/g) ?? []
  for (const sym of mathSymbols) tokens.push(sym)

  // 3. Chinese contiguous spans -> bigrams (strong signal) + single math/concept chars
  const zhSpans = text.match(/[\u4e00-\u9fff]+/g) ?? []
  for (const span of zhSpans) {
    if (span.length === 1) {
      tokens.push(span)
      continue
    }
    for (let i = 0; i < span.length - 1; i++) {
      const bi = span.slice(i, i + 2)
      if (!STOPWORDS.has(bi)) tokens.push(bi)
    }
    // Keep short 1-char domain terms (like 秩/核/模/迹/群/环/域)
    if (span.length <= 3) {
      for (const ch of span) {
        if ('秩核迹模群环域维基矩幂极限导数'.includes(ch)) tokens.push(ch)
      }
    }
  }

  return tokens
}

function buildFreqMap(tokens: string[]): Map<string, number> {
  const freq = new Map<string, number>()
  for (const t of tokens) {
    freq.set(t, (freq.get(t) ?? 0) + 1)
  }
  return freq
}

function splitIntoOverlappingChunks(raw: string): string[] {
  const clean = raw.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim()
  if (!clean) return []
  if (clean.length <= CHUNK_TARGET_CHARS) return [clean]

  const chunks: string[] = []
  let start = 0
  while (start < clean.length) {
    let end = Math.min(clean.length, start + CHUNK_TARGET_CHARS)
    if (end < clean.length) {
      // Prefer breaking on paragraph, newline, or sentence boundary near the end
      const windowSlice = clean.slice(start + Math.floor(CHUNK_TARGET_CHARS * 0.55), end)
      const breakIdx = Math.max(
        windowSlice.lastIndexOf('\n\n'),
        windowSlice.lastIndexOf('\n'),
        windowSlice.lastIndexOf('。'),
        windowSlice.lastIndexOf('. '),
        windowSlice.lastIndexOf('; '),
      )
      if (breakIdx >= 0) {
        end = start + Math.floor(CHUNK_TARGET_CHARS * 0.55) + breakIdx + 1
      }
    }
    const piece = clean.slice(start, end).trim()
    if (piece.length >= 20) chunks.push(piece)
    if (end >= clean.length) break
    start = Math.max(end - CHUNK_OVERLAP_CHARS, start + 120)
  }
  return chunks
}

function makeChunk(
  id: string,
  sourceKind: RagChunk['sourceKind'],
  title: string,
  citationLabel: string,
  text: string,
  docId?: string,
  pageNumber?: number,
): RagChunk {
  // Include title in indexed tokens so queries mentioning a chapter/doc title match accurately
  const tokens = tokenizeForRag(`${title} ${text}`)
  return {
    id,
    sourceKind,
    docId,
    title,
    pageNumber,
    citationLabel,
    text,
    tokens,
    tokenFreq: buildFreqMap(tokens),
  }
}

export function buildCourseChunks(params: {
  folderId: string
  documents: DocumentItem[]
  notes: CourseNote[]
  annotationsMap: Record<string, DocumentAnnotation[]>
}): { chunks: RagChunk[]; sourceCount: number } {
  const { folderId, documents, notes, annotationsMap } = params
  const courseDocs = folderId ? documents.filter((d) => d.folderId === folderId) : documents
  const courseNotes = folderId ? notes.filter((n) => n.folderId === folderId) : notes

  const chunks: RagChunk[] = []
  let sourceCount = 0

  // 1. Documents (extracted per-page text or rawText)
  for (const doc of courseDocs) {
    let docHasContent = false
    if (doc.extractedPages && Object.keys(doc.extractedPages).length > 0) {
      const pageNums = Object.keys(doc.extractedPages)
        .map(Number)
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => a - b)

      for (const p of pageNums) {
        const pageText = (doc.extractedPages[p] || '').trim()
        if (pageText.length < 24) continue
        docHasContent = true
        const pieces = splitIntoOverlappingChunks(pageText)
        pieces.forEach((piece, idx) => {
          chunks.push(
            makeChunk(
              `doc:${doc.id}:p${p}:${idx}`,
              'doc',
              doc.title,
              `${doc.title} · P${p}`,
              piece,
              doc.id,
              p,
            ),
          )
        })
      }
    } else if (doc.rawText && doc.rawText.trim().length >= 24) {
      docHasContent = true
      const pieces = splitIntoOverlappingChunks(doc.rawText)
      pieces.slice(0, 60).forEach((piece, idx) => {
        chunks.push(
          makeChunk(
            `doc:${doc.id}:raw:${idx}`,
            'doc',
            doc.title,
            `${doc.title} · 片段 ${idx + 1}`,
            piece,
            doc.id,
          ),
        )
      })
    }

    // Also index user annotations on this document
    const anns = annotationsMap[doc.id] ?? []
    for (const ann of anns) {
      const combined = [ann.quote?.trim(), ann.comment?.trim()].filter(Boolean).join(' — 批注：')
      if (combined.length < 10) continue
      docHasContent = true
      chunks.push(
        makeChunk(
          `ann:${ann.id}`,
          'annotation',
          doc.title,
          `${doc.title} · P${ann.pageNumber} 批注`,
          combined.slice(0, 500),
          doc.id,
          ann.pageNumber,
        ),
      )
    }

    if (docHasContent) sourceCount += 1
  }

  // 2. Course Notes
  for (const note of courseNotes) {
    const content = (note.content || '').trim()
    if (content.length < 15) continue
    sourceCount += 1
    const pieces = splitIntoOverlappingChunks(content)
    pieces.slice(0, 30).forEach((piece, idx) => {
      chunks.push(
        makeChunk(
          `note:${note.id}:${idx}`,
          'note',
          note.title,
          `课程笔记 · ${note.title}`,
          piece,
        ),
      )
    })
  }

  return { chunks, sourceCount }
}

/**
 * Retrieve top-K course passages using Okapi BM25 + exact phrase/title boost + diversity cap.
 */
export function retrieveCourseContext(params: {
  query: string
  folderId: string
  documents: DocumentItem[]
  notes: CourseNote[]
  annotationsMap: Record<string, DocumentAnnotation[]>
  activeDocId?: string | null
  topK?: number
}): CourseRagResult {
  const t0 = performance.now()
  const { query, folderId, documents, notes, annotationsMap, activeDocId, topK = 4 } = params

  const queryTokens = Array.from(new Set(tokenizeForRag(query)))
  if (queryTokens.length === 0) {
    return { hits: [], totalChunksSearched: 0, totalSourcesIndexed: 0, elapsedMs: 0 }
  }

  const { chunks, sourceCount } = buildCourseChunks({
    folderId,
    documents,
    notes,
    annotationsMap,
  })
  if (chunks.length === 0) {
    return {
      hits: [],
      totalChunksSearched: 0,
      totalSourcesIndexed: 0,
      elapsedMs: Math.round(performance.now() - t0),
    }
  }

  // Compute Document Frequency (DF) for IDF
  const N = chunks.length
  const df = new Map<string, number>()
  let totalLen = 0
  for (const c of chunks) {
    totalLen += c.tokens.length
    for (const qt of queryTokens) {
      if (c.tokenFreq.has(qt)) {
        df.set(qt, (df.get(qt) ?? 0) + 1)
      }
    }
  }
  const avgDl = Math.max(1, totalLen / N)

  const k1 = 1.5
  const b = 0.75
  const normalizedQuery = query.trim().toLowerCase()

  const scored: RagHit[] = []
  for (const chunk of chunks) {
    const dl = chunk.tokens.length
    let score = 0
    const matchedTerms: string[] = []

    for (const qt of queryTokens) {
      const tf = chunk.tokenFreq.get(qt) ?? 0
      if (tf === 0) continue
      matchedTerms.push(qt)
      const termDf = df.get(qt) ?? 1
      const idf = Math.log(1 + (N - termDf + 0.5) / (termDf + 0.5))
      const bm25Term = (idf * (tf * (k1 + 1))) / (tf + k1 * (1 - b + b * (dl / avgDl)))
      // Weight longer English terms & 2-char Chinese bigrams higher than 1-char fallbacks
      const weight = qt.length >= 2 ? 1.15 : 0.65
      score += bm25Term * weight
    }

    if (score <= 0) continue

    // Exact phrase boost
    if (normalizedQuery.length >= 3 && chunk.text.toLowerCase().includes(normalizedQuery)) {
      score *= 1.35
    }
    // Slight boost for user annotations (high personal relevance) & active doc
    if (chunk.sourceKind === 'annotation') score *= 1.15
    if (activeDocId && chunk.docId === activeDocId) score *= 1.12

    scored.push({ chunk, score, matchedTerms })
  }

  scored.sort((a, bHit) => bHit.score - a.score)

  // Diversity Rerank (MMR-lite): max 1 hit per exact (docId, pageNumber), max 2 per document/note
  const selected: RagHit[] = []
  const seenPageKey = new Set<string>()
  const docCounts = new Map<string, number>()

  for (const hit of scored) {
    if (selected.length >= topK) break
    const sourceKey = hit.chunk.docId || hit.chunk.title
    const pageKey =
      hit.chunk.docId && hit.chunk.pageNumber
        ? `${hit.chunk.docId}:${hit.chunk.pageNumber}`
        : hit.chunk.id
    if (seenPageKey.has(pageKey)) continue
    if ((docCounts.get(sourceKey) ?? 0) >= 2) continue

    seenPageKey.add(pageKey)
    docCounts.set(sourceKey, (docCounts.get(sourceKey) ?? 0) + 1)
    selected.push(hit)
  }

  return {
    hits: selected,
    totalChunksSearched: N,
    totalSourcesIndexed: sourceCount,
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
  }
}

export function formatRagPromptContext(result: CourseRagResult): string {
  if (result.hits.length === 0) return ''
  const blocks = result.hits.map(
    (h, i) => `[${i + 1}] 出处：${h.chunk.citationLabel}\n${h.chunk.text.slice(0, 420)}`,
  )
  return (
    '【从当前课程本地资料检索到的相关原文（回答时优先依据这些内容，并在关键处用 [出处] 标注来源，勿编造原文）】\n' +
    blocks.join('\n\n')
  )
}
