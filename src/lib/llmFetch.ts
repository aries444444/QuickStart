/**
 * Unified LLM HTTP fetch wrapper with automatic CORS bypass via local desktop/dev proxy.
 *
 * - In Electron desktop: routes through local staticServer `/__qs_api_proxy` using `net.fetch`
 *   (zero CORS errors + automatic Windows/macOS system proxy & VPN support + full SSE streaming).
 * - In browser / Vite dev: tries direct `fetch` first (inherits browser system proxy), and on
 *   CORS/network `TypeError` automatically retries through `/__qs_api_proxy`.
 */

import { getDesktopBridge } from './export'

const PROXY_PATH = '/__qs_api_proxy'

export function normalizeLlmBaseUrl(rawUrl: string): string {
  return (rawUrl || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/models$/i, '')
}

function isLocalAppOrigin(): boolean {
  if (typeof window === 'undefined') return false
  const host = window.location.hostname
  return host === '127.0.0.1' || host === 'localhost'
}

function buildProxyInit(targetUrl: string, init?: RequestInit): RequestInit {
  const headers = new Headers(init?.headers || {})
  headers.set('x-qs-target-url', targetUrl)
  return {
    method: init?.method || 'GET',
    headers,
    body: init?.body,
    signal: init?.signal,
  }
}

function friendlyNetworkError(targetUrl: string, err: unknown): Error {
  let host = targetUrl
  try {
    host = new URL(targetUrl).host
  } catch {
    // keep raw
  }
  const raw = err instanceof Error ? err.message : String(err)
  if (/failed to fetch|networkerror|load failed|fetch failed/i.test(raw)) {
    return new Error(
      `无法连接至 ${host}：请检查网络或代理设置、核对 Base URL，或先在设置里点击「拉取列表」测试连通性`,
    )
  }
  return err instanceof Error ? err : new Error(raw)
}

async function unwrapProxyResponse(res: Response): Promise<Response> {
  if (res.status !== 502) return res
  const ct = res.headers.get('content-type') || ''
  if (!ct.includes('application/json')) return res
  try {
    const data = (await res.clone().json()) as { error?: string; host?: string }
    if (data && typeof data.error === 'string' && data.host) {
      throw new Error(
        `无法连接至 ${data.host}（${data.error}）：请检查网络或系统代理设置，或核对 Base URL`,
      )
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('无法连接至')) throw err
  }
  return res
}

export async function llmFetch(targetUrl: string, init?: RequestInit): Promise<Response> {
  const isDesktop = Boolean(getDesktopBridge()?.isDesktop)
  const canUseLocalProxy = isLocalAppOrigin()

  // Desktop: always go through Electron's net.fetch local proxy (zero CORS + respects OS VPN/proxy)
  if (isDesktop && canUseLocalProxy) {
    try {
      const res = await fetch(PROXY_PATH, buildProxyInit(targetUrl, init))
      return await unwrapProxyResponse(res)
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err
      throw friendlyNetworkError(targetUrl, err)
    }
  }

  // Browser / Vite dev: try direct fetch first; on CORS/network TypeError, transparently retry via Vite proxy
  try {
    return await fetch(targetUrl, init)
  } catch (directErr) {
    if ((directErr as Error)?.name === 'AbortError') throw directErr
    if (canUseLocalProxy) {
      try {
        const res = await fetch(PROXY_PATH, buildProxyInit(targetUrl, init))
        return await unwrapProxyResponse(res)
      } catch (proxyErr) {
        if ((proxyErr as Error)?.name === 'AbortError') throw proxyErr
        throw friendlyNetworkError(targetUrl, proxyErr)
      }
    }
    throw friendlyNetworkError(targetUrl, directErr)
  }
}
