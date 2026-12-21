import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  net,
  session,
  shell,
  Tray,
} from 'electron'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { McpClientManager } from './mcpClient.mjs'
import { LocalOnnxRagService } from './ragService.mjs'
import { LocalTtsService } from './ttsService.mjs'
import {
  addAnkiCard,
  checkAnkiStatus,
  exportNoteToObsidianVault,
  fetchUrlBase64,
  fetchUrlText,
  lookupWikipedia,
  searchArxiv,
  searchLocalObsidianVault,
  selectLocalVaultDir,
  setConnectorFetch,
} from './connectorService.mjs'

const execFileAsync = promisify(execFile)

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const PREFERRED_PORT = 41730
const DIST_DIR = path.resolve(__dirname, '..', 'dist')
const ICON_PATH = path.resolve(__dirname, '..', 'build', 'icon.png')
const LOG_FILE = path.join(os.tmpdir(), 'quickstart-desktop.log')

function log(msg) {
  try {
    fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${msg}\n`)
  } catch {
    // Ignore log failures
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

let staticServer = null
let mainWindow = null
let configuredDownloadDir = ''
let ragService = null
let mcpManager = null
let ttsService = null
let closeToTray = false
let isQuitting = false
let appTray = null

function resolveIconPath() {
  const unpacked = ICON_PATH.replace('app.asar', 'app.asar.unpacked')
  if (fs.existsSync(unpacked)) return unpacked
  if (fs.existsSync(ICON_PATH)) return ICON_PATH
  return ''
}

function showMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  } else {
    void createWindow()
  }
}

function ensureTray() {
  if (appTray && !appTray.isDestroyed()) return
  const iconPath = resolveIconPath()
  if (!iconPath) return
  try {
    let icon = nativeImage.createFromPath(iconPath)
    if (!icon.isEmpty()) {
      const size = process.platform === 'darwin' ? 18 : 16
      icon = icon.resize({ width: size, height: size, quality: 'best' })
    }
    appTray = new Tray(icon)
    appTray.setToolTip('QuickStart')
    appTray.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: '显示 QuickStart',
          click: () => showMainWindow(),
        },
        { type: 'separator' },
        {
          label: '退出 QuickStart',
          click: () => {
            isQuitting = true
            app.quit()
          },
        },
      ]),
    )
    appTray.on('click', () => showMainWindow())
    appTray.on('double-click', () => showMainWindow())
  } catch (err) {
    log(`ensureTray failed: ${err?.message || err}`)
  }
}

function destroyTray() {
  if (appTray && !appTray.isDestroyed()) {
    try {
      appTray.destroy()
    } catch {
      // Ignore tray destroy error
    }
  }
  appTray = null
}

function getTtsService() {
  if (!ttsService) {
    ttsService = new LocalTtsService()
  }
  return ttsService
}

function getRagService() {
  if (!ragService) {
    ragService = new LocalOnnxRagService({
      userDataDir: app.getPath('userData'),
      appDir: path.resolve(__dirname, '..'),
      resourcesPath: process.resourcesPath,
      log,
    })
  }
  return ragService
}

function getMcpManager() {
  if (!mcpManager) {
    mcpManager = new McpClientManager({
      userDataDir: app.getPath('userData'),
      log,
      fetchImpl: (url, init) => net.fetch(url, init),
    })
  }
  return mcpManager
}

function sanitizeFileName(name) {
  return String(name || 'export.txt').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
}

function registerIpcHandlers() {
  ipcMain.handle('quickstart:rag-status', async () => {
    try {
      return getRagService().getStatus()
    } catch {
      return { available: false, loaded: false, cachedVectors: 0 }
    }
  })

  ipcMain.handle('quickstart:rag-search', async (_, payload) => {
    try {
      return await getRagService().search(payload)
    } catch (err) {
      log(`rag-search failed: ${err?.message || err}`)
      return { ok: false, available: false, results: [], error: err?.message || String(err) }
    }
  })

  ipcMain.handle('quickstart:mcp-get-config', async () => {
    try {
      return getMcpManager().getConfig()
    } catch {
      return { servers: [] }
    }
  })

  ipcMain.handle('quickstart:mcp-save-config', async (_, nextConfig) => {
    return await getMcpManager().saveConfig(nextConfig)
  })

  ipcMain.handle('quickstart:mcp-list-tools', async () => {
    try {
      return await getMcpManager().listAllTools()
    } catch (err) {
      log(`mcp-list-tools failed: ${err?.message || err}`)
      return []
    }
  })

  ipcMain.handle('quickstart:mcp-call-tool', async (_, payload) => {
    try {
      const { namespacedName, args } = payload || {}
      return await getMcpManager().callTool(namespacedName, args || {})
    } catch (err) {
      return { ok: false, text: err?.message || String(err), isError: true }
    }
  })

  ipcMain.handle('quickstart:mcp-statuses', async () => {
    try {
      return getMcpManager().getStatuses()
    } catch {
      return []
    }
  })

  ipcMain.handle('quickstart:tts-synthesize', async (_, payload) => {
    try {
      return await getTtsService().synthesize(payload || {})
    } catch (err) {
      log(`tts-synthesize failed: ${err?.message || err}`)
      return { ok: false, error: err?.message || String(err) }
    }
  })

  ipcMain.handle('quickstart:set-theme', async (_, theme) => {
    const mode = theme === 'light' ? 'light' : 'dark'
    try {
      nativeTheme.themeSource = mode
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setBackgroundColor(mode === 'light' ? '#ffffff' : '#0c0e12')
        if (process.platform !== 'darwin' && typeof mainWindow.setTitleBarOverlay === 'function') {
          mainWindow.setTitleBarOverlay({
            color: mode === 'light' ? '#ffffff' : '#090b0f',
            symbolColor: mode === 'light' ? '#18181b' : '#a1a1aa',
            height: 47,
          })
        }
      }
      return { ok: true }
    } catch {
      return { ok: false }
    }
  })

  ipcMain.handle('quickstart:set-close-to-tray', async (_, enabled) => {
    closeToTray = Boolean(enabled)
    if (closeToTray) {
      ensureTray()
    } else {
      destroyTray()
    }
    return { ok: true, enabled: closeToTray }
  })

  ipcMain.handle('quickstart:fetch-url-text', async (_, url) => {
    try {
      return await fetchUrlText(url)
    } catch (err) {
      return { ok: false, error: err?.message || String(err) }
    }
  })

  ipcMain.handle('quickstart:fetch-url-base64', async (_, url) => {
    try {
      return await fetchUrlBase64(url)
    } catch (err) {
      return { ok: false, error: err?.message || String(err) }
    }
  })

  ipcMain.handle('quickstart:connector-arxiv-search', async (_, payload) => {
    try {
      return await searchArxiv(payload?.query, payload?.maxResults)
    } catch (err) {
      return { ok: false, items: [], error: err?.message || String(err) }
    }
  })

  ipcMain.handle('quickstart:connector-wiki-lookup', async (_, payload) => {
    try {
      return await lookupWikipedia(payload?.query, payload?.lang)
    } catch (err) {
      return { ok: false, found: false, error: err?.message || String(err) }
    }
  })

  ipcMain.handle('quickstart:connector-obsidian-select', async (_, currentDir) => {
    try {
      return await selectLocalVaultDir(dialog, mainWindow, currentDir)
    } catch {
      return null
    }
  })

  ipcMain.handle('quickstart:connector-obsidian-search', async (_, payload) => {
    try {
      return await searchLocalObsidianVault(payload?.vaultDir, payload?.query, payload?.limit)
    } catch (err) {
      return { ok: false, items: [], error: err?.message || String(err) }
    }
  })

  ipcMain.handle('quickstart:connector-obsidian-export', async (_, payload) => {
    try {
      return await exportNoteToObsidianVault(
        payload?.vaultDir,
        payload?.subFolder,
        payload?.fileName,
        payload?.content,
      )
    } catch (err) {
      return { ok: false, error: err?.message || String(err) }
    }
  })

  ipcMain.handle('quickstart:connector-anki-status', async (_, endpoint) => {
    return checkAnkiStatus(endpoint)
  })

  ipcMain.handle('quickstart:connector-anki-add', async (_, payload) => {
    try {
      return await addAnkiCard(payload || {})
    } catch (err) {
      return { ok: false, error: err?.message || String(err) }
    }
  })

  ipcMain.handle('quickstart:select-download-dir', async (_, currentDir) => {
    const result = await dialog.showOpenDialog(mainWindow ?? undefined, {
      title: '选择默认下载与导出文件夹',
      defaultPath: currentDir && fs.existsSync(currentDir) ? currentDir : app.getPath('downloads'),
      properties: ['openDirectory', 'createDirectory'],
    })
    if (result.canceled || !result.filePaths.length) return null
    configuredDownloadDir = result.filePaths[0]
    return configuredDownloadDir
  })

  ipcMain.handle('quickstart:set-download-dir', async (_, dir) => {
    configuredDownloadDir = typeof dir === 'string' ? dir.trim() : ''
    return { ok: true, dir: configuredDownloadDir }
  })

  ipcMain.handle('quickstart:open-folder', async (_, dir) => {
    const target = dir && String(dir).trim() ? String(dir).trim() : app.getPath('downloads')
    if (!fs.existsSync(target)) {
      fs.mkdirSync(target, { recursive: true })
    }
    await shell.openPath(target)
    return { ok: true, dir: target }
  })

  ipcMain.handle('quickstart:save-file', async (_, payload) => {
    const { dir, fileName, content, isBase64 } = payload || {}
    const targetDir =
      (dir && String(dir).trim()) || configuredDownloadDir || app.getPath('downloads')
    fs.mkdirSync(targetDir, { recursive: true })

    const safeName = sanitizeFileName(fileName)
    const fullPath = path.join(targetDir, safeName)

    if (isBase64) {
      const stripped = String(content || '').replace(/^data:[^;]+;base64,/, '')
      fs.writeFileSync(fullPath, Buffer.from(stripped, 'base64'))
    } else {
      fs.writeFileSync(fullPath, String(content ?? ''), 'utf8')
    }
    return { ok: true, savedPath: fullPath }
  })

  ipcMain.handle('quickstart:convert-office-to-pdf', async (_, payload) => {
    const { fileName, base64Data } = payload || {}
    const safeName = sanitizeFileName(fileName || 'document.pptx')
    const ext = path.extname(safeName).toLowerCase()
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qs-conv-'))
    const inputPath = path.join(tempDir, safeName)
    const outputPath = path.join(tempDir, `${path.basename(safeName, ext)}.pdf`)

    try {
      const rawB64 = String(base64Data || '').replace(/^data:[^;]+;base64,/, '')
      fs.writeFileSync(inputPath, Buffer.from(rawB64, 'base64'))

      // 1. On Windows, try silent Microsoft Office COM automation first (highest fidelity)
      if (process.platform === 'win32') {
        let psScript = ''
        if (ext === '.ppt' || ext === '.pptx') {
          psScript = `
$ErrorActionPreference = 'Stop'
$app = New-Object -ComObject PowerPoint.Application
try {
  $pres = $app.Presentations.Open($env:QS_IN, $true, $false, $false)
  $pres.SaveAs($env:QS_OUT, 32)
  $pres.Close()
} finally {
  $app.Quit()
}
`
        } else if (ext === '.doc' || ext === '.docx') {
          psScript = `
$ErrorActionPreference = 'Stop'
$app = New-Object -ComObject Word.Application
$app.Visible = $false
$app.DisplayAlerts = 0
try {
  $doc = $app.Documents.Open($env:QS_IN, $false, $true)
  $doc.ExportAsFixedFormat($env:QS_OUT, 17)
  $doc.Close($false)
} finally {
  $app.Quit()
}
`
        } else if (ext === '.xls' || ext === '.xlsx') {
          psScript = `
$ErrorActionPreference = 'Stop'
$app = New-Object -ComObject Excel.Application
$app.Visible = $false
$app.DisplayAlerts = $false
try {
  $wb = $app.Workbooks.Open($env:QS_IN, 0, $true)
  $wb.ExportAsFixedFormat(0, $env:QS_OUT)
  $wb.Close($false)
} finally {
  $app.Quit()
}
`
        }

        if (psScript) {
          try {
            await execFileAsync(
              'powershell.exe',
              ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
              {
                timeout: 60000,
                windowsHide: true,
                env: { ...process.env, QS_IN: inputPath, QS_OUT: outputPath },
              },
            )
            if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 0) {
              const pdfBase64 = fs.readFileSync(outputPath).toString('base64')
              return { ok: true, pdfBase64, engine: 'Microsoft Office' }
            }
          } catch (officeErr) {
            log(`Office COM convert skipped: ${officeErr?.message || officeErr}`)
          }
        }
      }

      // 2. Fallback: Try LibreOffice headless (Windows / macOS / Linux)
      const sofficeCandidates =
        process.platform === 'darwin'
          ? ['/Applications/LibreOffice.app/Contents/MacOS/soffice', 'soffice']
          : process.platform === 'win32'
            ? [
                'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
                'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
                'soffice',
              ]
            : ['soffice', 'libreoffice']

      for (const bin of sofficeCandidates) {
        if (bin.includes(path.sep) && !fs.existsSync(bin)) continue
        try {
          await execFileAsync(bin, ['--headless', '--convert-to', 'pdf', '--outdir', tempDir, inputPath], {
            timeout: 60000,
            windowsHide: true,
          })
          if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 0) {
            const pdfBase64 = fs.readFileSync(outputPath).toString('base64')
            return { ok: true, pdfBase64, engine: 'LibreOffice' }
          }
        } catch (loErr) {
          log(`LibreOffice convert attempt (${bin}) failed: ${loErr?.message || loErr}`)
        }
      }

      return {
        ok: false,
        error: '未检测到本机 Microsoft Office 或 LibreOffice，已切换至内置轻量转换',
      }
    } catch (err) {
      return { ok: false, error: err?.message || String(err) }
    } finally {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true })
      } catch {
        // Ignore cleanup errors
      }
    }
  })

  ipcMain.handle('quickstart:render-html-to-pdf', async (_, payload) => {
    const { html, landscape } = payload || {}
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qs-htmlpdf-'))
    const htmlPath = path.join(tempDir, 'render.html')
    let hiddenWin = null
    try {
      fs.writeFileSync(htmlPath, String(html || ''), 'utf8')
      hiddenWin = new BrowserWindow({
        show: false,
        width: landscape ? 1280 : 900,
        height: landscape ? 720 : 1200,
        webPreferences: {
          sandbox: false,
          contextIsolation: true,
        },
      })
      await hiddenWin.loadFile(htmlPath)
      // Wait briefly for web fonts & KaTeX layout
      await new Promise((r) => setTimeout(r, 250))
      const pdfBuffer = await hiddenWin.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        landscape: Boolean(landscape),
        margins: { top: 0.45, bottom: 0.45, left: 0.45, right: 0.45 },
      })
      return { ok: true, pdfBase64: pdfBuffer.toString('base64'), engine: '内置渲染引擎' }
    } catch (err) {
      return { ok: false, error: err?.message || String(err) }
    } finally {
      if (hiddenWin && !hiddenWin.isDestroyed()) hiddenWin.close()
      try {
        fs.rmSync(tempDir, { recursive: true, force: true })
      } catch {
        // Ignore cleanup
      }
    }
  })
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')

        // Local-only streaming proxy for BYOK LLM APIs (eliminates CORS & inherits OS proxy/VPN via Electron net.fetch)
        if (reqUrl.pathname === '/__qs_api_proxy') {
          const remote = req.socket?.remoteAddress || ''
          if (remote && !/^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(remote)) {
            res.writeHead(403)
            res.end('Forbidden')
            return
          }
          const rawTarget = req.headers['x-qs-target-url']
          const targetUrl = Array.isArray(rawTarget) ? rawTarget[0] : rawTarget
          let parsed
          try {
            parsed = new URL(String(targetUrl || '').trim())
            if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
              throw new Error('Unsupported protocol')
            }
          } catch {
            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' })
            res.end(JSON.stringify({ error: '无效的目标接口地址' }))
            return
          }

          const upstreamController = new AbortController()
          const onClientClose = () => {
            if (!res.writableEnded) upstreamController.abort()
          }
          res.on('close', onClientClose)

          try {
            const chunks = []
            for await (const chunk of req) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
            }
            const bodyBuf = chunks.length > 0 ? Buffer.concat(chunks) : undefined

            const forwardHeaders = {}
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

            const upstream = await net.fetch(parsed.toString(), {
              method: req.method || 'GET',
              headers: forwardHeaders,
              body: req.method && req.method !== 'GET' && req.method !== 'HEAD' ? bodyBuf : undefined,
              signal: upstreamController.signal,
            })

            const respHeaders = { 'Cache-Control': 'no-cache' }
            const ct = upstream.headers.get('content-type')
            if (ct) respHeaders['Content-Type'] = ct
            res.writeHead(upstream.status, respHeaders)

            if (!upstream.body) {
              res.end()
              return
            }
            const nodeStream = Readable.fromWeb(upstream.body)
            nodeStream.on('error', (streamErr) => {
              if (streamErr?.name !== 'AbortError') {
                log(`LLM proxy stream error (${parsed.host}): ${streamErr?.message || streamErr}`)
              }
              if (!res.writableEnded) res.end()
            })
            nodeStream.pipe(res)
          } catch (proxyErr) {
            if (upstreamController.signal.aborted || proxyErr?.name === 'AbortError') {
              if (!res.writableEnded) res.end()
              return
            }
            const detail = proxyErr?.cause?.code || proxyErr?.message || String(proxyErr)
            log(`LLM proxy error (${parsed.host}): ${detail}`)
            if (!res.headersSent) {
              res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' })
              res.end(JSON.stringify({ error: detail, host: parsed.host }))
            } else if (!res.writableEnded) {
              res.end()
            }
          } finally {
            res.off('close', onClientClose)
          }
          return
        }

        const decodedPath = decodeURIComponent(reqUrl.pathname)
        const safeRelPath = path.normalize(decodedPath).replace(/^(\.\.(\/|\\|$))+/, '')
        let filePath = path.join(DIST_DIR, safeRelPath === '/' ? 'index.html' : safeRelPath)

        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          filePath = path.join(DIST_DIR, 'index.html')
        }

        const ext = path.extname(filePath).toLowerCase()
        const mime = MIME_TYPES[ext] || 'application/octet-stream'
        const stat = fs.statSync(filePath)

        res.writeHead(200, {
          'Content-Type': mime,
          'Content-Length': stat.size,
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
        })
        fs.createReadStream(filePath).pipe(res)
      } catch (err) {
        log(`HTTP error: ${err?.message || err}`)
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end(`QuickStart static server error: ${err?.message || err}`)
      }
    })

    const listenOnPort = (port) => {
      server.once('error', (err) => {
        if (err && err.code === 'EADDRINUSE' && port === PREFERRED_PORT) {
          listenOnPort(0)
        } else {
          reject(err)
        }
      })

      server.listen(port, '127.0.0.1', () => {
        const addr = server.address()
        const boundPort = typeof addr === 'object' && addr ? addr.port : port
        staticServer = server
        log(`Static server listening at http://127.0.0.1:${boundPort}`)
        resolve(`http://127.0.0.1:${boundPort}`)
      })
    }

    listenOnPort(PREFERRED_PORT)
  })
}

