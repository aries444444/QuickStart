import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, ChevronDown, ChevronRight, Flame, X } from 'lucide-react'
import {
  buildStudyHeatmap,
  formatChineseDay,
  type HeatmapDayCell,
  type HeatmapIntensity,
  type HeatmapPalette,
  type MonthlyContributionSummary,
} from '../lib/studyHeatmap'
import type { CourseNote, DocumentAnnotation } from '../types'

const PALETTE_KEY = 'qs_heatmap_palette_v1'
const RANGE_KEY = 'qs_heatmap_range_v1'

const PALETTE_OPTIONS: Array<{ id: HeatmapPalette; label: string; dotClass: string }> = [
  { id: 'emerald', label: '翠绿', dotClass: 'bg-emerald-400' },
  { id: 'cyan', label: '极光蓝', dotClass: 'bg-sky-400' },
  { id: 'amber', label: '暖琥珀', dotClass: 'bg-amber-400' },
]

function loadSavedPalette(): HeatmapPalette {
  try {
    const v = localStorage.getItem(PALETTE_KEY)
    if (v === 'cyan' || v === 'amber' || v === 'emerald') return v
  } catch {
    // Ignore storage errors
  }
  return 'emerald'
}

function loadSavedRange(): 26 | 52 {
  try {
    return localStorage.getItem(RANGE_KEY) === '52' ? 52 : 26
  } catch {
    return 26
  }
}

function formatDaySummaryParts(cell: HeatmapDayCell): string[] {
  const parts: string[] = []
  if (cell.activeSeconds >= 60) {
    parts.push(`阅读 ${Math.round(cell.activeSeconds / 60)} 分钟`)
  } else if (cell.activeSeconds >= 15) {
    parts.push(`阅读 ${cell.activeSeconds} 秒`)
  }
  if (cell.annotations > 0) parts.push(`批注 ${cell.annotations}`)
  if (cell.notes > 0) parts.push(`笔记 ${cell.notes}`)
  if (cell.chats > 0) parts.push(`提问 ${cell.chats}`)
  if (cell.lookups > 0) parts.push(`查译 ${cell.lookups}`)
  return parts
}

interface StudyHeatmapProps {
  annotationsMap: Record<string, DocumentAnnotation[]>
  notes: CourseNote[]
  onStartLearning: () => void
}

