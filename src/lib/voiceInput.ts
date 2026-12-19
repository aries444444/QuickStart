/**
 * Cloud Voice-to-Text (ASR) Module for QuickStart AI Tutor.
 *
 * - Captures microphone audio via MediaRecorder and transcodes to universal 16 kHz mono PCM WAV
 *   in-browser so every OpenAI-compatible `/audio/transcriptions` endpoint works reliably on
 *   Windows and macOS Electron (without relying on Chromium's broken Web Speech API).
 * - Built-in presets prioritize free-tier friendly providers:
 *   SiliconFlow (`FunAudioLLM/SenseVoiceSmall`, free in rate limit, domestic direct access),
 *   Groq (`whisper-large-v3-turbo`, free tier), and OpenAI (`gpt-4o-mini-transcribe`).
 */

import type { ByokConfig } from '../api/agentClient'
import type { GlossaryEntry } from '../types'
import { llmFetch, normalizeLlmBaseUrl } from './llmFetch'

const VOICE_CONFIG_KEY = 'qs_voice_input_cfg_v1'

export interface VoiceProviderPreset {
  id: string
  label: string
  baseUrl: string
  model: string
  keyUrl: string
  placeholder: string
}

export const VOICE_CUSTOM_PROVIDER_ID = '__custom__'

export const VOICE_PROVIDER_PRESETS: VoiceProviderPreset[] = [
  {
    id: 'siliconflow',
    label: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'FunAudioLLM/SenseVoiceSmall',
    keyUrl: 'https://cloud.siliconflow.cn/account/ak',
    placeholder: 'sk-...',
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'whisper-large-v3-turbo',
    keyUrl: 'https://console.groq.com/keys',
    placeholder: 'gsk_...',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini-transcribe',
    keyUrl: 'https://platform.openai.com/api-keys',
    placeholder: 'sk-...',
  },
]

export interface VoiceInputConfig {
  baseUrl: string
  model: string
  apiKey: string
  language: 'auto' | 'zh' | 'en'
}

export const DEFAULT_VOICE_CONFIG: VoiceInputConfig = {
  baseUrl: VOICE_PROVIDER_PRESETS[0].baseUrl,
  model: VOICE_PROVIDER_PRESETS[0].model,
  apiKey: '',
  language: 'auto',
}

export function detectVoiceProviderId(baseUrl: string): string {
  const norm = normalizeLlmBaseUrl(baseUrl).toLowerCase()
  const hit = VOICE_PROVIDER_PRESETS.find((p) => normalizeLlmBaseUrl(p.baseUrl).toLowerCase() === norm)
  return hit ? hit.id : VOICE_CUSTOM_PROVIDER_ID
}

export function getVoiceProviderPreset(id: string): VoiceProviderPreset | undefined {
  return VOICE_PROVIDER_PRESETS.find((p) => p.id === id)
}

export function loadVoiceInputConfig(): VoiceInputConfig {
  try {
    const raw = localStorage.getItem(VOICE_CONFIG_KEY)
    if (!raw) return { ...DEFAULT_VOICE_CONFIG }
    const parsed = JSON.parse(raw) as Partial<VoiceInputConfig>
    return {
      baseUrl: (parsed.baseUrl || DEFAULT_VOICE_CONFIG.baseUrl).trim(),
      model: (parsed.model || DEFAULT_VOICE_CONFIG.model).trim(),
      apiKey: (parsed.apiKey || '').trim(),
      language:
        parsed.language === 'zh' || parsed.language === 'en' ? parsed.language : 'auto',
    }
  } catch {
    return { ...DEFAULT_VOICE_CONFIG }
  }
}

export function saveVoiceInputConfig(cfg: VoiceInputConfig): VoiceInputConfig {
  const clean: VoiceInputConfig = {
    baseUrl: normalizeLlmBaseUrl(cfg.baseUrl) || DEFAULT_VOICE_CONFIG.baseUrl,
    model: (cfg.model || DEFAULT_VOICE_CONFIG.model).trim(),
    apiKey: (cfg.apiKey || '').trim(),
    language: cfg.language === 'zh' || cfg.language === 'en' ? cfg.language : 'auto',
  }
  try {
    localStorage.setItem(VOICE_CONFIG_KEY, JSON.stringify(clean))
  } catch {
    // Ignore quota errors
  }
  return clean
}

