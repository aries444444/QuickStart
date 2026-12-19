import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const VERSION = '2024-11-05'
const TIMEOUT = 15_000
const MAX_MESSAGE = 16 * 1024 * 1024
const MAX_HEADER = 8192

function request(id, method, params) {
  return { jsonrpc: '2.0', id, method, params }
}

function replyTo(message) {
  if (message.method === 'ping') return { jsonrpc: '2.0', id: message.id, result: {} }
  return { jsonrpc: '2.0', id: message.id, error: { code: -32601, message: 'Method not found' } }
}

class RpcError extends Error {}
class NoReplyError extends Error {}

function resultOf(message) {
  if (message?.jsonrpc !== '2.0') throw new Error('Invalid JSON-RPC response')
  if (message.error) throw new RpcError(message.error.message || 'JSON-RPC error')
  if (!message.result || typeof message.result !== 'object') throw new Error('Missing MCP result')
  return message.result
}

// Split on bytes, not decoded characters. A chunk can end inside a UTF-8
// character or contain several frames, even with different delimiters.
async function* stdioMessages(stream) {
  let parts = []
  let size = 0
  let headerSize = 0
  let length = null
  let body = false
  for await (const chunk of stream) {
    let start = 0
    while (start < chunk.length) {
      const end = body ? start + length - size : chunk.indexOf(10, start)
      const complete = end >= 0 && end <= chunk.length
      const part = chunk.subarray(start, complete ? end : chunk.length)
      size += part.length
      if (size > MAX_MESSAGE) throw new Error('MCP message too large')
      parts.push(part)
      if (!complete) break
      const bytes = size
      const text = Buffer.concat(parts, size).toString('utf8').trim()
      start = end + (body ? 0 : 1)
      parts = []
      size = 0

      if (!body && (headerSize || /^Content-(Length|Type):/i.test(text))) {
        headerSize += bytes + 1
        if (headerSize > MAX_HEADER) throw new Error('MCP header too large')
        if (!text) {
          if (length === null) throw new Error('Missing Content-Length')
          body = true
        } else if (/^Content-Length:/i.test(text)) {
          const value = text.slice(15).trim()
          if (length !== null || !/^\d+$/.test(value) || +value < 1 || +value > MAX_MESSAGE) {
            throw new Error('Invalid MCP Content-Length')
          }
          length = Number(value)
        }
        continue
      }
      headerSize = 0
      length = null
      body = false
      if (text) yield JSON.parse(text)
    }
  }
}

class StdioTransport {
  pending = new Map()

