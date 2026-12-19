/**
 * Pure-Frontend Zero-Backend Course RAG Engine (BM25 + Bilingual/Math Tokenization + Diversity Rerank)
 *
 * Pipeline stages:
 *   1. Ingestion & Structure-Aware Chunking (PDF pages, Course Notes, Annotations)
 *   2. Bilingual (ZH bigrams + EN/Math terms) Tokenization
 *   3. Okapi BM25 Lexical Retrieval + Exact-Phrase / Title Boost
 *   4. Page/Source Diversity Deduplication (MMR-lite) + Grounded Citation Formatting
 */

import { getDesktopBridge } from './export'
import { extractCanonicalMathTokens, normalizeTextForAgentUnderstanding } from './mathNormalize'
import type { CourseNote, DocumentAnnotation, DocumentItem, GlossaryEntry } from '../types'

export interface RagChunk {
  id: string
  sourceKind: 'doc' | 'note' | 'annotation'
  docId?: string
  title: string
  pageNumber?: number
  citationLabel: string
  text: string
  /** Small-to-Big parent window fed to the LLM so formulas/theorems are not cut off */
  parentText: string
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
  mode?: 'hybrid' | 'bm25'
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
const PARENT_CONTEXT_CHARS = 780

/**
 * High-signal bidirectional STEM lexicon for Cross-Lingual Query Expansion:
 * allows Chinese queries ("特征值", "正交投影", "贝叶斯") to hit English PDF textbooks accurately.
 */
const BILINGUAL_ACADEMIC_LEXICON: Array<[string, string]> = [
  ['特征值', 'eigenvalue eigenvalues'],
  ['特征向量', 'eigenvector eigenvectors'],
  ['特征多项式', 'characteristic polynomial'],
  ['对角化', 'diagonalizable diagonalization diagonal'],
  ['正交', 'orthogonal orthonormal orthogonality'],
  ['内积', 'inner product dot product'],
  ['投影', 'projection orthogonal projection'],
  ['施密特', 'gram schmidt'],
  ['谱定理', 'spectral theorem symmetric'],
  ['正定', 'positive definite semidefinite'],
  ['奇异值', 'singular value svd'],
  ['向量空间', 'vector space subspace'],
  ['线性无关', 'linearly independent independence'],
  ['线性相关', 'linearly dependent'],
  ['线性变换', 'linear transformation linear map'],
  ['线性映射', 'linear map linear transformation'],
  ['零空间', 'null space kernel'],
  ['列空间', 'column space range'],
  ['基', 'basis bases'],
  ['维数', 'dimension dim'],
  ['秩', 'rank'],
  ['行列式', 'determinant det'],
  ['逆矩阵', 'inverse invertible'],
  ['可逆', 'invertible nonsingular inverse'],
  ['转置', 'transpose'],
  ['矩阵', 'matrix matrices'],
  ['高斯消元', 'gaussian elimination row reduction rref'],
  ['最小二乘', 'least squares'],
  ['条件概率', 'conditional probability'],
  ['贝叶斯', 'bayes bayesian posterior'],
  ['随机变量', 'random variable'],
  ['期望', 'expectation expected value mean'],
  ['方差', 'variance standard deviation'],
  ['协方差', 'covariance correlation'],
  ['正态分布', 'normal distribution gaussian'],
  ['泊松分布', 'poisson distribution'],
  ['二项分布', 'binomial distribution'],
  ['大数定律', 'law of large numbers'],
  ['中心极限定理', 'central limit theorem'],
  ['极大似然', 'maximum likelihood mle'],
  ['假设检验', 'hypothesis testing p-value'],
  ['极限', 'limit'],
  ['连续', 'continuous continuity'],
  ['导数', 'derivative differentiation'],
  ['偏导', 'partial derivative'],
  ['梯度', 'gradient'],
  ['积分', 'integral integration'],
  ['泰勒', 'taylor series expansion'],
  ['级数', 'series convergence'],
  ['收敛', 'converge convergence'],
  ['微分方程', 'differential equation ode'],
  ['反向传播', 'backpropagation backprop'],
  ['梯度下降', 'gradient descent'],
  ['损失函数', 'loss function objective'],
  ['过拟合', 'overfitting regularization'],
  ['交叉熵', 'cross entropy'],
  ['注意力', 'attention self-attention transformer'],
  ['主成分', 'pca principal component'],
  ['支持向量机', 'svm support vector'],
  ['动态规划', 'dynamic programming dp'],
  ['复杂度', 'complexity big-o'],
  ['递归', 'recursion recursive'],
  ['二叉树', 'binary tree'],
  ['哈希', 'hash table hashing'],
  ['最短路径', 'shortest path dijkstra'],
]

export function expandBilingualQuery(query: string, glossary?: GlossaryEntry[]): string {
  const lower = query.toLowerCase()
  const extras: string[] = []

  for (const [zh, en] of BILINGUAL_ACADEMIC_LEXICON) {
    if (query.includes(zh)) {
      extras.push(en)
    } else {
      const enTerms = en.split(/\s+/)
      if (enTerms.some((t) => t.length >= 4 && lower.includes(t))) {
        extras.push(zh)
      }
    }
  }

  if (glossary && glossary.length > 0) {
    for (const g of glossary) {
      const term = g.term?.trim()
      const trans = g.translation?.trim()
      if (!term || !trans) continue
      if (lower.includes(term.toLowerCase())) extras.push(trans)
      else if (lower.includes(trans.toLowerCase())) extras.push(term)
    }
  }

  return extras.length > 0 ? `${query} ${extras.join(' ')}` : query
}

/**
 * Bilingual + Math-aware tokenizer:
 * - English/ASCII words (with light suffix normalization)
 * - Math symbols (λ, ∑, ∫, ∇, ℝ, etc.)
 * - Chinese character bigrams (primary) + unigrams (fallback for 1-char concepts like 秩/核/迹)
 */
export function tokenizeForRag(input: string): string[] {
  const normalized = normalizeTextForAgentUnderstanding(input || '')
  const text = normalized.toLowerCase()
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

  // 2. Canonical math & LaTeX symbol tokens (bridges `\lambda` <-> `λ`, `\nabla` <-> `∇`, `A^\top` <-> `Aᵀ`)
  const canonicalMath = extractCanonicalMathTokens(normalized)
  for (const symTok of canonicalMath) tokens.push(symTok)

  // 2b. Direct Greek & math operators
  const mathSymbols = normalized.match(/[α-ωΑ-ΩλμσΣΠ∫∂∇ℝℂℤℕℚ∈∉⊂⊆∪∩∀∃⊥∥⊗⊕≈≠≤≥∞]/g) ?? []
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
  const clean = normalizeTextForAgentUnderstanding(raw)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim()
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
  parentText: string,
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
    parentText,
    tokens,
    tokenFreq: buildFreqMap(tokens),
  }
}

