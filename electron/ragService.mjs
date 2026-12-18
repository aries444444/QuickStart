import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const IDLE_UNLOAD_MS = 60_000
const MAX_SEQ_LEN = 256
const MAX_CACHE_ENTRIES = 6000
const EMBED_BATCH_SIZE = 16

const BOS_ID = 0 // <s>
const PAD_ID = 1 // <pad>
const EOS_ID = 2 // </s>
const UNK_ID = 3 // <unk>

/**
 * Pure-JS SentencePiece Unigram Viterbi tokenizer reading HuggingFace tokenizer.json directly.
 * Zero native tokenizer binaries, exact XLM-RoBERTa / multilingual-e5 piece IDs.
 */
class UnigramTokenizer {
  constructor(tokenizerJsonPath) {
    const raw = JSON.parse(fs.readFileSync(tokenizerJsonPath, 'utf8'))
    const vocabList = raw?.model?.vocab
    if (!Array.isArray(vocabList) || vocabList.length === 0) {
      throw new Error('Invalid tokenizer.json: missing model.vocab')
    }
    this.unkId = typeof raw?.model?.unk_id === 'number' ? raw.model.unk_id : UNK_ID
    this.vocab = new Map()
    this.maxPieceLen = 1
    let minScore = 0
    for (let i = 0; i < vocabList.length; i++) {
      const entry = vocabList[i]
      if (!Array.isArray(entry) || typeof entry[0] !== 'string') continue
      const piece = entry[0]
      const score = typeof entry[1] === 'number' ? entry[1] : -10
      // Skip special control tokens from Viterbi matching
      if (i <= 3) continue
      this.vocab.set(piece, { id: i, score })
      const cpLen = Array.from(piece).length
      if (cpLen > this.maxPieceLen) this.maxPieceLen = cpLen
      if (score < minScore) minScore = score
    }
    this.unkPenalty = minScore - 10.0
  }

  normalize(text) {
    // NFKC + whitespace collapse + Metaspace replacement ('▁') matching multilingual-e5-small
    const cleaned = String(text || '')
      .normalize('NFKC')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/ {2,}/g, ' ')
      .trim()
    if (!cleaned) return ''
    return `\u2581${cleaned.replace(/ /g, '\u2581')}`
  }

  encode(text, maxLen = MAX_SEQ_LEN) {
    const norm = this.normalize(text)
    if (!norm) return [BOS_ID, EOS_ID]

    const chars = Array.from(norm)
    const n = chars.length
    const bestScore = new Float64Array(n + 1)
    bestScore.fill(-Infinity)
    bestScore[0] = 0
    const backPtr = new Int32Array(n + 1)
    const backId = new Int32Array(n + 1)
    backId.fill(this.unkId)

    for (let i = 0; i < n; i++) {
      const base = bestScore[i]
      if (base === -Infinity) continue
      let sub = ''
      let matchedAny = false
      const maxJ = Math.min(n, i + this.maxPieceLen)
      for (let j = i + 1; j <= maxJ; j++) {
        sub += chars[j - 1]
        const hit = this.vocab.get(sub)
        if (hit) {
          matchedAny = true
          const cand = base + hit.score
          if (cand > bestScore[j]) {
            bestScore[j] = cand
            backPtr[j] = i
            backId[j] = hit.id
          }
        }
      }
      if (!matchedAny) {
        const cand = base + this.unkPenalty
        if (cand > bestScore[i + 1]) {
          bestScore[i + 1] = cand
          backPtr[i + 1] = i
          backId[i + 1] = this.unkId
        }
      }
    }

    const revIds = []
    let pos = n
    while (pos > 0) {
      revIds.push(backId[pos])
      pos = backPtr[pos]
    }
    revIds.reverse()

    // Collapse consecutive UNK tokens just like SentencePiece
    const ids = [BOS_ID]
    const limit = Math.max(2, maxLen - 1)
    for (const id of revIds) {
      if (ids.length >= limit) break
      if (id === this.unkId && ids[ids.length - 1] === this.unkId) continue
      ids.push(id)
    }
    ids.push(EOS_ID)
    return ids
  }
}