  constructor({ command, args = [], env }, framed) {
    // spawn(command, options) is a separate overload. Never let malformed
    // arguments replace the fixed launch options below.
    if (typeof command !== 'string' || !command.trim()) throw new Error('Missing MCP command')
    if (!Array.isArray(args) || !args.every(arg => typeof arg === 'string')) {
      throw new Error('Expected an array of MCP command arguments')
    }
    this.framed = framed
    const child = spawn(command, args, {
      windowsHide: true,
      shell: false,
      env: { ...process.env, ...env },
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    this.child = child
    this.exited = new Promise(resolve => child.once('close', resolve))
    child.on('error', error => this.close(error))
    child.stdin.on('error', error => this.close(error))
    child.once('exit', () => {
      // Allow buffered replies to drain, even if a descendant holds stdout open.
      if (child.stdout.readableEnded) return
      const drain = setTimeout(() => {
        this.close(new NoReplyError('MCP server exited'))
        child.stdout.destroy()
      }, 100)
      this.exited.then(() => clearTimeout(drain))
    })
    this.read().catch(error => this.close(error))
  }

  async read() {
    for await (const message of stdioMessages(this.child.stdout)) {
      if (this.closed) return
      if (message?.jsonrpc !== '2.0') throw new Error('Invalid JSON-RPC message')
      if (message.id == null) continue
      if (message.method) this.send(replyTo(message))
      else this.pending.get(message.id)?.resolve(message)
    }
    this.close(new NoReplyError('MCP server closed stdout'))
  }

  send(message) {
    if (this.closed) throw this.closed
    const json = JSON.stringify(message)
    this.child.stdin.write(this.framed
      ? `Content-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}`
      : json + '\n')
  }

  async request(message, timeout = TIMEOUT) {
    let timer
    try {
      return await new Promise((resolve, reject) => {
        this.pending.set(message.id, { resolve, reject })
        timer = setTimeout(() => reject(new NoReplyError(`${message.method} timed out`)), timeout)
        this.send(message)
      })
    } finally {
      clearTimeout(timer)
      this.pending.delete(message.id)
    }
  }

  close(error = new Error('MCP server stopped')) {
    if (this.closed) return this.exited
    this.closed = error
    for (const { reject } of this.pending.values()) reject(error)
    this.pending.clear()
    this.child.stdin.end()
    const term = setTimeout(() => this.child.kill('SIGTERM'), 500)
    const kill = setTimeout(() => this.child.kill('SIGKILL'), 1500)
    this.exited.then(() => {
      clearTimeout(term)
      clearTimeout(kill)
    })
    this.onClose?.(error)
    return this.exited
  }
}

// A POST stream may stay open after the matching response. Yield events as
// soon as a blank line arrives so the caller can cancel the stream immediately.
async function* httpMessages(response) {
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  const sse = type === 'text/event-stream'
  if (!sse && type !== 'application/json') throw new Error('Unsupported MCP response type')
  let buffer = ''
  let previousCR = false
  let data = []
  let size = 0
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    size += chunk.length
    if (size > MAX_MESSAGE) throw new Error('MCP response too large')
    if (!sse) {
      buffer += chunk
      continue
    }
    const text = previousCR && chunk.startsWith('\n') ? chunk.slice(1) : chunk
    previousCR = chunk.endsWith('\r')
    const lines = text.split(/\r\n|\r|\n/)
    lines[0] = buffer + lines[0]
    buffer = lines.pop()
    for (const line of lines) {
      if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
      else if (!line && data.length) {
        const event = data.join('\n').trim()
        data = []
        size = buffer.length
        if (event) yield JSON.parse(event)
      }
    }
  }
  if (!sse) yield JSON.parse(buffer)
}

class HttpTransport {
  controller = new AbortController()

  constructor({ url, headers }, fetchImpl = fetch) {
    this.url = new URL(url)
    if (!['http:', 'https:'].includes(this.url.protocol)) throw new Error('Expected an HTTP(S) URL')
    this.fetchImpl = typeof fetchImpl === 'function' ? fetchImpl : fetch
    this.headers = new Headers(headers)
    this.headers.delete('Mcp-Session-Id')
    this.headers.set('Content-Type', 'application/json')
    this.headers.set('Accept', 'application/json, text/event-stream')
  }

  async send(message, signal = AbortSignal.any([this.controller.signal, AbortSignal.timeout(TIMEOUT)])) {
    const response = await this.fetchImpl(this.url.toString(), {
      method: 'POST',
      headers: this.headers,
      redirect: 'error',
      body: JSON.stringify(message),
      signal,
    })
    try {
      if (!response.ok) throw new Error(`MCP HTTP ${response.status}`)
      if (message.method === 'initialize') {
        const session = response.headers.get('Mcp-Session-Id')
        if (session) this.headers.set('Mcp-Session-Id', session)
        this.headers.set('MCP-Protocol-Version', VERSION)
      }
      if (message.id == null || !message.method) return
      for await (const event of httpMessages(response)) {
        if (event?.id == null) continue
        if (event.method) await this.send(replyTo(event), signal)
        else if (event.id === message.id) return event
      }
      throw new Error('Missing matching MCP response')
    } finally {
      if (response.body && !response.body.locked) await response.body.cancel().catch(() => {})
    }
  }

  request(message) {
    return this.send(message)
  }

  async close() {
    this.controller.abort()
    if (this.headers.has('Mcp-Session-Id')) {
      // Explicit session termination is optional on the server (HTTP 405).
      try {
        const response = await this.fetchImpl(this.url.toString(), {
          method: 'DELETE', headers: this.headers, redirect: 'error', signal: AbortSignal.timeout(1500),
        })
        await response.body?.cancel()
      } catch {
        // The endpoint may already be offline.
      }
    }
  }
}

class Server {
  nextId = 1
  closing = new Set()

