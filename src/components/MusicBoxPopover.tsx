import {
  Headphones,
  Pause,
  Play,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AMBIENT_PRESETS, formatAudioTime, musicBox } from '../lib/musicBox'

type MusicTab = 'ambient' | 'local'

export function MusicBoxButton() {
  const state = useSyncExternalStore(
    (cb) => musicBox.subscribe(cb),
    () => musicBox.getState(),
  )

  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<MusicTab>('ambient')
  const [uploading, setUploading] = useState(false)
  const [uploadNotice, setUploadNotice] = useState<string | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const isPlaying = state.ambientPlaying || state.trackPlaying
  const activeTrack = state.tracks.find((t) => t.id === state.activeTrackId) ?? null
  const activeAmbient = AMBIENT_PRESETS.find((p) => p.id === state.ambientId) ?? null

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return
    setUploading(true)
    setUploadNotice(null)
    try {
      const added = await musicBox.addLocalTracks(files)
      if (added.length === 0) {
        setUploadNotice('未识别到支持的音频文件')
      }
    } catch {
      setUploadNotice('导入音频失败，请重试')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  return (
    <div ref={containerRef} className="qs-titlebar-no-drag relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
          open || isPlaying
            ? 'border-zinc-700 bg-zinc-800/90 text-zinc-100'
            : 'border-zinc-800/90 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
        }`}
        title={
          isPlaying
            ? `正在播放：${[
                state.ambientPlaying && activeAmbient ? activeAmbient.label : '',
                state.trackPlaying && activeTrack ? activeTrack.title : '',
              ]
                .filter(Boolean)
                .join('、')}`
            : '音乐盒'
        }
      >
        <Headphones className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">音乐盒</span>
        {isPlaying && (
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div
          className="qs-titlebar-no-drag absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-xl border border-zinc-800 bg-[#10131a] text-zinc-100 shadow-2xl shadow-black/75"
          role="dialog"
          aria-label="音乐盒"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-2.5">
            <span className="text-xs font-semibold text-zinc-100">音乐盒</span>
            <div className="flex items-center gap-1.5">
              {isPlaying && (
                <button
                  type="button"
                  onClick={() => musicBox.pauseAll()}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900/80 px-2 py-1 text-[11px] text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
                  title="暂停全部播放"
                >
                  <Pause className="h-3 w-3" />
                  暂停
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
                title="关闭"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Segmented Tabs */}
          <div className="grid grid-cols-2 gap-1 border-b border-zinc-800/80 bg-[#0c0e12] p-1.5">
            <button
              type="button"
              onClick={() => setTab('ambient')}
              className={`rounded-md py-1.5 text-xs font-medium transition ${
                tab === 'ambient'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              白噪音
              {state.ambientPlaying && (
                <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 align-middle" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('local')}
              className={`rounded-md py-1.5 text-xs font-medium transition ${
                tab === 'local'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              本地音乐
              {state.trackPlaying && (
                <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 align-middle" />
              )}
            </button>
          </div>

          {/* Tab Body */}
          {tab === 'ambient' ? (
            <div className="space-y-4 p-4">
              <div className="grid grid-cols-3 gap-2">
                {AMBIENT_PRESETS.map((preset) => {
                  const active = state.ambientId === preset.id && state.ambientPlaying
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => musicBox.toggleAmbient(preset.id)}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                        active
                          ? 'border-zinc-300 bg-zinc-100 text-zinc-950'
                          : 'border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-800/80 hover:text-zinc-100'
                      }`}
                    >
                      {active ? (
                        <Pause className="h-3 w-3 shrink-0" />
                      ) : (
                        <Play className="h-3 w-3 shrink-0 opacity-70" />
                      )}
                      <span>{preset.label}</span>
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <Volume2 className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={state.ambientVolume}
                  onChange={(e) => musicBox.setAmbientVolume(Number(e.target.value))}
                  aria-label="白噪音音量"
                  className="h-1 flex-1 cursor-pointer accent-zinc-200"
                />
                <span className="w-8 text-right font-mono text-[11px] text-zinc-400">
                  {Math.round(state.ambientVolume * 100)}%
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col">
              {/* Upload bar */}
              <div className="flex items-center justify-between border-b border-zinc-800/60 px-4 py-2.5">
                <span className="text-[11px] text-zinc-500">
                  {state.tracks.length > 0 ? `已导入 ${state.tracks.length} 首` : '本地列表'}
                </span>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800 disabled:opacity-50"
                >
                  <Upload className="h-3 w-3" />
                  {uploading ? '导入中...' : '上传音乐'}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.flac,.m4a,.ogg,.aac,.opus"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              {uploadNotice && (
                <div className="border-b border-zinc-800/60 bg-zinc-900/60 px-4 py-1.5 text-[11px] text-amber-300">
                  {uploadNotice}
                </div>
              )}

              {/* Track List */}
              <div className="max-h-44 overflow-y-auto divide-y divide-zinc-800/50">
                {state.tracks.length === 0 ? (
                  <p className="px-4 py-7 text-center text-xs leading-5 text-zinc-500">
                    尚未上传音乐，支持 mp3、wav、flac、m4a 等常见音频格式。
                  </p>
                ) : (
                  state.tracks.map((track) => {
                    const isCurrent = state.activeTrackId === track.id
                    const isCurrentPlaying = isCurrent && state.trackPlaying
                    return (
                      <div
                        key={track.id}
                        onClick={() => void musicBox.playTrack(track.id)}
                        className={`group flex cursor-pointer items-center gap-2.5 px-4 py-2 text-xs transition ${
                          isCurrent
                            ? 'bg-zinc-800/70 text-zinc-100'
                            : 'text-zinc-300 hover:bg-zinc-900/70'
                        }`}
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-900/80 text-zinc-300">
                          {isCurrentPlaying ? (
                            <Pause className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Play className="h-3 w-3" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1 truncate" title={track.fileName}>
                          {track.title}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void musicBox.removeTrack(track.id)
                          }}
                          className="rounded p-1 text-zinc-600 opacity-0 transition hover:bg-zinc-800 hover:text-zinc-200 group-hover:opacity-100"
                          title="从列表移除"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )
                  })
                )}
              </div>

              {/* Player Controls */}
              {state.tracks.length > 0 && (
                <div className="space-y-2.5 border-t border-zinc-800/80 bg-[#0c0e12] px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-zinc-200">
                      {activeTrack ? activeTrack.title : state.tracks[0]?.title}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                      {formatAudioTime(state.trackCurrentTime)} /{' '}
                      {formatAudioTime(state.trackDuration)}
                    </span>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={state.trackDuration > 0 ? state.trackDuration : 1}
                    step={0.5}
                    value={Math.min(state.trackCurrentTime, state.trackDuration || 0)}
                    disabled={!activeTrack || state.trackDuration <= 0}
                    onChange={(e) => musicBox.seekTrack(Number(e.target.value))}
                    aria-label="播放进度"
                    className="h-1 w-full cursor-pointer accent-zinc-200 disabled:cursor-default disabled:opacity-40"
                  />

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void musicBox.playPrevTrack()}
                        className="rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                        title="上一首"
                      >
                        <SkipBack className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => musicBox.toggleTrackPlayback()}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-100 text-zinc-950 transition hover:bg-white"
                        title={state.trackPlaying ? '暂停' : '播放'}
                      >
                        {state.trackPlaying ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="ml-0.5 h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void musicBox.playNextTrack()}
                        className="rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                        title="下一首"
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => musicBox.toggleLoopMode()}
                        className="rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                        title={state.loopMode === 'single' ? '单曲循环' : '列表循环'}
                      >
                        {state.loopMode === 'single' ? (
                          <Repeat1 className="h-3.5 w-3.5 text-zinc-100" />
                        ) : (
                          <Repeat className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="flex w-24 items-center gap-1.5">
                      <Volume2 className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={state.trackVolume}
                        onChange={(e) => musicBox.setTrackVolume(Number(e.target.value))}
                        aria-label="音乐音量"
                        className="h-1 flex-1 cursor-pointer accent-zinc-200"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
