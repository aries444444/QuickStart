import {
  ListOrdered,
  Paperclip,
  Pause,
  Play,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Volume2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AMBIENT_PRESETS, formatAudioTime, musicBox, type MusicLoopMode } from '../lib/musicBox'

interface PlaylistItem {
  key: string
  kind: 'ambient' | 'track'
  title: string
}

const LOOP_MODE_META: Record<MusicLoopMode, { label: string }> = {
  order: { label: '顺序播放' },
  list: { label: '列表循环' },
  single: { label: '单曲循环' },
}

export function MusicBoxButton() {
  const state = useSyncExternalStore(
    (cb) => musicBox.subscribe(cb),
    () => musicBox.getState(),
  )

  const [open, setOpen] = useState(false)
  // Snapshot recent order when popover opens so clicking a track doesn't jump rows mid-click
  const [recentSnapshot, setRecentSnapshot] = useState<string[]>([])
  const containerRef = useRef<HTMLDivElement>(null)

  const isPlaying = state.ambientPlaying || state.trackPlaying
  const isAmbientActive =
    state.ambientPlaying || Boolean(state.activeItemKey?.startsWith('ambient:'))
  const activeVolume = isAmbientActive ? state.ambientVolume : state.trackVolume

  const allItemsMap = useMemo(() => {
    const map = new Map<string, PlaylistItem>()
    for (const preset of AMBIENT_PRESETS) {
      map.set(`ambient:${preset.id}`, {
        key: `ambient:${preset.id}`,
        kind: 'ambient',
        title: preset.label,
      })
    }
    for (const track of state.tracks) {
      map.set(`track:${track.id}`, {
        key: `track:${track.id}`,
        kind: 'track',
        title: track.title,
      })
    }
    return map
  }, [state.tracks])

  const playlist = useMemo(() => {
    const seen = new Set<string>()
    const ordered: PlaylistItem[] = []
    // Recently played items first
    for (const key of recentSnapshot) {
      const item = allItemsMap.get(key)
      if (item && !seen.has(key)) {
        seen.add(key)
        ordered.push(item)
      }
    }
    // Remaining local tracks, then white noise presets
    for (const track of state.tracks) {
      const key = `track:${track.id}`
      const item = allItemsMap.get(key)
      if (item && !seen.has(key)) {
        seen.add(key)
        ordered.push(item)
      }
    }
    for (const preset of AMBIENT_PRESETS) {
      const key = `ambient:${preset.id}`
      const item = allItemsMap.get(key)
      if (item && !seen.has(key)) {
        seen.add(key)
        ordered.push(item)
      }
    }
    return ordered
  }, [allItemsMap, recentSnapshot, state.tracks])

  const activeItem = state.activeItemKey ? allItemsMap.get(state.activeItemKey) ?? null : null
  const loopMeta = LOOP_MODE_META[state.loopMode]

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

  const handleToggleOpen = () => {
    setOpen((prev) => {
      const next = !prev
      if (next) {
        setRecentSnapshot(musicBox.getState().recentKeys)
      }
      return next
    })
  }

  return (
    <div ref={containerRef} className="qs-titlebar-no-drag relative">
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-label="音乐盒"
        title={isPlaying && activeItem ? `正在播放：${activeItem.title}` : '音乐盒'}
        className={`relative inline-flex h-6 w-6 items-center justify-center rounded-md border transition ${
          open || isPlaying
            ? 'border-zinc-700 bg-zinc-800/90 text-zinc-100'
            : 'border-zinc-800/90 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
        }`}
      >
        <Paperclip className="h-3 w-3" />
        {isPlaying && (
          <span
            className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400"
            aria-hidden="true"
          />
        )}
      </button>

      {open && (
        <div
          className="qs-titlebar-no-drag absolute right-0 top-full z-50 mt-2 w-[296px] overflow-hidden rounded-xl border border-zinc-800 bg-[#10131a] text-zinc-100 shadow-2xl shadow-black/75"
          role="dialog"
          aria-label="播放列表"
        >
          {/* Playlist */}
          <div className="max-h-56 divide-y divide-zinc-800/50 overflow-y-auto">
            {playlist.map((item) => {
              const isCurrent = state.activeItemKey === item.key
              const isItemPlaying =
                (item.kind === 'ambient' &&
                  state.ambientPlaying &&
                  `ambient:${state.ambientId}` === item.key) ||
                (item.kind === 'track' &&
                  state.trackPlaying &&
                  `track:${state.activeTrackId}` === item.key)

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => musicBox.playItemByKey(item.key)}
                  className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs transition ${
                    isCurrent
                      ? 'bg-zinc-800/70 text-zinc-100'
                      : 'text-zinc-300 hover:bg-zinc-900/70'
                  }`}
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-900/80 text-zinc-300">
                    {isItemPlaying ? (
                      <Pause className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Play className="h-3 w-3" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{item.title}</span>
                  <span className="shrink-0 text-[10px] text-zinc-500">
                    {item.kind === 'ambient' ? '白噪音' : '本地'}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Compact Playback Controls */}
          <div className="space-y-2 border-t border-zinc-800/80 bg-[#0c0e12] px-3.5 py-2.5">
            {!isAmbientActive && state.activeTrackId && (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] font-medium text-zinc-200">
                    {activeItem?.title ?? ''}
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
                  disabled={state.trackDuration <= 0}
                  onChange={(e) => musicBox.seekTrack(Number(e.target.value))}
                  aria-label="播放进度"
                  className="h-1 w-full cursor-pointer accent-zinc-200 disabled:cursor-default disabled:opacity-40"
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => musicBox.playPrevInContext()}
                  className="rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                  title="上一首"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => musicBox.toggleActivePlayback()}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-100 text-zinc-950 transition hover:bg-white"
                  title={isPlaying ? '暂停' : '播放'}
                >
                  {isPlaying ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="ml-0.5 h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => musicBox.playNextInContext()}
                  className="rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                  title="下一首"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => musicBox.toggleLoopMode()}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1 text-[11px] text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                  title={`切换播放模式，当前为${loopMeta.label}`}
                >
                  {state.loopMode === 'single' ? (
                    <Repeat1 className="h-3.5 w-3.5 text-zinc-100" />
                  ) : state.loopMode === 'list' ? (
                    <Repeat className="h-3.5 w-3.5 text-zinc-100" />
                  ) : (
                    <ListOrdered className="h-3.5 w-3.5" />
                  )}
                  <span>{loopMeta.label}</span>
                </button>
              </div>

              <div className="flex w-20 items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={activeVolume}
                  onChange={(e) => musicBox.setActiveVolume(Number(e.target.value))}
                  aria-label="音量"
                  className="h-1 flex-1 cursor-pointer accent-zinc-200"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