/**
 * Resolve the active voice API config. If the user hasn't entered a dedicated voice Key,
 * automatically inherit from the chat API Key when the chat provider supports `/audio/transcriptions`
 * (SiliconFlow, Groq, or OpenAI).
 */
export function resolveEffectiveVoiceConfig(
  voiceCfg: VoiceInputConfig,
  chatByok?: ByokConfig,
): { cfg: VoiceInputConfig; inheritedFromChat: boolean; ready: boolean } {
  if (voiceCfg.apiKey.trim()) {
    return { cfg: voiceCfg, inheritedFromChat: false, ready: true }
  }

  const chatBase = normalizeLlmBaseUrl(chatByok?.baseUrl || '').toLowerCase()
  const chatKey = (chatByok?.apiKey || '').trim()
  if (chatKey) {
    const matchedPreset = VOICE_PROVIDER_PRESETS.find(
      (p) => normalizeLlmBaseUrl(p.baseUrl).toLowerCase() === chatBase,
    )
    if (matchedPreset) {
      return {
        cfg: {
          baseUrl: matchedPreset.baseUrl,
          model: matchedPreset.model,
          apiKey: chatKey,
          language: voiceCfg.language,
        },
        inheritedFromChat: true,
        ready: true,
      }
    }
  }

  // Allow keyless local ASR endpoints (e.g. local Whisper server on 127.0.0.1 / localhost)
  const isLocal = /localhost|127\.0\.0\.1/i.test(voiceCfg.baseUrl)
  return { cfg: voiceCfg, inheritedFromChat: false, ready: isLocal }
}

/** Encode mono Float32 PCM samples into a 16-bit 16 kHz RIFF WAV Blob */
function encodeWav16kMono(samples: Float32Array, sampleRate: number): Blob {
  const targetRate = 16000
  let pcm: Float32Array
  if (sampleRate === targetRate) {
    pcm = samples
  } else {
    const ratio = sampleRate / targetRate
    const outLen = Math.max(1, Math.round(samples.length / ratio))
    pcm = new Float32Array(outLen)
    for (let i = 0; i < outLen; i++) {
      const pos = i * ratio
      const idx = Math.floor(pos)
      const frac = pos - idx
      const s0 = samples[idx] ?? 0
      const s1 = samples[Math.min(idx + 1, samples.length - 1)] ?? s0
      pcm[i] = s0 + (s1 - s0) * frac
    }
  }

  const byteLen = pcm.length * 2
  const buf = new ArrayBuffer(44 + byteLen)
  const view = new DataView(buf)
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i))
  }

  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + byteLen, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // Mono
  view.setUint32(24, targetRate, true)
  view.setUint32(28, targetRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeStr(36, 'data')
  view.setUint32(40, byteLen, true)

  let offset = 44
  for (let i = 0; i < pcm.length; i++) {
    const clamped = Math.max(-1, Math.min(1, pcm[i]))
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true)
    offset += 2
  }
  return new Blob([buf], { type: 'audio/wav' })
}

async function convertBlobToWav16k(rawBlob: Blob): Promise<{ blob: Blob; fileName: string }> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) {
    return { blob: rawBlob, fileName: 'speech.webm' }
  }
  const ctx = new AudioCtx()
  try {
    const arr = await rawBlob.arrayBuffer()
    const audioBuf = await ctx.decodeAudioData(arr)
    const length = audioBuf.length
    const mono = new Float32Array(length)
    const channels = audioBuf.numberOfChannels
    for (let ch = 0; ch < channels; ch++) {
      const data = audioBuf.getChannelData(ch)
      for (let i = 0; i < length; i++) {
        mono[i] += data[i] / channels
      }
    }
    const wav = encodeWav16kMono(mono, audioBuf.sampleRate)
    return { blob: wav, fileName: 'speech.wav' }
  } catch {
    return { blob: rawBlob, fileName: 'speech.webm' }
  } finally {
    await ctx.close().catch(() => undefined)
  }
}

export interface ActiveVoiceRecording {
  stop: () => Promise<Blob>
  cancel: () => void
}

