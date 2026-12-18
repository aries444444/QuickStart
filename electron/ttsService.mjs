import { Buffer, isUtf8 } from 'node:buffer'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { connect } from 'node:tls'

const HOST = 'speech.platform.bing.com'
const CLIENT = '6A5AA1D4EAFF4E9FB37E23D68491D6F4'
const VERSION = '143.0.3650.75'
const TIMEOUT_MS = 6500
const MAX_CLIPS = 40

// Read Aloud v2 protocol parameters from edge-tts 7.4.2 (rany2/edge-tts, drm.py).
// SHA-256 starts 14 rounds into the first block. Node's createHash cannot
// resume there. The fixed prefix contributes the state and schedule below.
const PREFIX_STATE = [
  0xfd9fbea2, 0x91243ce7, 0xbe499094, 0xcd2e1e0a,
  0x6c006f49, 0x04bd35ab, 0xfeb0a7e4, 0x03effbd2,
]
const PREFIX_SCHEDULE = [
  0xeb24bf9e, 0x1558691f, 0xa0c09ee2, 0x0cfa32ba, 0xa622ee8c, 0xa3dd9491, 0xc0dd25a0,
  0xf9e70ab6, 0xf0c31573, 0x7058ce4e, 0x7188e606, 0x00e5ab33, 0xd258b060, 0x72766564,
]
const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]

const rotate = (x, n) => (x >>> n) | (x << (32 - n))

function tokenDigest(data) {
  // 57 prefix bytes + 18 decimal FILETIME digits + 32 client bytes fit two blocks.
  const blocks = Buffer.alloc(128)
  blocks[56] = 0x2e
  data.copy(blocks, 57)
  blocks[57 + data.length] = 0x80
  blocks.writeUInt32BE((57 + data.length) * 8, 124)
  const state = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ])
  for (const offset of [0, 64]) {
    const w = new Uint32Array(64)
    for (let i = 0; i < 16; i++) w[i] = blocks.readUInt32BE(offset + i * 4)
    if (offset === 0) w.set(PREFIX_SCHEDULE, 16)
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15]
      const y = w[i - 2]
      w[i] += w[i - 16] + w[i - 7] +
        (rotate(x, 7) ^ rotate(x, 18) ^ (x >>> 3)) +
        (rotate(y, 17) ^ rotate(y, 19) ^ (y >>> 10))
    }
    let [a, b, c, d, e, f, g, h] = offset === 0 ? PREFIX_STATE : state
    for (let i = offset === 0 ? 14 : 0; i < 64; i++) {
      const t1 = h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) +
        ((e & f) ^ (~e & g)) + K[i] + w[i]
      const t2 = (rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))
      ;[a, b, c, d, e, f, g, h] = [(t1 + t2) | 0, a, b, c, (d + t1) | 0, e, f, g]
    }
    const work = [a, b, c, d, e, f, g, h]
    for (let i = 0; i < 8; i++) state[i] += work[i]
  }
  const digest = Buffer.alloc(32)
  state.forEach((word, i) => digest.writeUInt32BE(word, i * 4))
  return digest
}

const PREFIX_TERMS = [
  0xe82e91b1, 0x44de24c6, 0x3beb65bc, 0xc89c5933, 0x8d1ec211, 0x314ef5d5, 0xe92491b1,
  0xf0a5b9d5, 0x06064cf3, 0xda79fa60, 0xbed20560, 0x89f9c9f8, 0x35fa38c6, 0xcb49e3c6,
]
const PREFIX_OFFSETS = [
  0xb32700d0, 0x88dff51d, 0x29514038, 0xb328cbdf, 0xd405b4d5, 0x26e55f3c, 0x607801c6,
  0x82b2c1fb, 0xfa51a3da, 0x207cc464, 0x3c3c74f3, 0xd2d14b61, 0xbb04a2c1, 0xc5626167,
]
const MIX = [
  [0xcf98b111, 0x87085b9f, 0x12ceb96d, 0x257e1d83],
  [0xa27416f5, 0xd38396ff, 0x7c932b89, 0xbfa49f69],
]