function buildParentWindow(pieces: string[], idx: number): string {
  const prev = idx > 0 ? pieces[idx - 1].slice(-180) : ''
  const curr = pieces[idx] || ''
  const next = idx + 1 < pieces.length ? pieces[idx + 1].slice(0, 180) : ''
  return [prev, curr, next].filter(Boolean).join('\n').slice(0, PARENT_CONTEXT_CHARS)
}

export function buildCourseChunks(params: {
  folderId: string
  documents: DocumentItem[]
  notes: CourseNote[]
  annotationsMap: Record<string, DocumentAnnotation[]>
}): { chunks: RagChunk[]; sourceCount: number } {
  const { folderId, documents, notes, annotationsMap } = params
  // Scope strictly to the active course folder to avoid cross-course leakage
  if (!folderId) return { chunks: [], sourceCount: 0 }
  const courseDocs = documents.filter((d) => d.folderId === folderId)
  const courseNotes = notes.filter((n) => n.folderId === folderId)

  const chunks: RagChunk[] = []
  let sourceCount = 0

  // 1. Documents (extracted per-page text, falling back to rawText if pages yielded no usable text)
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
              buildParentWindow(pieces, idx),
              doc.id,
              p,
            ),
          )
        })
      }
    }
    if (!docHasContent && doc.rawText && doc.rawText.trim().length >= 24) {
      docHasContent = true
      const pieces = splitIntoOverlappingChunks(doc.rawText)
      pieces.slice(0, 200).forEach((piece, idx) => {
        chunks.push(
          makeChunk(
            `doc:${doc.id}:raw:${idx}`,
            'doc',
            doc.title,
            `${doc.title} · 片段 ${idx + 1}`,
            piece,
            buildParentWindow(pieces, idx),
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
          combined.slice(0, PARENT_CONTEXT_CHARS),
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
          buildParentWindow(pieces, idx),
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
  glossary?: GlossaryEntry[]
  activeDocId?: string | null
  topK?: number
}): CourseRagResult {
  const t0 = performance.now()
  const { query, folderId, documents, notes, annotationsMap, glossary, activeDocId, topK = 4 } =
    params

  const expandedQuery = expandBilingualQuery(query, glossary)
  const queryTokens = Array.from(new Set(tokenizeForRag(expandedQuery)))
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
    mode: 'bm25',
  }
}

/**
 * Hybrid Course RAG (Sparse BM25 + Embedded ONNX Dense Semantic Retrieval fused via RRF k=60).
 * Runs seamlessly inside Electron with zero Ollama/Python; falls back to BM25 on web.
 */
export async function retrieveCourseContextHybrid(params: {
  query: string
  folderId: string
  documents: DocumentItem[]
  notes: CourseNote[]
  annotationsMap: Record<string, DocumentAnnotation[]>
  glossary?: GlossaryEntry[]
  activeDocId?: string | null
  topK?: number
}): Promise<CourseRagResult> {
  const t0 = performance.now()
  const { query, folderId, documents, notes, annotationsMap, glossary, activeDocId, topK = 4 } =
    params

  // Always run fast BM25 retrieval first (Top-20 pool for RRF fusion)
  const bm25Pool = retrieveCourseContext({
    query,
    folderId,
    documents,
    notes,
    annotationsMap,
    glossary,
    activeDocId,
    topK: 20,
  })

  const bridge = getDesktopBridge()
  if (!bridge?.ragSearch || !folderId || !query.trim()) {
    return { ...bm25Pool, hits: bm25Pool.hits.slice(0, topK), mode: 'bm25' }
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
      elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
      mode: 'bm25',
    }
  }

  try {
    // Cap chunks sent over IPC to top 400 (prioritizing active doc & recent notes) for instant latency
    const prioritized = [...chunks]
      .sort((a, b) => {
        const aActive = activeDocId && a.docId === activeDocId ? 1 : 0
        const bActive = activeDocId && b.docId === activeDocId ? 1 : 0
        return bActive - aActive
      })
      .slice(0, 400)

    const denseRes = await bridge.ragSearch({
      query,
      chunks: prioritized.map((c) => ({ id: c.id, text: `${c.title}\n${c.text}` })),
      topK: 20,
    })

    if (!denseRes?.ok || !denseRes.available || !denseRes.results?.length) {
      return { ...bm25Pool, hits: bm25Pool.hits.slice(0, topK), mode: 'bm25' }
    }

    // Reciprocal Rank Fusion (RRF, k = 60)
    const RRF_K = 60
    const chunkById = new Map(chunks.map((c) => [c.id, c]))
    const rrfScores = new Map<string, number>()
    const matchedTermsById = new Map<string, string[]>()

    bm25Pool.hits.forEach((h, rank) => {
      const id = h.chunk.id
      rrfScores.set(id, (rrfScores.get(id) ?? 0) + 1 / (RRF_K + rank + 1))
      matchedTermsById.set(id, h.matchedTerms)
    })

    const topDenseScore = denseRes.results[0]?.score ?? 0
    const minDenseFloor = Math.max(0.28, topDenseScore * 0.65)
    denseRes.results.forEach((d, rank) => {
      // Calibrated floor for fine-tuned InfoNCE E5 cosine distribution (median positive ~0.43)
      if (d.score < minDenseFloor) return
      rrfScores.set(d.id, (rrfScores.get(d.id) ?? 0) + 1.15 / (RRF_K + rank + 1))
    })

    const fused: RagHit[] = []
    for (const [id, score] of rrfScores.entries()) {
      const chunk = chunkById.get(id)
      if (!chunk) continue
      const boost =
        (chunk.sourceKind === 'annotation' ? 1.1 : 1.0) *
        (activeDocId && chunk.docId === activeDocId ? 1.08 : 1.0)
      fused.push({
        chunk,
        score: score * boost,
        matchedTerms: matchedTermsById.get(id) ?? [],
      })
    }
    fused.sort((a, b) => b.score - a.score)

    // Diversity Rerank (max 1 per exact page, max 2 per document/note)
    const selected: RagHit[] = []
    const seenPageKey = new Set<string>()
    const docCounts = new Map<string, number>()
    for (const hit of fused) {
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
      totalChunksSearched: chunks.length,
      totalSourcesIndexed: sourceCount,
      elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
      mode: 'hybrid',
    }
  } catch {
    return { ...bm25Pool, hits: bm25Pool.hits.slice(0, topK), mode: 'bm25' }
  }
}

export function formatRagPromptContext(result: CourseRagResult): string {
  if (result.hits.length === 0) return ''
  // Small-to-Big: retrieve on sharp child chunks, feed expanded parent window to the LLM
  const blocks = result.hits.map(
    (h, i) => `[${i + 1}] 出处：${h.chunk.citationLabel}\n${h.chunk.parentText.slice(0, 680)}`,
  )
  return (
    '【从当前课程本地资料检索到的相关原文（回答时优先依据这些内容，并在关键处用 [出处] 标注来源，勿编造原文）】\n' +
    blocks.join('\n\n')
  )
}