export function StudyHeatmap({ annotationsMap, notes, onStartLearning }: StudyHeatmapProps) {
  const [weekCount, setWeekCount] = useState<26 | 52>(loadSavedRange)
  const [palette, setPalette] = useState<HeatmapPalette>(loadSavedPalette)
  const [telemetryTick, setTelemetryTick] = useState(0)
  const [hovered, setHovered] = useState<{
    cell: HeatmapDayCell
    x: number
    y: number
  } | null>(null)
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null)
  const [filterLevel, setFilterLevel] = useState<HeatmapIntensity | null>(null)
  const [showAllMonths, setShowAllMonths] = useState(false)

  // Live refresh whenever reading/lookup/annotation/note/chat telemetry updates
  useEffect(() => {
    const onUpdate = () => setTelemetryTick((n) => n + 1)
    window.addEventListener('qs-telemetry-updated', onUpdate)
    return () => window.removeEventListener('qs-telemetry-updated', onUpdate)
  }, [])

  const data = useMemo(() => {
    void telemetryTick
    return buildStudyHeatmap({ annotationsMap, notes, weekCount })
  }, [annotationsMap, notes, weekCount, telemetryTick])

  const selectedCell = useMemo(() => {
    if (!selectedDateKey) return null
    for (const col of data.weeks) {
      const hit = col.find((c) => c.dateKey === selectedDateKey)
      if (hit) return hit
    }
    return null
  }, [data.weeks, selectedDateKey])

  const changePalette = (next: HeatmapPalette) => {
    setPalette(next)
    try {
      localStorage.setItem(PALETTE_KEY, next)
    } catch {
      // Ignore storage errors
    }
  }

  const changeRange = (next: 26 | 52) => {
    setWeekCount(next)
    try {
      localStorage.setItem(RANGE_KEY, String(next))
    } catch {
      // Ignore storage errors
    }
  }

  const cellSizeClass = weekCount === 52 ? 'h-[11px] w-[11px]' : 'h-[13px] w-[13px]'
  const colGapClass = weekCount === 52 ? 'gap-[3px]' : 'gap-[4px]'

  return (
    <section
      className="relative rounded-xl border border-zinc-800/90 bg-zinc-900/35 px-4 py-3.5"
      data-hm-palette={palette}
    >
      {/* Header: Title + Quiet Streak & Range / Palette Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-medium text-zinc-200">学习热力图</span>

          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
            <Flame
              className={`h-3.5 w-3.5 ${
                data.todayActive
                  ? palette === 'cyan'
                    ? 'text-sky-400'
                    : palette === 'amber'
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  : 'text-zinc-600'
              }`}
            />
            {data.currentStreak > 0 ? (
              <span>
                连续 <strong className="font-mono text-zinc-100">{data.currentStreak}</strong> 天
              </span>
            ) : (
              <button
                type="button"
                onClick={onStartLearning}
                className="text-zinc-500 transition hover:text-zinc-200"
              >
                今日待点亮
              </button>
            )}
          </span>

          {data.longestStreak > 0 && (
            <span className="hidden text-[11px] text-zinc-500 sm:inline">
              最长 <span className="font-mono text-zinc-300">{data.longestStreak}</span> 天
            </span>
          )}

          <span className="text-[11px] text-zinc-500">
            活跃 <span className="font-mono text-zinc-300">{data.activeDays}</span> 天
          </span>

          {data.totalMinutes > 0 && (
            <span className="text-[11px] text-zinc-500">
              累计 <span className="font-mono text-zinc-300">{data.totalMinutes}</span> 分钟
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {/* 3-Dot Quiet Palette Switcher */}
          <div className="flex items-center gap-1" title="切换配色">
            {PALETTE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => changePalette(opt.id)}
                className={`h-2.5 w-2.5 rounded-full transition-transform ${opt.dotClass} ${
                  palette === opt.id
                    ? 'scale-110 ring-2 ring-zinc-300/80 ring-offset-1 ring-offset-[#0c0e12]'
                    : 'opacity-45 hover:opacity-85'
                }`}
                title={opt.label}
              />
            ))}
          </div>

          {/* Half-Year / Full-Year Switch */}
          <div className="inline-flex rounded-md border border-zinc-800 bg-zinc-950/80 p-0.5 text-[10.5px]">
            <button
              type="button"
              onClick={() => changeRange(26)}
              className={`rounded px-2 py-0.5 transition-colors ${
                weekCount === 26
                  ? 'bg-zinc-800 font-medium text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              近半年
            </button>
            <button
              type="button"
              onClick={() => changeRange(52)}
              className={`rounded px-2 py-0.5 transition-colors ${
                weekCount === 52
                  ? 'bg-zinc-800 font-medium text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              近一年
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Heatmap Grid (GitHub Sun..Sat 7-row layout) */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex flex-col">
          {/* Month Header Row */}
          <div className="mb-1 flex items-center pl-6">
            <div className={`relative flex ${colGapClass}`}>
              {data.weeks.map((_, wi) => {
                const ml = data.monthLabels.find((m) => m.weekIndex === wi)
                return (
                  <div
                    key={wi}
                    className={`${weekCount === 52 ? 'w-[11px]' : 'w-[13px]'} relative h-3.5 text-[10px] text-zinc-500`}
                  >
                    {ml && (
                      <span className="absolute left-0 top-0 whitespace-nowrap">{ml.label}</span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Weekday Labels + Cells */}
          <div className="flex items-start gap-1.5">
            <div
              className={`flex flex-col ${colGapClass} pr-1 text-[10px] leading-none text-zinc-500 select-none`}
            >
              {['', '一', '', '三', '', '五', ''].map((label, idx) => (
                <div
                  key={idx}
                  className={`${weekCount === 52 ? 'h-[11px]' : 'h-[13px]'} flex items-center`}
                >
                  {label}
                </div>
              ))}
            </div>

            <div className={`flex ${colGapClass}`}>
              {data.weeks.map((week, wi) => (
                <div key={wi} className={`flex flex-col ${colGapClass}`}>
                  {week.map((cell) => {
                    if (cell.isFuture) {
                      return <div key={cell.dateKey} className={`${cellSizeClass} opacity-0`} />
                    }
                    const isSelected = selectedDateKey === cell.dateKey
                    const dimmedByLegend = filterLevel !== null && cell.level !== filterLevel
                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        aria-label={`${formatChineseDay(cell.date)}`}
                        onMouseEnter={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect()
                          setHovered({
                            cell,
                            x: rect.left + rect.width / 2,
                            y: rect.top,
                          })
                        }}
                        onMouseLeave={() => setHovered(null)}
                        onClick={() =>
                          setSelectedDateKey((curr) =>
                            curr === cell.dateKey ? null : cell.dateKey,
                          )
                        }
                        data-hm-level={cell.level}
                        className={`qs-hm-cell ${cellSizeClass} rounded-[3px] transition-all duration-150 ${
                          dimmedByLegend ? 'opacity-20' : 'hover:scale-125'
                        } ${
                          isSelected
                            ? 'scale-110 ring-1.5 ring-zinc-100'
                            : cell.isToday
                              ? 'ring-1 ring-zinc-400/80'
                              : ''
                        }`}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Footer: Interactive Legend Filter + Quick Hint */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-zinc-500">
        <span>
          {selectedCell
            ? '点击同一天或 × 收起详情'
            : '点击方块查看当日明细，悬停右侧色块可筛选强度'}
        </span>

        <div
          className="flex items-center gap-1 select-none"
          onMouseLeave={() => setFilterLevel(null)}
        >
          <span>少</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onMouseEnter={() => setFilterLevel(lvl)}
              onClick={() => setFilterLevel((curr) => (curr === lvl ? null : lvl))}
              data-hm-level={lvl}
              className={`qs-hm-cell h-[11px] w-[11px] rounded-[2.5px] transition-transform ${
                filterLevel === lvl ? 'scale-125 ring-1 ring-zinc-200' : 'hover:scale-115'
              }`}
              title={`筛选强度 ${lvl}`}
            />
          ))}
          <span>多</span>
        </div>
      </div>

      {/* Click-to-Inspect Day Detail Strip */}
      {selectedCell && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-zinc-200">
              {formatChineseDay(selectedCell.date)}
              {selectedCell.isToday && (
                <span className="ml-1.5 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                  今天
                </span>
              )}
            </span>
            {(() => {
              const parts = formatDaySummaryParts(selectedCell)
              if (parts.length === 0) {
                return <span className="text-[11px] text-zinc-500">暂无学习记录</span>
              }
              return (
                <div className="flex flex-wrap items-center gap-1.5">
                  {parts.map((p) => (
                    <span
                      key={p}
                      className="rounded-md border border-zinc-800 bg-zinc-900/80 px-2 py-0.5 text-[11px] text-zinc-300"
                    >
                      {p}
                    </span>
                  ))}
                </div>
              )
            })()}
          </div>

          <div className="flex items-center gap-2">
            {selectedCell.isToday && selectedCell.score === 0 && (
              <button
                type="button"
                onClick={onStartLearning}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-200 hover:text-white"
              >
                去点亮今天
                <ArrowRight className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedDateKey(null)}
              className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
              title="关闭"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Concise GitHub-style Monthly Contribution Activity */}
      {data.monthlyActivity.length > 0 && (
        <div className="mt-3 border-t border-zinc-800/70 pt-2.5 space-y-1.5">
          {(showAllMonths ? data.monthlyActivity : data.monthlyActivity.slice(0, 1)).map(
            (m: MonthlyContributionSummary) => {
              const items: string[] = [`活跃 ${m.activeDays} 天`]
              if (m.totalMinutes > 0) items.push(`阅读 ${m.totalMinutes} 分钟`)
              if (m.annotations > 0) items.push(`批注 ${m.annotations}`)
              if (m.notes > 0) items.push(`笔记 ${m.notes}`)
              if (m.chats > 0) items.push(`提问 ${m.chats}`)
              if (m.lookups > 0) items.push(`查译 ${m.lookups}`)
              return (
                <div
                  key={m.monthKey}
                  className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-medium text-zinc-300 shrink-0">{m.label}</span>
                    <span className="text-zinc-500 truncate">{items.join('，')}</span>
                  </div>
                  {m.monthKey === data.monthlyActivity[0].monthKey &&
                    data.monthlyActivity.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setShowAllMonths((v) => !v)}
                        className="inline-flex items-center gap-0.5 text-[10.5px] text-zinc-500 hover:text-zinc-300 transition-colors shrink-0"
                      >
                        {showAllMonths ? (
                          <>
                            收起 <ChevronDown className="h-3 w-3" />
                          </>
                        ) : (
                          <>
                            更早月份 ({data.monthlyActivity.length - 1}){' '}
                            <ChevronRight className="h-3 w-3" />
                          </>
                        )}
                      </button>
                    )}
                </div>
              )
            },
          )}
        </div>
      )}

      {/* Floating Hover Tooltip */}
      {hovered && (
        <div
          style={{
            left: Math.max(96, Math.min(hovered.x, window.innerWidth - 130)),
            top: Math.max(48, hovered.y - 8),
          }}
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-lg border border-zinc-700/90 bg-[#12151e] px-2.5 py-1.5 text-[11px] shadow-xl whitespace-nowrap"
        >
          <div className="font-medium text-zinc-100">{formatChineseDay(hovered.cell.date)}</div>
          <div className="mt-0.5 text-[10.5px] text-zinc-400">
            {(() => {
              const parts = formatDaySummaryParts(hovered.cell)
              return parts.length > 0 ? parts.join('，') : '无学习记录'
            })()}
          </div>
        </div>
      )}
    </section>
  )
}
