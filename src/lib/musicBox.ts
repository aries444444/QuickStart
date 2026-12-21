/**
 * Local-First Study Music Box Engine for QuickStart.
 *
 * 1) Zero-dependency Web Audio API ambient soundscape synthesizer:
 *    rain, brown noise, pink noise, ocean waves, and soft white noise (100% offline,
 *    click-free smooth gain ramps, seamless continuous playback).
 * 2) Local audio track library persisted in IndexedDB (`quickstart_music_box_v1`) so
 *    user-uploaded `.mp3`, `.wav`, `.flac`, `.m4a`, `.ogg`, `.aac` files stay available
 *    across app restarts and keep playing across views.
 */

export type AmbientPresetId = 'rain' | 'brown' | 'pink' | 'ocean' | 'white'

export interface AmbientPreset {
  id: AmbientPresetId
  label: string
}

export const AMBIENT_PRESETS: AmbientPreset[] = [
  { id: 'rain', label: '雨声' },
  { id: 'brown', label: '棕噪音' },
  { id: 'pink', label: '粉红噪音' },
  { id: 'ocean', label: '海浪' },
  { id: 'white', label: '白噪音' },
]

export interface LocalAudioTrack {
  id: string
  title: string
  fileName: string
  mimeType: string
  sizeBytes: number
  durationSec?: number
  addedAt: string
}

export type MusicLoopMode = 'order' | 'list' | 'single'

export interface MusicBoxState {
  ambientId: AmbientPresetId | null
  ambientPlaying: boolean
  ambientVolume: number
  tracks: LocalAudioTrack[]
  activeTrackId: string | null
  trackPlaying: boolean
  trackVolume: number
  trackCurrentTime: number
  trackDuration: number
  loopMode: MusicLoopMode
  /** Most recently played item keys: 'ambient:<id>' or 'track:<id>' */
  recentKeys: string[]
  /** Currently focused playback item key: 'ambient:<id>' or 'track:<id>' */
  activeItemKey: string | null
}

const PREFS_KEY = 'qs_music_box_prefs_v1'
const DB_NAME = 'quickstart_music_box_v1'
const DB_VERSION = 1
const STORE_META = 'tracks_meta'
const STORE_BLOBS = 'tracks_blobs'

function openMusicDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function dbSaveTrack(meta: LocalAudioTrack, file: File): Promise<void> {
  const db = await openMusicDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite')
      tx.objectStore(STORE_META).put(meta)
      tx.objectStore(STORE_BLOBS).put(file, meta.id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

async function dbDeleteTrack(trackId: string): Promise<void> {
  const db = await openMusicDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite')
      tx.objectStore(STORE_META).delete(trackId)
      tx.objectStore(STORE_BLOBS).delete(trackId)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

async function dbLoadAllTracks(): Promise<LocalAudioTrack[]> {
  const db = await openMusicDb()
  try {
    return await new Promise<LocalAudioTrack[]>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly')
      const req = tx.objectStore(STORE_META).getAll()
      req.onsuccess = () => {
        const list = ((req.result as LocalAudioTrack[]) ?? []).sort((a, b) =>
          a.addedAt.localeCompare(b.addedAt),
        )
        resolve(list)
      }
      req.onerror = () => reject(req.error)
    })
  } finally {
    db.close()
  }
}

async function dbLoadTrackBlob(trackId: string): Promise<Blob | null> {
  const db = await openMusicDb()
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly')
      const req = tx.objectStore(STORE_BLOBS).get(trackId)
      req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null)
      req.onerror = () => reject(req.error)
    })
  } finally {
    db.close()
  }
}

function loadPrefs(): {
  ambientVolume: number
  trackVolume: number
  loopMode: MusicLoopMode
  recentKeys: string[]
} {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return { ambientVolume: 0.45, trackVolume: 0.65, loopMode: 'list', recentKeys: [] }
    const p = JSON.parse(raw) as Partial<{
      ambientVolume: number
      trackVolume: number
      loopMode: MusicLoopMode
      recentKeys: string[]
    }>
    const loopMode: MusicLoopMode =
      p.loopMode === 'single' || p.loopMode === 'order' || p.loopMode === 'list'
        ? p.loopMode
        : 'list'
    const recentKeys = Array.isArray(p.recentKeys)
      ? p.recentKeys.filter((k): k is string => typeof k === 'string').slice(0, 30)
      : []
    return {
      ambientVolume:
        typeof p.ambientVolume === 'number' ? Math.max(0, Math.min(1, p.ambientVolume)) : 0.45,
      trackVolume:
        typeof p.trackVolume === 'number' ? Math.max(0, Math.min(1, p.trackVolume)) : 0.65,
      loopMode,
      recentKeys,
    }
  } catch {
    return { ambientVolume: 0.45, trackVolume: 0.65, loopMode: 'list', recentKeys: [] }
  }
}