function cs64(data, digest) {
  const keys = [digest.readUInt32LE(0) | 1, digest.readUInt32LE(4) | 1]
  const factors = keys.map(k => Math.imul(k, 0x82893933))
  const terms = PREFIX_TERMS.map((v, i) => Math.imul(v, factors[i % 2]))
  const offsets = [...PREFIX_OFFSETS]
  const padded = Buffer.alloc(Math.ceil((data.length + 1) / 8) * 8)
  data.copy(padded, 1)
  for (let i = 0; i < padded.length; i += 4) {
    const word = padded.readUInt32LE(i)
    const side = (i / 4) % 2
    terms.push(Math.imul(word, keys[side]) + (i ? 0 : Math.imul(0xf2f90b1a, factors[0])))
    offsets.push(Math.imul(rotate(word, 16), side ? 0xc31713db : 0xef0569fb) + (i ? 0 : 0x0b1a0000))
  }
  let state = 0, sum = 0, swapped = 0, swapSum = 0
  for (let i = 0; i < terms.length; i++) {
    const side = i % 2
    const q = Math.imul(rotate(terms[i] + offsets[i], 16), side ? 0x1881ce3c : 0x76f50f34)
    swapped = q + Math.imul(rotate(q, 16), side ? 0x35bd1ec9 : 0xc3efea97)
    swapSum += swapped
    state = Math.imul(state, keys[side]) + terms[i]
    for (const factor of MIX[side]) state = Math.imul(rotate(state, 16), factor)
    sum += state
  }
  const result = Buffer.alloc(8)
  result.writeInt32LE(state ^ swapped, 0)
  result.writeInt32LE(sum ^ swapSum, 4)
  return result
}

function secMsGec(now) {
  const bucket = Math.floor((now / 1000 + 11644473600) / 300)
  const ticks = BigInt(bucket) * 3000000000n
  const data = Buffer.from(ticks.toString() + CLIENT, 'ascii')
  const digest = tokenDigest(data)
  return (cs64(data, digest).toString('hex') + '-' + digest.toString('hex')).toUpperCase()
}

const id = () => randomUUID().replaceAll('-', '')

function upgradeRequest(key, now) {
  const path = '/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=' + CLIENT +
    '&ConnectionId=' + id() + '&Sec-MS-GEC=' + secMsGec(now) + '&Sec-MS-GEC-Version=2-' + VERSION
  const major = VERSION.split('.')[0]
  const browser = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)' +
    ' Chrome/' + major + '.0.0.0 Safari/537.36 Edg/' + major + '.0.0.0'
  return [
    'GET ' + path + ' HTTP/1.1',
    'Host: ' + HOST,
    'Upgrade: websocket',
    'Connection: Upgrade',
    'Sec-WebSocket-Key: ' + key,
    'Sec-WebSocket-Version: 13',
    'Origin: chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
    'User-Agent: ' + browser,
    'Accept-Language: en-US,en;q=0.9',
    'Accept-Encoding: gzip, deflate, br, zstd',
    'Pragma: no-cache',
    'Cache-Control: no-cache',
    'Cookie: muid=' + randomBytes(16).toString('hex').toUpperCase() + ';',
    '', '',
  ].join('\r\n')
}

function headersOf(text) {
  const headers = new Map()
  for (const line of text.split('\r\n')) {
    const i = line.indexOf(':')
    if (i > 0) headers.set(line.slice(0, i).toLowerCase(), line.slice(i + 1).trim())
  }
  return headers
}

function verifyUpgrade(response, key) {
  const status = /^HTTP\/1\.1 (\d{3})\b/.exec(response)?.[1]
  const headers = headersOf(response)
  if (status !== '101') {
    const error = new Error('朗读连接失败' + (status ? ' (HTTP ' + status + ')' : ''))
    if (status === '403') error.serverTime = Date.parse(headers.get('date'))
    throw error
  }
  const accept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
  if (headers.get('sec-websocket-accept') !== accept ||
      headers.get('upgrade')?.toLowerCase() !== 'websocket' ||
      !headers.get('connection')?.toLowerCase().split(/\s*,\s*/).includes('upgrade') ||
      headers.has('sec-websocket-extensions') || headers.has('sec-websocket-protocol')) {
    throw new Error('朗读连接校验失败')
  }
}