export class LocalOnnxRagService {
  constructor({ userDataDir, appDir, resourcesPath, log = () => {} }) {
    this.userDataDir = userDataDir
    this.appDir = appDir
    this.resourcesPath = resourcesPath || ''
    this.log = log

    this.ort = null
    this.session = null
    this.tokenizer = null
    this.modelDir = null
    this.modelTag = 'e5-v1'
    this.inputNames = []
    this.outputName = ''
    this.loadingPromise = null
    this.unloadPromise = null
    this.activeRequests = 0
    this.idleTimer = null

    this.cacheFile = path.join(this.userDataDir, 'rag-embeddings-v1.json')
    this.cacheLoaded = false
    this.cache = new Map() // hash -> Float32Array
    this.cacheDirty = false
    this.saveTimer = null
  }

  resolveModelDir() {
    const candidates = [
      path.join(this.userDataDir, 'models', 'rag-encoder'),
      this.resourcesPath ? path.join(this.resourcesPath, 'models', 'rag-encoder') : '',
      path.resolve(this.appDir, 'models', 'rag-encoder'),
    ].filter(Boolean)

    for (const dir of candidates) {
      const onnxPath = path.join(dir, 'model_int8.onnx')
      const tokPath = path.join(dir, 'tokenizer.json')
      if (fs.existsSync(onnxPath) && fs.existsSync(tokPath)) {
        return dir
      }
    }
    return null
  }

  getStatus() {
    const dir = this.modelDir || this.resolveModelDir()
    return {
      available: Boolean(dir),
      loaded: Boolean(this.session),
      cachedVectors: this.cache.size,
    }
  }