  constructor(config, prefix, log, fetchImpl = fetch) {
    this.config = config
    this.prefix = prefix
    this.log = log
    this.fetchImpl = fetchImpl
    this.status = config.enabled ? 'idle' : 'disabled'
  }

  dispose(transport) {
    const done = transport?.close()
    if (done) {
      this.closing.add(done)
      done.then(() => this.closing.delete(done))
    }
  }

  stop(error) {
    const transport = this.transport
    this.transport = null
    this.ready = null
    this.listing = null
    this.tools = null
    this.status = error ? 'error' : 'idle'
    this.error = error?.message
    this.dispose(transport)
    if (error) this.log(`MCP [${this.config.id}] ${error.message}`)
    return Promise.all(this.closing)
  }

  async initialize() {
    const init = request(this.nextId++, 'initialize', {
      protocolVersion: VERSION,
      capabilities: {},
      clientInfo: { name: 'QuickStart', version: '1.0.0' },
    })
    let response
    if (this.config.transport === 'stdio') {
      // A legacy server can wait forever for a header. Reserve part of the
      // initialize deadline for a fresh framed connection. Never replay a call.
      const deadline = Date.now() + TIMEOUT
      const first = new StdioTransport(this.config, false)
      this.transport = first
      try {
        response = await first.request(init, TIMEOUT - 3000)
      } catch (error) {
        if (!(error instanceof NoReplyError) || this.transport !== first) throw error
        this.dispose(first)
        this.transport = new StdioTransport(this.config, true)
        response = await this.transport.request(init, Math.max(1, deadline - Date.now()))
      }
    } else if (this.config.transport === 'http') {
      this.transport = new HttpTransport(this.config, this.fetchImpl)
      response = await this.transport.request(init)
    } else {
      throw new Error('Unsupported MCP transport')
    }
    const result = resultOf(response)
    if (result.protocolVersion !== VERSION) throw new Error('Unsupported MCP protocol version')
    const transport = this.transport
    if (!transport) throw new Error('MCP server stopped')
    transport.onClose = error => {
      if (this.transport === transport) this.stop(error)
    }
    await transport.send({ jsonrpc: '2.0', method: 'notifications/initialized' })
    if (this.transport !== transport) throw new Error('MCP server stopped')
    this.status = 'ready'
    return transport
  }

  async rpc(method, params) {
    if (!this.ready) {
      this.status = 'connecting'
      this.error = undefined
      this.ready = this.initialize()
    }
    const ready = this.ready
    try {
      const transport = await ready
      const message = await transport.request(request(this.nextId++, method, params))
      if (this.ready !== ready) throw new Error('MCP server stopped')
      return resultOf(message)
    } catch (error) {
      if (this.ready === ready && (this.status !== 'ready' || !(error instanceof RpcError))) {
        this.stop(error)
      }
      throw error
    }
  }

  async discover() {
    const { id, name: serverName } = this.config
    const tools = []
    const cursors = new Set()
    let cursor
    do {
      const page = await this.rpc('tools/list', cursor ? { cursor } : {})
      if (!Array.isArray(page.tools)) throw new Error('Invalid tools/list result')
      for (const tool of page.tools) {
        if (typeof tool?.name !== 'string' || !tool.name) continue
        tools.push({
          serverId: id, serverName, name: tool.name,
          namespacedName: this.prefix + tool.name,
          description: tool.description ?? '',
          inputSchema: tool.inputSchema ?? { type: 'object', properties: {} },
        })
      }
      cursor = page.nextCursor
      if (cursor && (typeof cursor !== 'string' || cursors.has(cursor) || cursors.size >= 1000)) {
        throw new Error('Invalid tools/list pagination')
      }
      cursors.add(cursor)
    } while (cursor)
    return tools
  }