// Client frames always carry a fresh mask. SSML is bounded well below 64 KiB.
function frame(opcode, data) {
  const bytes = Buffer.from(data)
  const header = Buffer.alloc(bytes.length < 126 ? 2 : 4)
  header[0] = 0x80 | opcode
  header[1] = 0x80 | Math.min(bytes.length, 126)
  if (header.length === 4) header.writeUInt16BE(bytes.length, 2)
  const mask = randomBytes(4)
  for (let i = 0; i < bytes.length; i++) bytes[i] ^= mask[i % 4]
  return Buffer.concat([header, mask, bytes])
}

const MAX_MESSAGE = 4 * 1024 * 1024

function readFrame(buf) {
  if (buf.length < 2) return
  const final = Boolean(buf[0] & 0x80)
  const opcode = buf[0] & 15
  let size = buf[1]
  if ((buf[0] & 0x70) || size > 127 || ![0, 1, 2, 8, 9, 10].includes(opcode) ||
      (opcode >= 8 && (!final || size > 125))) throw new Error('无效的朗读数据帧')
  const start = size === 127 ? 10 : size === 126 ? 4 : 2
  if (buf.length < start) return
  if (start === 4) size = buf.readUInt16BE(2)
  if (start === 10) size = Number(buf.readBigUInt64BE(2))
  if (size > MAX_MESSAGE || (start === 4 && size < 126) || (start === 10 && size < 65536)) {
    throw new Error('朗读数据长度异常')
  }
  const end = start + size
  if (buf.length < end) return
  return { final, opcode, data: buf.subarray(start, end), end }
}

// A TLS read may contain partial headers, multiple frames or part of a message.
// Control frames can interrupt any fragmented text or binary message.
async function* messages(socket, key, requests) {
  let pending = Buffer.alloc(0)
  let upgraded = false
  let type = 0
  let parts = []
  let size = 0
  for await (const chunk of socket) {
    pending = pending.length ? Buffer.concat([pending, chunk]) : chunk
    if (!upgraded) {
      const end = pending.indexOf('\r\n\r\n')
      if ((end < 0 ? pending.length : end) > 16384) throw new Error('朗读响应头过长')
      if (end < 0) continue
      verifyUpgrade(pending.toString('latin1', 0, end), key)
      pending = pending.subarray(end + 4)
      upgraded = true
      for (const request of requests) socket.write(frame(1, request))
    }
    while (pending.length) {
      const next = readFrame(pending)
      if (!next) break
      const { final, opcode, data, end } = next
      pending = pending.subarray(end)
      if (opcode === 8) {
        if (data.length === 1 || !isUtf8(data.subarray(2))) throw new Error('无效的关闭帧')
        socket.write(frame(8, data))
        return
      }
      if (opcode === 9) socket.write(frame(10, data))
      if (opcode >= 8) continue
      if ((opcode === 0 && !type) || (opcode !== 0 && type)) throw new Error('朗读数据顺序异常')
      type ||= opcode
      size += data.length
      if (size > MAX_MESSAGE) throw new Error('朗读数据过长')
      parts.push(data)
      if (!final) continue
      const body = Buffer.concat(parts, size)
      if (type === 1 && !isUtf8(body)) throw new Error('无效的朗读响应')
      yield { type, body }
      type = size = 0
      parts = []
    }
  }
}

function speechRequests(text, voice, rate, now) {
  const [day, date, month, year, time] = new Date(now).toUTCString().split(' ')
  const stamp = [day.slice(0, 3), month, date, year, time, 'GMT+0000 (Coordinated Universal Time)'].join(' ')
  const audio = {
    metadataoptions: { sentenceBoundaryEnabled: 'true', wordBoundaryEnabled: 'false' },
    outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
  }
  const config = 'X-Timestamp:' + stamp + '\r\nContent-Type:application/json; charset=utf-8\r\n' +
    'Path:speech.config\r\n\r\n' + JSON.stringify({ context: { synthesis: { audio } } }) + '\r\n'
  const ssml = 'X-RequestId:' + id() + '\r\nContent-Type:application/ssml+xml\r\n' +
    'X-Timestamp:' + stamp + 'Z\r\nPath:ssml\r\n\r\n' +
    "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>" +
    "<voice name='Microsoft Server Speech Text to Speech Voice (" + voice + ")'>" +
    "<prosody pitch='+0Hz' rate='" + rate + "' volume='+0%'>" + text + '</prosody></voice></speak>'
  return [config, ssml]
}