export async function startMicRecording(): Promise<ActiveVoiceRecording> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('当前环境不支持麦克风录音')
  }
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    })
  } catch (err) {
    const name = err instanceof Error ? err.name : ''
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      throw new Error('未获得麦克风权限，请在系统设置中允许 QuickStart 访问麦克风')
    }
    if (name === 'NotFoundError') {
      throw new Error('未检测到可用麦克风设备')
    }
    throw new Error(err instanceof Error ? `无法启动录音：${err.message}` : '无法启动录音')
  }

  const preferredMimes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', '']
  const mimeType = preferredMimes.find((m) => !m || MediaRecorder.isTypeSupported(m)) || ''
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
  const chunks: BlobPart[] = []

  recorder.ondataavailable = (evt) => {
    if (evt.data && evt.data.size > 0) chunks.push(evt.data)
  }

  const cleanup = () => {
    for (const track of stream.getTracks()) track.stop()
  }

  recorder.start(250)

  return {
    stop: () =>
      new Promise<Blob>((resolve, reject) => {
        if (recorder.state === 'inactive') {
          cleanup()
          resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }))
          return
        }
        recorder.onerror = () => {
          cleanup()
          reject(new Error('录音结束异常'))
        }
        recorder.onstop = () => {
          cleanup()
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
          if (blob.size < 400) {
            reject(new Error('录音时间过短，请重试'))
            return
          }
          resolve(blob)
        }
        recorder.stop()
      }),
    cancel: () => {
      try {
        if (recorder.state !== 'inactive') recorder.stop()
      } catch {
        // ignore
      }
      cleanup()
    },
  }
}

/** Clean SenseVoice control tags and polish whitespace around CJK punctuation */
export function cleanTranscriptText(raw: string): string {
  let text = String(raw || '')
    // Strip SenseVoice language/emotion/event tags like `<|zh|><|NEUTRAL|><|Speech|><|withitn|>`
    .replace(/<\|[^|>]+\|>/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim()
  // Clean stray spaces immediately before Chinese punctuation
  text = text.replace(/\s+([，。！？；：、）】》」])/g, '$1')
  text = text.replace(/([（【《「])\s+/g, '$1')
  return text.trim()
}

export async function transcribeVoiceBlob(options: {
  audioBlob: Blob
  cfg: VoiceInputConfig
  courseName?: string
  glossary?: GlossaryEntry[]
  signal?: AbortSignal
}): Promise<string> {
  const { audioBlob, cfg, courseName, glossary, signal } = options
  const baseUrl = normalizeLlmBaseUrl(cfg.baseUrl)
  if (!baseUrl) throw new Error('请先配置语音识别接口地址')
  if (!cfg.apiKey.trim() && !/localhost|127\.0\.0\.1/i.test(baseUrl)) {
    throw new Error('请先在「设置 → 语音输入」填入 API Key')
  }

  const { blob: preparedBlob, fileName } = await convertBlobToWav16k(audioBlob)

  const form = new FormData()
  form.append('file', preparedBlob, fileName)
  form.append('model', cfg.model.trim() || DEFAULT_VOICE_CONFIG.model)

  const isWhisperFamily = /whisper|transcribe/i.test(cfg.model)
  if (isWhisperFamily) {
    if (cfg.language !== 'auto') {
      form.append('language', cfg.language)
    }
    const promptTerms = [
      courseName ? `课程：${courseName}` : '',
      ...(glossary ?? []).slice(0, 12).map((g) => `${g.term} ${g.translation}`),
    ]
      .filter(Boolean)
      .join('，')
      .slice(0, 200)
    if (promptTerms) {
      form.append('prompt', promptTerms)
    }
  }

  const headers: Record<string, string> = {}
  if (cfg.apiKey.trim()) {
    headers.Authorization = `Bearer ${cfg.apiKey.trim()}`
  }

  const res = await llmFetch(`${baseUrl}/audio/transcriptions`, {
    method: 'POST',
    headers,
    body: form,
    signal,
  })

  if (!res.ok) {
    const errTxt = await res.text().catch(() => res.statusText)
    throw new Error(`语音识别失败 (${res.status}): ${errTxt.slice(0, 160)}`)
  }

  const ct = res.headers.get('content-type') || ''
  let rawText = ''
  if (ct.includes('application/json')) {
    const data = (await res.json()) as { text?: string }
    rawText = typeof data?.text === 'string' ? data.text : ''
  } else {
    rawText = await res.text()
  }

  const cleaned = cleanTranscriptText(rawText)
  if (!cleaned) {
    throw new Error('未识别到清晰语音，请靠近麦克风重试')
  }
  return cleaned
}
