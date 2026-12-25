import { useRef, useState, useSyncExternalStore } from 'react'
import {
  CheckCircle2,
  Database,
  Download,
  FolderOpen,
  FolderOutput,
  History,
  Music,
  Pause,
  Play,
  Plug,
  RefreshCw,
  RotateCcw,
  Server,
  SlidersHorizontal,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react'
import { AiModelConfigFields } from './AiModelConfigFields'
import {
  applyWorkspaceBackup,
  createWorkspaceBackup,
  formatBytesCompact,
  measureStorageOverview,
  parseWorkspaceBackup,
} from '../lib/backup'
import {
  getDesktopBridge,
  openDownloadFolder,
  pickDownloadFolder,
  saveExportFile,
} from '../lib/export'
import { musicBox } from '../lib/musicBox'
import {
  clearAllReadingStates,
  clearWorkspaceSession,
  loadReadingStateMap,
  loadWorkspaceSession,
} from '../lib/storage'
import { BUILTIN_TOOLS } from '../services/registry'
import type { AppSettings, BackendHealth } from '../types'

interface SettingsViewProps {
  settings: AppSettings
  backendHealth: BackendHealth
  onUpdateSettings: (next: AppSettings) => void
  onCheckHealth: () => Promise<void>
  isCheckingHealth: boolean
}

export function SettingsView({
  settings,
  backendHealth,
  onUpdateSettings,
  onCheckHealth,
  isCheckingHealth,
}: SettingsViewProps) {
  const [section, setSection] = useState<'general' | 'translation' | 'backend' | 'tools'>(
    'general',
  )
  const [savedHistoryCount, setSavedHistoryCount] = useState<number>(
    () => Object.keys(loadReadingStateMap()).length,
  )
  const [hasSavedSession, setHasSavedSession] = useState<boolean>(
    () => loadWorkspaceSession() !== null,
  )
  const [musicUploading, setMusicUploading] = useState(false)
  const [musicUploadNotice, setMusicUploadNotice] = useState<string | null>(null)
  const [backupBusy, setBackupBusy] = useState(false)
  const [backupStatus, setBackupStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  )
  const [storageInfo, setStorageInfo] = useState(() => measureStorageOverview())
  const musicInputRef = useRef<HTMLInputElement>(null)
  const backupInputRef = useRef<HTMLInputElement>(null)
  const musicState = useSyncExternalStore(
    (cb) => musicBox.subscribe(cb),
    () => musicBox.getState(),
  )
  const isDesktop = Boolean(getDesktopBridge()?.isDesktop)

  const handleExportBackup = async () => {
    setBackupBusy(true)
    setBackupStatus(null)
    try {
      const payload = await createWorkspaceBackup()
      const stamp = new Date().toISOString().slice(0, 10)
      const result = await saveExportFile({
        fileName: `QuickStart-backup-${stamp}.json`,
        content: JSON.stringify(payload, null, 2),
        mimeType: 'application/json;charset=utf-8',
        settings,
      })
      setBackupStatus({
        type: 'ok',
        text: result.savedPath
          ? `备份已保存至 ${result.savedPath}`
          : '备份文件已导出（不含 API Key）',
      })
    } catch (err) {
      setBackupStatus({
        type: 'err',
        text: err instanceof Error ? err.message : '导出备份失败',
      })
    } finally {
      setBackupBusy(false)
    }
  }

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setBackupBusy(true)
    setBackupStatus(null)
    try {
      const raw = await file.text()
      const parsed = parseWorkspaceBackup(raw)
      const summary = await applyWorkspaceBackup(parsed)
      setStorageInfo(measureStorageOverview())
      setBackupStatus({
        type: 'ok',
        text: `已恢复 ${summary.folders} 门课程、${summary.notes} 篇笔记、${summary.annotations} 条批注与 ${summary.memories} 条长期记忆，正在刷新界面...`,
      })
      window.setTimeout(() => window.location.reload(), 900)
    } catch (err) {
      setBackupStatus({
        type: 'err',
        text: err instanceof Error ? err.message : '导入备份失败',
      })
    } finally {
      setBackupBusy(false)
      e.target.value = ''
    }
  }

  const handleUploadMusic = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return
    setMusicUploading(true)
    setMusicUploadNotice(null)
    try {
      const added = await musicBox.addLocalTracks(files)
      if (added.length === 0) {
        setMusicUploadNotice('未识别到支持的音频文件')
      }
    } catch {
      setMusicUploadNotice('导入音频失败，请重试')
    } finally {
      setMusicUploading(false)
      e.target.value = ''
    }
  }

  const tabs = [
    { id: 'general', label: '常规与导出', icon: FolderOutput },
    { id: 'translation', label: '翻译与 OCR', icon: SlidersHorizontal },
    { id: 'backend', label: '本地服务连接', icon: Server },
    { id: 'tools', label: '引擎与扩展', icon: Plug },
  ] as const

  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      <div className="border-b border-zinc-800/90 pb-5">
        <h1 className="text-xl font-semibold tracking-tight text-zinc-100">系统设置</h1>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-12">
        {/* Left Navigation */}
        <nav className="space-y-1 md:col-span-3">
          {tabs.map((t) => {
            const Icon = t.icon
            const active = section === t.id
            return (
              <button
                key={t.id}
                onClick={() => setSection(t.id)}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                  active
                    ? 'bg-zinc-800/90 text-zinc-100'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            )
          })}
        </nav>

        {/* Right Panel */}
        <div className="space-y-5 md:col-span-9">
          {section === 'general' && (
            <>
            <div className="flex items-center justify-between gap-4 rounded-xl border border-zinc-800/90 bg-zinc-900/40 px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">外观主题</h2>
                <p className="mt-0.5 text-[11px] text-zinc-500">切换深色或浅色界面配色</p>
              </div>
              <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
                {(
                  [
                    { id: 'dark', label: '深色' },
                    { id: 'light', label: '浅色' },
                  ] as const
                ).map((opt) => {
                  const active = (settings.theme ?? 'dark') === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, theme: opt.id })}
                      className={`rounded-md px-3 py-1 font-medium transition-colors ${
                        active
                          ? 'bg-zinc-100 text-zinc-950'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-5 rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5">
              <div className="border-b border-zinc-800/80 pb-4">
                <h2 className="text-sm font-semibold text-zinc-100">默认下载与导出文件夹</h2>
              </div>

              <div className="space-y-3">
                <label className="block text-xs font-medium text-zinc-300">保存路径</label>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={settings.downloadDir}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, downloadDir: e.target.value })
                    }
                    placeholder={isDesktop ? '默认使用系统「下载」文件夹' : '点击右侧选择导出目录'}
                    className="min-w-[220px] flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-zinc-600"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const picked = await pickDownloadFolder(settings.downloadDir)
                      if (picked) {
                        onUpdateSettings({ ...settings, downloadDir: picked })
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-medium text-zinc-950 transition hover:bg-white"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    选择文件夹
                  </button>
                  {isDesktop && (
                    <button
                      type="button"
                      onClick={() => openDownloadFolder(settings.downloadDir)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
                    >
                      打开目录
                    </button>
                  )}
                  {settings.downloadDir && (
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, downloadDir: '' })}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-2.5 py-2 text-xs text-zinc-400 hover:text-zinc-200"
                      title="恢复默认目录"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      默认
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Background Running & Browsing State */}
            <div className="space-y-4 rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5">
              <div className="flex items-center justify-between border-b border-zinc-800/80 pb-4">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-zinc-400" />
                  <h2 className="text-sm font-semibold text-zinc-100">后台运行与浏览状态</h2>
                </div>
                <span className="text-[11px] text-zinc-500">已记录 {savedHistoryCount} 份文件</span>
              </div>

              <label
                className={`flex items-center justify-between gap-4 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-4 py-3 ${
                  isDesktop ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                }`}
              >
                <div>
                  <p className="text-xs font-medium text-zinc-100">
                    关闭窗口时隐藏到系统托盘
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {isDesktop
                      ? '点击关闭按钮后留在后台运行，保留当前页面、标签页和音乐播放，点击托盘图标即可恢复；右键托盘图标可彻底退出。'
                      : '仅桌面端支持后台驻留托盘。'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={!isDesktop}
                  checked={Boolean(settings.closeToTray)}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, closeToTray: e.target.checked })
                  }
                  className="h-4 w-4 shrink-0 rounded border-zinc-700 bg-zinc-900"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-4 py-3">
                <div>
                  <p className="text-xs font-medium text-zinc-100">
                    保留浏览状态与阅读位置
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    重新打开软件时自动恢复上次打开的标签页、所在页面，以及每份文件的页码、滚动位置与缩放比例。
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.rememberReadingState}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, rememberReadingState: e.target.checked })
                  }
                  className="h-4 w-4 shrink-0 rounded border-zinc-700 bg-zinc-900"
                />
              </label>

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  disabled={savedHistoryCount === 0 && !hasSavedSession}
                  onClick={() => {
                    clearAllReadingStates()
                    clearWorkspaceSession()
                    setSavedHistoryCount(0)
                    setHasSavedSession(false)
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-400 transition hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-35"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  清除浏览与阅读记录
                </button>
              </div>
            </div>

            {/* Local Music Library Management */}
            <div className="space-y-4 rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5">
              <div className="flex items-center justify-between border-b border-zinc-800/80 pb-4">
                <div className="flex items-center gap-2">
                  <Music className="h-4 w-4 text-zinc-400" />
                  <h2 className="text-sm font-semibold text-zinc-100">本地音乐列表</h2>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-zinc-500">
                    已上传 {musicState.tracks.length} 首
                  </span>
                  <button
                    type="button"
                    disabled={musicUploading}
                    onClick={() => musicInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-white disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {musicUploading ? '导入中...' : '上传音乐'}
                  </button>
                  <input
                    ref={musicInputRef}
                    type="file"
                    accept="audio/*,.mp3,.wav,.flac,.m4a,.ogg,.aac,.opus"
                    multiple
                    onChange={handleUploadMusic}
                    className="hidden"
                  />
                </div>
              </div>

              {musicUploadNotice && (
                <p className="text-xs text-amber-300">{musicUploadNotice}</p>
              )}

              {musicState.tracks.length === 0 ? (
                <p className="py-4 text-center text-xs text-zinc-500">
                  尚未上传音乐，支持 mp3、wav、flac、m4a 等常见音频格式；上传后会同步出现在顶栏播放列表中。
                </p>
              ) : (
                <div className="max-h-60 divide-y divide-zinc-800/70 overflow-y-auto rounded-lg border border-zinc-800/80 bg-zinc-950/60">
                  {musicState.tracks.map((track) => {
                    const isPlayingTrack =
                      musicState.trackPlaying && musicState.activeTrackId === track.id
                    const sizeMb = (track.sizeBytes / (1024 * 1024)).toFixed(1)
                    return (
                      <div
                        key={track.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => void musicBox.playTrack(track.id)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left text-zinc-200 transition hover:text-white"
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-zinc-300">
                            {isPlayingTrack ? (
                              <Pause className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Play className="h-3 w-3" />
                            )}
                          </span>
                          <span className="truncate font-medium" title={track.fileName}>
                            {track.title}
                          </span>
                        </button>
                        <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                          {sizeMb} MB
                        </span>
                        <button
                          type="button"
                          onClick={() => void musicBox.removeTrack(track.id)}
                          className="rounded-md p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-rose-300"
                          title="删除"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Workspace Backup & Storage Overview */}
            <div className="space-y-4 rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-4">
                <div className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-zinc-400" />
                  <h2 className="text-sm font-semibold text-zinc-100">数据备份与恢复</h2>
                </div>
                <span className="text-[11px] text-zinc-500">
                  本地配置占用 {formatBytesCompact(storageInfo.localStorageBytes)}
                  {storageInfo.memoryItems > 0 && storageInfo.memorySavedPercent > 0
                    ? `，记忆已压缩节省 ${storageInfo.memorySavedPercent}%`
                    : ''}
                </span>
              </div>

              <p className="text-xs leading-5 text-zinc-400">
                可一键打包导出全部课程目录、笔记、手绘草图、批注、阅读位置与长期记忆，用于换电脑或版本升级迁移。导出文件默认不包含 API Key。
              </p>

              {backupStatus && (
                <p
                  className={`text-xs ${
                    backupStatus.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {backupStatus.text}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => void handleExportBackup()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-medium text-zinc-950 transition hover:bg-white disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  导出备份
                </button>
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => backupInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-100 transition hover:bg-zinc-700 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  导入备份
                </button>
                <input
                  ref={backupInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportBackup}
                  className="hidden"
                />
              </div>
            </div>
            </>
          )}

          {section === 'translation' && (
            <div className="space-y-4 rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5">
              <div className="border-b border-zinc-800/80 pb-4">
                <h2 className="text-sm font-semibold text-zinc-100">翻译与 OCR 偏好</h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs text-zinc-400">划词翻译引擎</label>
                  <select
                    value={settings.translationProvider}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        translationProvider: e.target.value as AppSettings['translationProvider'],
                      })
                    }
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-zinc-600"
                  >
                    <option value="backend">本地离线服务</option>
                    <option value="free-google">Google 翻译</option>
                    <option value="free-mymemory">MyMemory</option>
                    <option value="openai-compatible">模型 API</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs text-zinc-400">目标语言</label>
                  <select
                    value={settings.targetLang}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        targetLang: e.target.value as AppSettings['targetLang'],
                      })
                    }
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-zinc-600"
                  >
                    <option value="zh-CN">简体中文</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs text-zinc-400">OCR 识别语言</label>
                <select
                  value={settings.ocrLanguage}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      ocrLanguage: e.target.value as AppSettings['ocrLanguage'],
                    })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-zinc-600"
                >
                  <option value="eng+chi_sim">中英混合</option>
                  <option value="eng">纯英文</option>
                  <option value="chi_sim">简体中文</option>
                </select>
              </div>

              <div className="space-y-3 border-t border-zinc-800/80 pt-4">
                <p className="text-xs font-medium text-zinc-300">模型 API</p>
                <AiModelConfigFields
                  baseUrl={settings.aiApiBaseUrl}
                  model={settings.aiModel}
                  apiKey={settings.aiApiKey}
                  onChange={(patch) =>
                    onUpdateSettings({
                      ...settings,
                      ...(patch.baseUrl !== undefined ? { aiApiBaseUrl: patch.baseUrl } : {}),
                      ...(patch.model !== undefined ? { aiModel: patch.model } : {}),
                      ...(patch.apiKey !== undefined ? { aiApiKey: patch.apiKey } : {}),
                    })
                  }
                />
              </div>
            </div>
          )}

          {section === 'backend' && (
            <div className="space-y-5 rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5">
              <div className="flex items-center justify-between border-b border-zinc-800/80 pb-4">
                <h2 className="text-sm font-semibold text-zinc-100">本地增强服务</h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                    backendHealth.online
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      backendHealth.online ? 'bg-emerald-400' : 'bg-zinc-500'
                    }`}
                  />
                  {backendHealth.online ? `已连接 (v${backendHealth.version})` : '未连接'}
                </span>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    服务地址
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={settings.backendUrl}
                      onChange={(e) =>
                        onUpdateSettings({ ...settings, backendUrl: e.target.value })
                      }
                      placeholder="http://localhost:8000"
                      className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-zinc-600"
                    />
                    <button
                      onClick={onCheckHealth}
                      disabled={isCheckingHealth}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isCheckingHealth ? 'animate-spin' : ''}`} />
                      检测
                    </button>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3.5 py-3">
                  <span className="text-xs font-medium text-zinc-200">
                    服务在线时优先启用本地解析与翻译
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.preferBackend}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, preferBackend: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-zinc-700 bg-zinc-900"
                  />
                </label>

                <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                  {(
                    [
                      ['documentParsing', '全格式文档解析'],
                      ['ocr', '高精度离线 OCR'],
                      ['translation', '本地高速翻译'],
                      ['annotationsStorage', '本地数据库同步'],
                    ] as const
                  ).map(([key, label]) => {
                    const ok = Boolean(backendHealth.online && backendHealth.capabilities?.[key])
                    return (
                      <div
                        key={key}
                        className="flex items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/50 px-3 py-2 text-xs text-zinc-300"
                      >
                        {ok ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-zinc-600" />
                        )}
                        <span>{label}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {section === 'tools' && (
            <div className="space-y-4 rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5">
              <div className="border-b border-zinc-800/80 pb-4">
                <h2 className="text-sm font-semibold text-zinc-100">已接入引擎</h2>
              </div>

              <div className="divide-y divide-zinc-800/70 rounded-lg border border-zinc-800/80 bg-zinc-950/60">
                {BUILTIN_TOOLS.map((tool) => (
                  <div key={tool.id} className="flex items-start justify-between gap-4 p-3.5 text-xs">
                    <div>
                      <span className="font-medium text-zinc-100">{tool.name}</span>
                      <p className="mt-1 text-zinc-400">{tool.description}</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-400">
                      {tool.mode === 'local-browser'
                        ? '内置'
                        : tool.mode === 'backend-api'
                          ? '本地服务'
                          : '在线'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