function savePrefs(prefs: {
  ambientVolume: number
  trackVolume: number
  loopMode: MusicLoopMode
  recentKeys: string[]
}): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore storage quota errors
  }
}

/** Build a seamless stereo AudioBuffer of pink, brown, or white noise */
function createNoiseBuffer(
  ctx: AudioContext,
  kind: 'white' | 'pink' | 'brown',
  durationSec = 8,
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec)
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate)

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch)
    if (kind === 'white') {
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.45
      }
    } else if (kind === 'pink') {
      // Paul Kellet's refined pink noise filter
      let b0 = 0
      let b1 = 0
      let b2 = 0
      let b3 = 0
      let b4 = 0
      let b5 = 0
      let b6 = 0
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1
        b0 = 0.99886 * b0 + white * 0.0555179
        b1 = 0.99332 * b1 + white * 0.0750759
        b2 = 0.969 * b2 + white * 0.153852
        b3 = 0.8665 * b3 + white * 0.3104856
        b4 = 0.55 * b4 + white * 0.5329522
        b5 = -0.7616 * b5 - white * 0.016898
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06
        b6 = white * 0.115926
      }
    } else {
      // Warm Brownian noise with gentle DC leak
      let last = 0
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1
        last = (last + 0.02 * white) / 1.02
        data[i] = Math.max(-1, Math.min(1, last * 2.8))
      }
    }

    // Short crossfade at loop boundary so buffer loops with zero audible seam
    const fadeSamples = Math.min(2048, Math.floor(length / 10))
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples
      data[i] = data[i] * t + data[length - fadeSamples + i] * (1 - t)
    }
  }
  return buffer
}

class MusicBoxController {
  private listeners = new Set<() => void>()
  private state: MusicBoxState
  private loadedFromDb = false

  // Web Audio ambient graph
  private audioCtx: AudioContext | null = null
  private ambientGain: GainNode | null = null
  private ambientNodes: AudioNode[] = []
  private ambientSources: AudioScheduledSourceNode[] = []
  private rainDropTimer: number | null = null

  // Local audio file playback
  private audioEl: HTMLAudioElement | null = null
  private currentObjectUrl: string | null = null

  constructor() {
    const prefs = loadPrefs()
    this.state = {
      ambientId: null,
      ambientPlaying: false,
      ambientVolume: prefs.ambientVolume,
      tracks: [],
      activeTrackId: null,
      trackPlaying: false,
      trackVolume: prefs.trackVolume,
      trackCurrentTime: 0,
      trackDuration: 0,
      loopMode: prefs.loopMode,
      recentKeys: prefs.recentKeys,
      activeItemKey: prefs.recentKeys[0] ?? null,
    }
  }

  private persistPrefs(): void {
    savePrefs({
      ambientVolume: this.state.ambientVolume,
      trackVolume: this.state.trackVolume,
      loopMode: this.state.loopMode,
      recentKeys: this.state.recentKeys,
    })
  }

  private recordRecent(key: string): string[] {
    return [key, ...this.state.recentKeys.filter((k) => k !== key)].slice(0, 30)
  }

  getState(): MusicBoxState {
    return this.state
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    if (!this.loadedFromDb) {
      void this.initTracks()
    }
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(): void {
    this.state = { ...this.state }
    for (const fn of this.listeners) fn()
  }

  async initTracks(): Promise<void> {
    if (this.loadedFromDb) return
    this.loadedFromDb = true
    try {
      const tracks = await dbLoadAllTracks()
      this.state = { ...this.state, tracks }
      this.emit()
    } catch {
      // Ignore IndexedDB unavailability
    }
  }

  private ensureAudioContext(): AudioContext {
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.audioCtx = new Ctx()
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume()
    }
    return this.audioCtx
  }