  list() {
    if (this.listing) return this.listing
    const listing = this.discover().then(tools => {
      if (this.listing !== listing) throw new Error('MCP server stopped')
      this.tools = tools
      this.listing = null
      return tools
    }).catch(error => {
      if (this.listing === listing) this.stop(error)
      throw error
    })
    this.listing = listing
    return listing
  }
}

function parseConfig(config) {
  if (!Array.isArray(config?.servers)) throw new Error('Expected an MCP servers array')
  const ids = new Set()
  const servers = []
  for (const entry of config.servers) {
    if (typeof entry?.id !== 'string' || !entry.id.trim() || ids.has(entry.id)) continue
    const { id, name, transport, command, args, env, url, headers, enabled } = entry
    ids.add(id)
    servers.push({
      id, name: typeof name === 'string' && name ? name : id,
      transport, command, args, env, url, headers, enabled: enabled === true,
    })
  }
  return JSON.parse(JSON.stringify({ servers }))
}

export class McpClientManager {
  #file
  #servers = []
  #log
  #fetchImpl
  #draining

  constructor({ userDataDir, log = () => {}, fetchImpl = fetch }) {
    this.#file = path.join(userDataDir, 'mcp-servers.json')
    this.#fetchImpl = typeof fetchImpl === 'function' ? fetchImpl : fetch
    this.#log = async message => {
      try { await log(message) } catch { /* Logging must not break server isolation. */ }
    }
    try {
      this.#configure(parseConfig(JSON.parse(fs.readFileSync(this.#file, 'utf8'))))
    } catch (error) {
      if (error.code !== 'ENOENT') this.#log('Could not read mcp-servers.json')
    }
  }

  #configure({ servers }) {
    const used = new Set()
    this.#servers = servers.map(config => {
      // Keep the separator unambiguous even for IDs containing "__".
      const base = config.id.replace(/[^a-zA-Z0-9-]+/g, '_').replace(/_$/, '') || 'server'
      let safeId = base
      for (let n = 2; used.has(safeId); n++) safeId = `${base}-${n}`
      used.add(safeId)
      return new Server(config, `mcp__${safeId}__`, this.#log, this.#fetchImpl)
    })
  }

  getConfig() {
    return structuredClone({ servers: this.#servers.map(server => server.config) })
  }

  saveConfig(nextConfig) {
    const config = parseConfig(nextConfig)
    fs.mkdirSync(path.dirname(this.#file), { recursive: true })
    const temp = this.#file + '.' + randomUUID() + '.tmp'
    try {
      fs.writeFileSync(temp, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
      fs.renameSync(temp, this.#file)
    } finally {
      fs.rmSync(temp, { force: true })
    }
    this.#draining = this.shutdownAll()
    this.#configure(config)
    return this.getConfig()
  }

  getStatuses() {
    return this.#servers.map(({ config, status, error, tools }) => ({
      id: config.id, name: config.name, transport: config.transport, enabled: config.enabled,
      status, connected: status === 'ready', error, toolCount: tools?.length ?? 0,
    }))
  }

  async listAllTools() {
    const enabled = this.#servers.filter(server => server.config.enabled)
    const lists = await Promise.all(enabled.map(server => server.list().then(structuredClone).catch(() => [])))
    return lists.flat()
  }

  async callTool(namespacedName, args = {}) {
    try {
      const server = this.#servers.find(s => s.config.enabled && namespacedName.startsWith(s.prefix))
      if (!server) throw new Error('Unknown MCP server')
      const tools = server.tools ?? await server.list()
      const tool = tools.find(item => item.namespacedName === namespacedName)
      if (!tool) throw new Error('Unknown MCP tool')
      if (server.tools !== tools) throw new Error('MCP server stopped')
      const result = await server.rpc('tools/call', { name: tool.name, arguments: args })
      const isError = result.isError === true
      const text = (result.content ?? []).map(item => item.text ?? item.resource?.text)
        .filter(value => typeof value === 'string').join('\n')
      return { ok: !isError, text, isError }
    } catch (error) {
      return { ok: false, text: error.message, isError: true }
    }
  }

  async shutdownAll() {
    const enabled = this.#servers.filter(server => server.config.enabled)
    await Promise.all([this.#draining, ...enabled.map(server => server.stop())])
  }
}
