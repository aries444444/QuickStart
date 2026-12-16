import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from 'electron'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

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

function sanitizeFileName(name) {
  return String(name || 'export.txt').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
}

function registerIpcHandlers() {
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
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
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
      show: true,
      ...(fs.existsSync(ICON_PATH) ? { icon: ICON_PATH } : {}),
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
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    } else {
      createWindow()
    }
  })

  app.whenReady().then(() => {
    registerIpcHandlers()
    createWindow()
  })

  app.on('window-all-closed', () => {
    if (staticServer) {
      staticServer.close()
      staticServer = null
    }
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
}
