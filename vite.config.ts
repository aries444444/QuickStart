import { Readable } from 'node:stream'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

function localLlmProxyPlugin(): Plugin {
  return {
    name: 'quickstart-local-llm-proxy',
    configureServer(server) {
      server.middlewares.use('/__qs_api_proxy', async (req, res) => {
        const remote = req.socket?.remoteAddress || ''
        if (remote && !/^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(remote)) {
          res.statusCode = 403
          res.end('Forbidden')
          return
        }

        const rawTarget = req.headers['x-qs-target-url']
        const targetUrl = Array.isArray(rawTarget) ? rawTarget[0] : rawTarget
        let parsed: URL
        try {
          parsed = new URL(String(targetUrl || '').trim())
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            throw new Error('Unsupported protocol')
          }
        } catch {
          res.statusCode = 400
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: '无效的目标接口地址' }))
          return
        }

        const upstreamController = new AbortController()
        const onClientClose = () => {
          if (!res.writableEnded) upstreamController.abort()
        }
        res.on('close', onClientClose)

        try {
          const chunks: Buffer[] = []
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
          }
          const bodyBuf = chunks.length > 0 ? Buffer.concat(chunks) : undefined

          const forwardHeaders: Record<string, string> = {}
          for (const key of [
            'authorization',
            'content-type',
            'accept',
            'http-referer',
            'x-title',
            'x-api-key',
            'api-key',
            'anthropic-version',
            'openai-organization',
          ]) {
            const val = req.headers[key]
            if (typeof val === 'string' && val) forwardHeaders[key] = val
          }

          const upstream = await fetch(parsed.toString(), {
            method: req.method || 'GET',
            headers: forwardHeaders,
            body: req.method && req.method !== 'GET' && req.method !== 'HEAD' ? bodyBuf : undefined,
            signal: upstreamController.signal,
          })

          res.statusCode = upstream.status
          const contentType = upstream.headers.get('content-type')
          if (contentType) res.setHeader('Content-Type', contentType)
          res.setHeader('Cache-Control', 'no-cache')

          if (!upstream.body) {
            res.end()
            return
          }
          const nodeStream = Readable.fromWeb(
            upstream.body as Parameters<typeof Readable.fromWeb>[0],
          )
          nodeStream.on('error', () => {
            if (!res.writableEnded) res.end()
          })
          nodeStream.pipe(res)
        } catch (err) {
          if (upstreamController.signal.aborted || (err as Error)?.name === 'AbortError') {
            if (!res.writableEnded) res.end()
            return
          }
          const cause = (err as { cause?: { code?: string } })?.cause?.code
          const detail = cause || (err instanceof Error ? err.message : String(err))
          if (!res.headersSent) {
            res.statusCode = 502
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ error: detail, host: parsed.host }))
          } else if (!res.writableEnded) {
            res.end()
          }
        } finally {
          res.off('close', onClientClose)
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), localLlmProxyPlugin()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
  },
})