function configureAppMenu() {
  if (process.platform === 'darwin') {
    const template = [
      {
        label: app.name,
        submenu: [
          { role: 'about', label: '关于 QuickStart' },
          { type: 'separator' },
          { role: 'hide', label: '隐藏 QuickStart' },
          { role: 'hideOthers', label: '隐藏其他' },
          { role: 'unhide', label: '全部显示' },
          { type: 'separator' },
          { role: 'quit', label: '退出 QuickStart' },
        ],
      },
      {
        label: '编辑',
        submenu: [
          { role: 'undo', label: '撤销' },
          { role: 'redo', label: '重做' },
          { type: 'separator' },
          { role: 'cut', label: '剪切' },
          { role: 'copy', label: '复制' },
          { role: 'paste', label: '粘贴' },
          { role: 'selectAll', label: '全选' },
        ],
      },
      {
        label: '窗口',
        submenu: [
          { role: 'minimize', label: '最小化' },
          { role: 'zoom', label: '缩放' },
          { role: 'close', label: '关闭窗口' },
        ],
      },
    ]
    Menu.setApplicationMenu(Menu.buildFromTemplate(template))
  } else {
    Menu.setApplicationMenu(null)
  }
}

async function createWindow() {
  try {
    const devUrl = process.env.QUICKSTART_DEV_URL
    const startUrl = devUrl || (await startStaticServer())

    configureAppMenu()
    nativeTheme.themeSource = 'dark'

    session.defaultSession.on('will-download', (_, item) => {
      if (configuredDownloadDir) {
        try {
          fs.mkdirSync(configuredDownloadDir, { recursive: true })
          const safeName = sanitizeFileName(item.getFilename())
          item.setSavePath(path.join(configuredDownloadDir, safeName))
        } catch (err) {
          log(`will-download setSavePath failed: ${err?.message || err}`)
        }
      }
    })

    mainWindow = new BrowserWindow({
      width: 1360,
      height: 860,
      minWidth: 960,
      minHeight: 640,
      title: 'QuickStart',
      backgroundColor: '#0c0e12',
      autoHideMenuBar: true,
      ...(process.platform === 'darwin'
        ? { titleBarStyle: 'hiddenInset' }
        : {
            titleBarStyle: 'hidden',
            titleBarOverlay: {
              color: '#090b0f',
              symbolColor: '#a1a1aa',
              height: 47,
            },
          }),
      show: true,
      ...(resolveIconPath() ? { icon: resolveIconPath() } : {}),
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    })

    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('http://') || url.startsWith('https://')) {
        shell.openExternal(url)
      }
      return { action: 'deny' }
    })

    mainWindow.on('close', (event) => {
      if (closeToTray && !isQuitting) {
        event.preventDefault()
        ensureTray()
        mainWindow.hide()
      }
    })

    mainWindow.on('closed', () => {
      mainWindow = null
    })

    await mainWindow.loadURL(startUrl)
    mainWindow.show()
    mainWindow.focus()
  } catch (err) {
    log(`createWindow failed: ${err?.stack || err}`)
  }
}

process.on('uncaughtException', (err) => {
  log(`uncaughtException: ${err?.stack || err}`)
})

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showMainWindow()
  })

  app.whenReady().then(() => {
    setConnectorFetch((url, init) => net.fetch(url, init))
    registerIpcHandlers()
    createWindow()
  })

  app.on('before-quit', () => {
    isQuitting = true
    destroyTray()
    if (ragService) void ragService.unload()
    if (mcpManager) void mcpManager.shutdownAll()
  })

  app.on('window-all-closed', () => {
    if (ragService) {
      void ragService.unload()
    }
    if (mcpManager) {
      void mcpManager.shutdownAll()
    }
    if (staticServer) {
      staticServer.close()
      staticServer = null
    }
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })

  app.on('activate', () => {
    showMainWindow()
  })
}