  loadCacheIfNeeded() {
    if (this.cacheLoaded) return
    this.cacheLoaded = true
    try {
      if (!fs.existsSync(this.cacheFile)) return
      const parsed = JSON.parse(fs.readFileSync(this.cacheFile, 'utf8'))
      if (parsed?.entries && typeof parsed.entries === 'object') {
        for (const [k, b64] of Object.entries(parsed.entries)) {
          if (typeof b64 !== 'string') continue
          const buf = Buffer.from(b64, 'base64')
          if (buf.byteLength % 4 !== 0) continue
          const arr = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4)
          this.cache.set(k, new Float32Array(arr))
        }
      }
    } catch (err) {
      this.log(`RAG cache load skipped: ${err?.message || err}`)
    }
  }

  scheduleCacheFlush() {
    this.cacheDirty = true
    if (this.saveTimer) clearTimeout(this.saveTimer)
    this.saveTimer = setTimeout(() => {
      this.flushCacheNow()
    }, 1500)
  }

  flushCacheNow() {
    if (!this.cacheDirty) return
    this.cacheDirty = false
    try {
      fs.mkdirSync(path.dirname(this.cacheFile), { recursive: true })
      // Keep most recent entries within cap
      while (this.cache.size > MAX_CACHE_ENTRIES) {
        const oldestKey = this.cache.keys().next().value
        if (oldestKey === undefined) break
        this.cache.delete(oldestKey)
      }
      const entries = {}
      for (const [k, vec] of this.cache.entries()) {
        entries[k] = Buffer.from(vec.buffer, vec.byteOffset, vec.byteLength).toString('base64')
      }
      const tmp = `${this.cacheFile}.tmp`
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, modelTag: this.modelTag, entries }), 'utf8')
      fs.renameSync(tmp, this.cacheFile)
    } catch (err) {
      this.log(`RAG cache save skipped: ${err?.message || err}`)
    }
  }

  clearIdleTimer() {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
  }

  resetIdleTimer() {
    this.clearIdleTimer()
    if (this.activeRequests > 0) return
    this.idleTimer = setTimeout(() => {
      void this.unload()
    }, IDLE_UNLOAD_MS)
  }

  async unload() {
    if (this.activeRequests > 0) return
    this.clearIdleTimer()
    this.flushCacheNow()
    if (this.unloadPromise) return this.unloadPromise
    const sess = this.session
    if (!sess) {
      this.tokenizer = null
      return
    }
    // Detach references immediately so concurrent callers wait on unloadPromise then reload cleanly
    this.session = null
    this.tokenizer = null
    this.unloadPromise = (async () => {
      try {
        await sess.release()
      } catch {
        // Ignore release errors
      }
      this.log('RAG ONNX session unloaded (idle sleep)')
    })().finally(() => {
      this.unloadPromise = null
    })
    return this.unloadPromise
  }

  async ensureLoaded() {
    if (this.unloadPromise) {
      await this.unloadPromise
    }
    if (this.session && this.tokenizer) {
      this.clearIdleTimer()
      return true
    }
    if (this.loadingPromise) return this.loadingPromise

    this.loadingPromise = (async () => {
      const dir = this.resolveModelDir()
      if (!dir) return false

      const onnxPath = path.join(dir, 'model_int8.onnx')
      const tokPath = path.join(dir, 'tokenizer.json')
      const metaPath = path.join(dir, 'rag_model_meta.json')

      if (fs.existsSync(metaPath)) {
        try {
          const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
          if (meta?.version) this.modelTag = String(meta.version)
        } catch {
          // Use default tag
        }
      }

      if (!this.ort) {
        this.ort = await import('onnxruntime-node')
      }

      const t0 = Date.now()
      this.tokenizer = new UnigramTokenizer(tokPath)
      this.session = await this.ort.InferenceSession.create(onnxPath, {
        executionProviders: ['cpu'],
        graphOptimizationLevel: 'all',
        intraOpNumThreads: Math.min(4, Math.max(1, Math.floor((process.env.NUMBER_OF_PROCESSORS || 4) / 2))),
      })
      this.modelDir = dir
      this.inputNames = [...this.session.inputNames]
      this.outputName = this.session.outputNames[0]
      this.loadCacheIfNeeded()
      this.log(`RAG ONNX ready in ${Date.now() - t0}ms (${this.inputNames.join(', ')})`)
      return true
    })().finally(() => {
      this.loadingPromise = null
    })

    return this.loadingPromise
  }

  hashText(prefixedText) {
    return crypto
      .createHash('sha1')
      .update(`${this.modelTag}::${prefixedText}`)
      .digest('hex')
      .slice(0, 20)
  }

  async embedBatch(prefixedTexts) {
    if (!prefixedTexts.length) return []
    const encoded = prefixedTexts.map((t) => this.tokenizer.encode(t, MAX_SEQ_LEN))
    const batchSize = encoded.length
    let seqLen = 0
    for (const seq of encoded) {
      if (seq.length > seqLen) seqLen = seq.length
    }

    const inputIds = new BigInt64Array(batchSize * seqLen)
    const attentionMask = new BigInt64Array(batchSize * seqLen)
    const tokenTypeIds = new BigInt64Array(batchSize * seqLen)

    inputIds.fill(BigInt(PAD_ID))
    for (let b = 0; b < batchSize; b++) {
      const seq = encoded[b]
      const offset = b * seqLen
      for (let i = 0; i < seq.length; i++) {
        inputIds[offset + i] = BigInt(seq[i])
        attentionMask[offset + i] = 1n
      }
    }

    const feeds = {
      input_ids: new this.ort.Tensor('int64', inputIds, [batchSize, seqLen]),
      attention_mask: new this.ort.Tensor('int64', attentionMask, [batchSize, seqLen]),
    }
    if (this.inputNames.includes('token_type_ids')) {
      feeds.token_type_ids = new this.ort.Tensor('int64', tokenTypeIds, [batchSize, seqLen])
    }

    const outputs = await this.session.run(feeds)
    const outTensor = outputs[this.outputName]
    const dims = outTensor.dims
    const data = outTensor.data

    // Handle either pre-pooled [B, D] output or sequence [B, L, D] output
    const vectors = []
    if (dims.length === 2) {
      const hidden = dims[1]
      for (let b = 0; b < batchSize; b++) {
        const vec = new Float32Array(hidden)
        const base = b * hidden
        let normSq = 0
        for (let d = 0; d < hidden; d++) {
          const v = data[base + d]
          vec[d] = v
          normSq += v * v
        }
        const inv = 1 / Math.max(Math.sqrt(normSq), 1e-12)
        for (let d = 0; d < hidden; d++) vec[d] *= inv
        vectors.push(vec)
      }
      return vectors
    }

    // Standard [B, L, D] mean pooling over attention_mask + L2 norm
    const hidden = dims[2]
    for (let b = 0; b < batchSize; b++) {
      const vec = new Float32Array(hidden)
      const seq = encoded[b]
      const validLen = Math.max(1, seq.length)
      for (let i = 0; i < validLen; i++) {
        const base = (b * seqLen + i) * hidden
        for (let d = 0; d < hidden; d++) {
          vec[d] += data[base + d]
        }
      }
      let normSq = 0
      const invLen = 1 / validLen
      for (let d = 0; d < hidden; d++) {
        vec[d] *= invLen
        normSq += vec[d] * vec[d]
      }
      const invNorm = 1 / Math.max(Math.sqrt(normSq), 1e-12)
      for (let d = 0; d < hidden; d++) vec[d] *= invNorm
      vectors.push(vec)
    }
    return vectors
  }

  /**
   * Dense semantic retrieval over course chunks with automatic SHA-1 caching and idle auto-sleep.
   * @param {{ query: string, chunks: Array<{ id: string, text: string }>, topK?: number }} payload
   */
  async search(payload) {
    const t0 = Date.now()
    const query = String(payload?.query || '').trim().slice(0, 1000)
    const rawChunks = Array.isArray(payload?.chunks) ? payload.chunks : []
    const chunks = rawChunks.slice(0, 500)
    const topK = Math.max(1, Math.min(50, Number(payload?.topK) || 12))

    if (!query || chunks.length === 0) {
      return { ok: true, available: false, results: [], elapsedMs: 0 }
    }

    this.activeRequests += 1
    this.clearIdleTimer()
    try {
      const ready = await this.ensureLoaded()
      if (!ready) {
        return { ok: false, available: false, results: [], elapsedMs: Date.now() - t0 }
      }

      // 1. Check embedding cache for all chunks; collect missing ones
      const missingItems = []
      const chunkVectors = new Array(chunks.length)
      let cachedCount = 0

      for (let i = 0; i < chunks.length; i++) {
        const c = chunks[i]
        const prefixed = `passage: ${String(c.text || '').slice(0, 1200)}`
        const h = this.hashText(prefixed)
        const hit = this.cache.get(h)
        if (hit) {
          chunkVectors[i] = hit
          cachedCount += 1
        } else {
          missingItems.push({ index: i, hash: h, prefixed })
        }
      }

      // 2. Embed missing chunks in small batches
      for (let start = 0; start < missingItems.length; start += EMBED_BATCH_SIZE) {
        const slice = missingItems.slice(start, start + EMBED_BATCH_SIZE)
        const vecs = await this.embedBatch(slice.map((s) => s.prefixed))
        for (let j = 0; j < slice.length; j++) {
          const item = slice[j]
          chunkVectors[item.index] = vecs[j]
          this.cache.set(item.hash, vecs[j])
        }
      }
      if (missingItems.length > 0) {
        this.scheduleCacheFlush()
      }

      // 3. Embed query
      const [queryVec] = await this.embedBatch([`query: ${query.slice(0, 600)}`])

      // 4. Cosine similarity (dot product of L2-normalized vectors)
      const scored = []
      for (let i = 0; i < chunks.length; i++) {
        const cv = chunkVectors[i]
        if (!cv || cv.length !== queryVec.length) continue
        let dot = 0
        for (let d = 0; d < queryVec.length; d++) {
          dot += queryVec[d] * cv[d]
        }
        scored.push({ id: chunks[i].id, score: dot })
      }

      scored.sort((a, b) => b.score - a.score)

      return {
        ok: true,
        available: true,
        results: scored.slice(0, topK),
        cachedCount,
        embeddedCount: missingItems.length,
        elapsedMs: Date.now() - t0,
      }
    } finally {
      this.activeRequests = Math.max(0, this.activeRequests - 1)
      if (this.activeRequests === 0 && this.session) {
        this.resetIdleTimer()
      }
    }
  }
}