async function synthesizeTurn(text, voice, rate, now, timeout) {
  if (timeout <= 0) throw new Error('朗读超时')
  const key = randomBytes(16).toString('base64')
  const socket = connect({ host: HOST, port: 443, servername: HOST })
  const timer = setTimeout(() => socket.destroy(new Error('朗读超时')), timeout)
  try {
    socket.write(upgradeRequest(key, now))
    const audio = []
    let total = 0
    for await (const { type, body } of messages(socket, key, speechRequests(text, voice, rate, now))) {
      if (type === 1) {
        const path = headersOf(body.toString().split('\r\n\r\n', 1)[0]).get('path')
        if (path !== 'turn.end') continue
        if (!total) throw new Error('未收到朗读音频')
        socket.write(frame(8, [3, 232])) // Normal closure (1000)
        return Buffer.concat(audio, total)
      }
      if (body.length < 2) throw new Error('朗读音频头不完整')
      const start = body.readUInt16BE(0) + 2
      if (start > body.length) throw new Error('朗读音频头不完整')
      const headers = headersOf(body.toString('utf8', 2, start))
      if (headers.get('path') !== 'audio') throw new Error('朗读响应异常')
      if (start === body.length && !headers.has('content-type')) continue
      if (headers.get('content-type') !== 'audio/mpeg' || start === body.length) {
        throw new Error('朗读音频格式异常')
      }
      total += body.length - start
      if (total > MAX_MESSAGE) throw new Error('朗读音频过长')
      audio.push(body.subarray(start))
    }
    throw new Error('朗读连接提前关闭')
  } finally {
    clearTimeout(timer)
    socket.destroy()
  }
}

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }

// Respect the service's escaped UTF-8 limit without splitting an entity or a code point.
function* escapedChunks(text) {
  let chunk = ''
  let bytes = 0
  for (const char of text) {
    const escaped = entities[char] ?? char
    const length = Buffer.byteLength(escaped)
    if (bytes + length > 4096) {
      yield chunk
      chunk = ''
      bytes = 0
    }
    chunk += escaped
    bytes += length
  }
  if (chunk) yield chunk
}

function voiceFor(lang) {
  switch (String(lang).toLowerCase()) {
    case 'en-gb': case 'uk': return 'en-GB, SoniaNeural'
    case 'zh': case 'zh-cn': return 'zh-CN, XiaoxiaoNeural'
    default: return 'en-US, AndrewNeural'
  }
}

export class LocalTtsService {
  #clips = new Map()
  #clockOffset = 0

  async synthesize(params) {
    try {
      const { text, lang = 'en', rate = 1 } = params ?? {}
      const clean = typeof text === 'string'
        ? Array.from(text.replace(/[\p{Cc}\s\ufffe\uffff]+/gu, ' ').trim()).slice(0, 1200).join('')
        : ''
      if (!clean) return { ok: false, error: '朗读内容为空' }
      const voice = voiceFor(lang)
      const percent = Math.round((Math.max(0.6, Math.min(1.5, Number(rate))) - 1) * 100) || 0
      const speed = (percent >= 0 ? '+' : '') + percent + '%'
      const key = [voice, speed, clean].join('|')
      let audioBase64 = this.#clips.get(key)
      if (audioBase64) {
        this.#clips.delete(key)
      } else {
        const deadline = Date.now() + TIMEOUT_MS
        const audio = []
        for (const chunk of escapedChunks(clean)) {
          const run = () => synthesizeTurn(chunk, voice, speed, Date.now() + this.#clockOffset, deadline - Date.now())
          try {
            audio.push(await run())
          } catch (error) {
            if (!Number.isFinite(error.serverTime)) throw error
            this.#clockOffset = error.serverTime - Date.now()
            audio.push(await run())
          }
        }
        audioBase64 = Buffer.concat(audio).toString('base64')
      }
      this.#clips.set(key, audioBase64)
      if (this.#clips.size > MAX_CLIPS) this.#clips.delete(this.#clips.keys().next().value)
      return { ok: true, audioBase64, mimeType: 'audio/mpeg' }
    } catch (error) {
      const message = error.code ? '朗读连接失败 (' + error.code + ')' : error.message
      return { ok: false, error: message || '朗读失败' }
    }
  }
}