  private teardownAmbientGraph(): void {
    if (this.rainDropTimer !== null) {
      window.clearInterval(this.rainDropTimer)
      this.rainDropTimer = null
    }
    for (const src of this.ambientSources) {
      try {
        src.stop()
      } catch {
        // Ignore already stopped
      }
      try {
        src.disconnect()
      } catch {
        // Ignore
      }
    }
    for (const node of this.ambientNodes) {
      try {
        node.disconnect()
      } catch {
        // Ignore
      }
    }
    this.ambientSources = []
    this.ambientNodes = []
    this.ambientGain = null
  }

  private startAmbientGraph(presetId: AmbientPresetId): void {
    this.teardownAmbientGraph()
    const ctx = this.ensureAudioContext()
    const masterGain = ctx.createGain()
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime)
    masterGain.gain.linearRampToValueAtTime(this.state.ambientVolume * 0.7, ctx.currentTime + 0.35)
    masterGain.connect(ctx.destination)
    this.ambientGain = masterGain
    this.ambientNodes.push(masterGain)

    if (presetId === 'white') {
      const src = ctx.createBufferSource()
      src.buffer = createNoiseBuffer(ctx, 'white', 8)
      src.loop = true
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 3400
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 140
      src.connect(hp)
      hp.connect(lp)
      lp.connect(masterGain)
      src.start()
      this.ambientSources.push(src)
      this.ambientNodes.push(hp, lp)
    } else if (presetId === 'pink') {
      const src = ctx.createBufferSource()
      src.buffer = createNoiseBuffer(ctx, 'pink', 10)
      src.loop = true
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 2400
      src.connect(lp)
      lp.connect(masterGain)
      src.start()
      this.ambientSources.push(src)
      this.ambientNodes.push(lp)
    } else if (presetId === 'brown') {
      const src = ctx.createBufferSource()
      src.buffer = createNoiseBuffer(ctx, 'brown', 10)
      src.loop = true
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 460
      src.connect(lp)
      lp.connect(masterGain)
      src.start()
      this.ambientSources.push(src)
      this.ambientNodes.push(lp)
    } else if (presetId === 'ocean') {
      const src = ctx.createBufferSource()
      src.buffer = createNoiseBuffer(ctx, 'pink', 12)
      src.loop = true

      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 520
      lp.Q.value = 0.7

      const waveGain = ctx.createGain()
      waveGain.gain.value = 0.65

      // Slow organic surf breathing (~9 second cycle)
      const lfo = ctx.createOscillator()
      lfo.type = 'sine'
      lfo.frequency.value = 0.11
      const lfoGain = ctx.createGain()
      lfoGain.gain.value = 0.32
      lfo.connect(lfoGain)
      lfoGain.connect(waveGain.gain)

      const freqLfoGain = ctx.createGain()
      freqLfoGain.gain.value = 320
      lfo.connect(freqLfoGain)
      freqLfoGain.connect(lp.frequency)

      src.connect(lp)
      lp.connect(waveGain)
      waveGain.connect(masterGain)
      src.start()
      lfo.start()
      this.ambientSources.push(src, lfo)
      this.ambientNodes.push(lp, waveGain, lfoGain, freqLfoGain)
    } else if (presetId === 'rain') {
      // Layer 1: Warm steady rain wash
      const wash = ctx.createBufferSource()
      wash.buffer = createNoiseBuffer(ctx, 'pink', 10)
      wash.loop = true
      const washBp = ctx.createBiquadFilter()
      washBp.type = 'bandpass'
      washBp.frequency.value = 1250
      washBp.Q.value = 0.55
      const washGain = ctx.createGain()
      washGain.gain.value = 0.85
      wash.connect(washBp)
      washBp.connect(washGain)
      washGain.connect(masterGain)
      wash.start()

      // Layer 2: Soft low-frequency ambient drizzle warmth
      const base = ctx.createBufferSource()
      base.buffer = createNoiseBuffer(ctx, 'brown', 10)
      base.loop = true
      const baseLp = ctx.createBiquadFilter()
      baseLp.type = 'lowpass'
      baseLp.frequency.value = 360
      const baseGain = ctx.createGain()
      baseGain.gain.value = 0.42
      base.connect(baseLp)
      baseLp.connect(baseGain)
      baseGain.connect(masterGain)
      base.start()

      this.ambientSources.push(wash, base)
      this.ambientNodes.push(washBp, washGain, baseLp, baseGain)

      // Subtle random raindrop patter transients
      this.rainDropTimer = window.setInterval(() => {
        if (!this.audioCtx || !this.ambientGain || !this.state.ambientPlaying) return
        if (Math.random() > 0.55) return
        const now = this.audioCtx.currentTime
        const osc = this.audioCtx.createOscillator()
        const dropGain = this.audioCtx.createGain()
        osc.type = 'sine'
        const startFreq = 900 + Math.random() * 1400
        osc.frequency.setValueAtTime(startFreq, now)
        osc.frequency.exponentialRampToValueAtTime(startFreq * 0.45, now + 0.045)
        dropGain.gain.setValueAtTime(0.0001, now)
        dropGain.gain.linearRampToValueAtTime(0.025 + Math.random() * 0.02, now + 0.006)
        dropGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05)
        osc.connect(dropGain)
        dropGain.connect(this.ambientGain)
        osc.start(now)
        osc.stop(now + 0.055)
      }, 140)
    }
  }

  toggleAmbient(presetId: AmbientPresetId): void {
    if (this.state.ambientId === presetId && this.state.ambientPlaying) {
      this.stopAmbient()
      return
    }
    if (this.state.trackPlaying && this.audioEl) {
      this.audioEl.pause()
    }
    const key = `ambient:${presetId}`
    const recentKeys = this.recordRecent(key)
    this.state = {
      ...this.state,
      ambientId: presetId,
      ambientPlaying: true,
      trackPlaying: false,
      activeItemKey: key,
      recentKeys,
    }
    this.persistPrefs()
    this.startAmbientGraph(presetId)
    this.emit()
  }

  stopAmbient(): void {
    if (this.ambientGain && this.audioCtx) {
      const now = this.audioCtx.currentTime
      try {
        this.ambientGain.gain.cancelScheduledValues(now)
        this.ambientGain.gain.linearRampToValueAtTime(0.0001, now + 0.15)
      } catch {
        // Ignore
      }
      window.setTimeout(() => {
        if (!this.state.ambientPlaying) this.teardownAmbientGraph()
      }, 170)
    } else {
      this.teardownAmbientGraph()
    }
    this.state = { ...this.state, ambientPlaying: false }
    this.emit()
  }

  setAmbientVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol))
    this.state = { ...this.state, ambientVolume: clamped }
    if (this.ambientGain && this.audioCtx && this.state.ambientPlaying) {
      this.ambientGain.gain.setTargetAtTime(clamped * 0.7, this.audioCtx.currentTime, 0.04)
    }
    this.persistPrefs()
    this.emit()
  }

  // --- Local Uploaded Music ---

  private ensureAudioElement(): HTMLAudioElement {
    if (!this.audioEl) {
      const el = new Audio()
      el.preload = 'metadata'
      el.volume = this.state.trackVolume
      el.addEventListener('timeupdate', () => {
        this.state = {
          ...this.state,
          trackCurrentTime: el.currentTime || 0,
          trackDuration: Number.isFinite(el.duration) ? el.duration : this.state.trackDuration,
        }
        this.emit()
      })
      el.addEventListener('loadedmetadata', () => {
        this.state = {
          ...this.state,
          trackDuration: Number.isFinite(el.duration) ? el.duration : 0,
        }
        this.emit()
      })
      el.addEventListener('ended', () => {
        if (this.state.loopMode === 'single') {
          el.currentTime = 0
          void el.play().catch(() => undefined)
        } else if (this.state.loopMode === 'order') {
          const list = this.state.tracks
          const idx = list.findIndex((t) => t.id === this.state.activeTrackId)
          if (idx >= 0 && idx < list.length - 1) {
            void this.playTrack(list[idx + 1].id)
          } else {
            this.state = { ...this.state, trackPlaying: false }
            this.emit()
          }
        } else {
          void this.playNextTrack()
        }
      })
      el.addEventListener('pause', () => {
        if (this.state.trackPlaying) {
          this.state = { ...this.state, trackPlaying: false }
          this.emit()
        }
      })
      el.addEventListener('play', () => {
        if (!this.state.trackPlaying) {
          this.state = { ...this.state, trackPlaying: true }
          this.emit()
        }
      })
      this.audioEl = el
    }
    return this.audioEl
  }

  async addLocalTracks(files: FileList | File[]): Promise<LocalAudioTrack[]> {
    const list = Array.from(files).filter(
      (f) => f.type.startsWith('audio/') || /\.(mp3|wav|flac|m4a|ogg|aac|opus|webm)$/i.test(f.name),
    )
    if (list.length === 0) return []

    const added: LocalAudioTrack[] = []
    for (const file of list) {
      const id = `track-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const title = file.name.replace(/\.[^.]+$/, '')
      const meta: LocalAudioTrack = {
        id,
        title,
        fileName: file.name,
        mimeType: file.type || 'audio/mpeg',
        sizeBytes: file.size,
        addedAt: new Date().toISOString(),
      }
      await dbSaveTrack(meta, file)
      added.push(meta)
    }

    this.state = {
      ...this.state,
      tracks: [...this.state.tracks, ...added],
    }
    this.emit()
    return added
  }

  async removeTrack(trackId: string): Promise<void> {
    await dbDeleteTrack(trackId)
    const remaining = this.state.tracks.filter((t) => t.id !== trackId)
    const key = `track:${trackId}`
    const recentKeys = this.state.recentKeys.filter((k) => k !== key)
    if (this.state.activeTrackId === trackId) {
      this.stopTrack()
      this.state = {
        ...this.state,
        tracks: remaining,
        activeTrackId: null,
        activeItemKey: this.state.activeItemKey === key ? null : this.state.activeItemKey,
        recentKeys,
        trackCurrentTime: 0,
        trackDuration: 0,
      }
    } else {
      this.state = {
        ...this.state,
        tracks: remaining,
        activeItemKey: this.state.activeItemKey === key ? null : this.state.activeItemKey,
        recentKeys,
      }
    }
    this.persistPrefs()
    this.emit()
  }

  async playTrack(trackId: string): Promise<void> {
    const el = this.ensureAudioElement()
    const key = `track:${trackId}`
    if (this.state.activeTrackId === trackId && el.src) {
      if (this.state.trackPlaying) {
        el.pause()
      } else {
        if (this.state.ambientPlaying) this.stopAmbient()
        const recentKeys = this.recordRecent(key)
        this.state = { ...this.state, activeItemKey: key, recentKeys }
        this.persistPrefs()
        this.emit()
        await el.play().catch(() => undefined)
      }
      return
    }

    const blob = await dbLoadTrackBlob(trackId)
    if (!blob) return

    if (this.state.ambientPlaying) this.stopAmbient()

    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl)
      this.currentObjectUrl = null
    }
    const url = URL.createObjectURL(blob)
    this.currentObjectUrl = url
    el.src = url
    el.volume = this.state.trackVolume
    const recentKeys = this.recordRecent(key)
    this.state = {
      ...this.state,
      activeTrackId: trackId,
      activeItemKey: key,
      recentKeys,
      trackCurrentTime: 0,
      trackDuration: 0,
    }
    this.persistPrefs()
    this.emit()
    await el.play().catch(() => undefined)
  }

  toggleTrackPlayback(): void {
    if (!this.state.activeTrackId) {
      if (this.state.tracks[0]) {
        void this.playTrack(this.state.tracks[0].id)
      }
      return
    }
    const el = this.ensureAudioElement()
    if (this.state.trackPlaying) {
      el.pause()
    } else if (el.src) {
      void el.play().catch(() => undefined)
    } else {
      void this.playTrack(this.state.activeTrackId)
    }
  }

  stopTrack(): void {
    if (this.audioEl) {
      this.audioEl.pause()
      this.audioEl.removeAttribute('src')
      this.audioEl.load()
    }
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl)
      this.currentObjectUrl = null
    }
    this.state = { ...this.state, trackPlaying: false }
    this.emit()
  }

  async playNextTrack(): Promise<void> {
    const list = this.state.tracks
    if (list.length === 0) return
    const idx = list.findIndex((t) => t.id === this.state.activeTrackId)
    const next = list[(idx + 1 + list.length) % list.length]
    if (next) await this.playTrack(next.id)
  }

  async playPrevTrack(): Promise<void> {
    const list = this.state.tracks
    if (list.length === 0) return
    const idx = list.findIndex((t) => t.id === this.state.activeTrackId)
    const prev = list[(idx - 1 + list.length) % list.length]
    if (prev) await this.playTrack(prev.id)
  }

  seekTrack(seconds: number): void {
    if (!this.audioEl || !Number.isFinite(seconds)) return
    this.audioEl.currentTime = Math.max(0, Math.min(this.state.trackDuration || 0, seconds))
    this.state = { ...this.state, trackCurrentTime: this.audioEl.currentTime }
    this.emit()
  }

  setTrackVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol))
    this.state = { ...this.state, trackVolume: clamped }
    if (this.audioEl) this.audioEl.volume = clamped
    this.persistPrefs()
    this.emit()
  }

  toggleLoopMode(): void {
    const order: MusicLoopMode[] = ['order', 'list', 'single']
    const idx = order.indexOf(this.state.loopMode)
    const next = order[(idx + 1) % order.length]
    this.state = { ...this.state, loopMode: next }
    this.persistPrefs()
    this.emit()
  }

  playItemByKey(key: string): void {
    if (key.startsWith('ambient:')) {
      const id = key.slice('ambient:'.length) as AmbientPresetId
      if (AMBIENT_PRESETS.some((p) => p.id === id)) {
        this.toggleAmbient(id)
      }
    } else if (key.startsWith('track:')) {
      const id = key.slice('track:'.length)
      void this.playTrack(id)
    }
  }

  toggleActivePlayback(): void {
    if (this.state.ambientPlaying) {
      this.stopAmbient()
      return
    }
    if (this.state.trackPlaying && this.audioEl) {
      this.audioEl.pause()
      return
    }
    const key = this.state.activeItemKey || this.state.recentKeys[0]
    if (key) {
      if (key.startsWith('ambient:')) {
        const id = key.slice('ambient:'.length) as AmbientPresetId
        if (AMBIENT_PRESETS.some((p) => p.id === id)) {
          this.toggleAmbient(id)
          return
        }
      } else if (key.startsWith('track:')) {
        const id = key.slice('track:'.length)
        if (this.state.tracks.some((t) => t.id === id)) {
          void this.playTrack(id)
          return
        }
      }
    }
    if (this.state.tracks[0]) {
      void this.playTrack(this.state.tracks[0].id)
    } else {
      this.toggleAmbient(AMBIENT_PRESETS[0].id)
    }
  }

  playNextInContext(): void {
    const activeKey = this.state.activeItemKey
    if (activeKey?.startsWith('ambient:') || this.state.tracks.length === 0) {
      const currId = (activeKey?.replace('ambient:', '') || this.state.ambientId) as AmbientPresetId | null
      const idx = AMBIENT_PRESETS.findIndex((p) => p.id === currId)
      const next = AMBIENT_PRESETS[(idx + 1 + AMBIENT_PRESETS.length) % AMBIENT_PRESETS.length]
      if (next) this.toggleAmbient(next.id)
      return
    }
    void this.playNextTrack()
  }

  playPrevInContext(): void {
    const activeKey = this.state.activeItemKey
    if (activeKey?.startsWith('ambient:') || this.state.tracks.length === 0) {
      const currId = (activeKey?.replace('ambient:', '') || this.state.ambientId) as AmbientPresetId | null
      const idx = AMBIENT_PRESETS.findIndex((p) => p.id === currId)
      const prev = AMBIENT_PRESETS[(idx - 1 + AMBIENT_PRESETS.length) % AMBIENT_PRESETS.length]
      if (prev) this.toggleAmbient(prev.id)
      return
    }
    void this.playPrevTrack()
  }

  setActiveVolume(vol: number): void {
    if (this.state.activeItemKey?.startsWith('ambient:') || this.state.ambientPlaying) {
      this.setAmbientVolume(vol)
    } else {
      this.setTrackVolume(vol)
    }
  }

  pauseAll(): void {
    if (this.state.ambientPlaying) this.stopAmbient()
    if (this.state.trackPlaying && this.audioEl) this.audioEl.pause()
  }
}

export const musicBox = new MusicBoxController()

export function formatAudioTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00'
  const whole = Math.floor(sec)
  const m = Math.floor(whole / 60)
  const s = whole % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
