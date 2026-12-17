import { useEffect, useMemo, useRef, useState } from 'react'
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import { renderKatexString } from '../lib/markdownMath'
import { parsePlotInput } from '../lib/mathPlot'

const CURVE_COLORS = ['#38bdf8', '#facc15', '#34d399', '#fb7185', '#a78bfa']

interface Viewport {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
}

interface FormulaPlotCardProps {
  /** Raw LaTeX or multi-line plot expression */
  expression: string
  compact?: boolean
  className?: string
  /** Optional close/hide callback when rendered as an optional expandable graph */
  onHide?: () => void
}

function niceStep(range: number, targetTicks = 8): number {
  const safeRange = Number.isFinite(range) && range > 1e-12 ? range : 1
  const rough = safeRange / targetTicks
  const pow10 = Math.pow(10, Math.floor(Math.log10(Math.max(rough, 1e-9))))
  const frac = rough / pow10
  if (frac <= 1.5) return 1 * pow10
  if (frac <= 3.5) return 2 * pow10
  if (frac <= 7.5) return 5 * pow10
  return 10 * pow10
}

/** Generate strictly increasing, bounded tick positions (immune to float precision stall) */
function buildSafeTicks(min: number, max: number, step: number, maxCount = 64): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(step) || step <= 0 || max <= min) {
    return []
  }
  const startIdx = Math.ceil(min / step)
  const endIdx = Math.floor(max / step)
  const span = endIdx - startIdx + 1
  const stride = span > maxCount ? Math.ceil(span / maxCount) : 1
  const out: number[] = []
  let last = -Infinity
  for (let i = startIdx; i <= endIdx && out.length < maxCount; i += stride) {
    const val = i * step
    if (!Number.isFinite(val) || val <= last) break
    out.push(val)
    last = val
  }
  return out
}

function formatTick(v: number): string {
  if (Math.abs(v) < 1e-9) return '0'
  if (Math.abs(v) >= 1000 || Math.abs(v) < 0.01) return v.toExponential(1)
  return Number(v.toFixed(3)).toString()
}

function computeDefaultViewport(expression: string): Viewport {
  const parsed = parsePlotInput(expression)
  if (!parsed.ok || parsed.curves.length === 0) {
    return { xMin: -6, xMax: 6, yMin: -4, yMax: 4 }
  }

  // If a definite integral is present, frame around [a, b] nicely
  const intCurve = parsed.curves.find((c) => c.integralRange)
  if (intCurve?.integralRange) {
    const lo = Math.min(intCurve.integralRange.a, intCurve.integralRange.b)
    const hi = Math.max(intCurve.integralRange.a, intCurve.integralRange.b)
    const span = Math.max(2, hi - lo)
    const pad = span * 0.45
    const xMin = lo - pad
    const xMax = hi + pad
    let yMin = 0
    let yMax = 0
    for (let i = 0; i <= 120; i++) {
      const x = xMin + ((xMax - xMin) * i) / 120
      const y = intCurve.evalFn(x)
      if (Number.isFinite(y) && Math.abs(y) < 1e4) {
        yMin = Math.min(yMin, y)
        yMax = Math.max(yMax, y)
      }
    }
    const ySpan = Math.max(2, yMax - yMin)
    return {
      xMin,
      xMax,
      yMin: yMin - ySpan * 0.25,
      yMax: yMax + ySpan * 0.25,
    }
  }

  // Polar curves look best with symmetric [-4, 4] viewport
  if (parsed.curves.some((c) => c.mode === 'polar')) {
    return { xMin: -4.2, xMax: 4.2, yMin: -2.8, yMax: 2.8 }
  }

  return { xMin: -6.5, xMax: 6.5, yMin: -4.2, yMax: 4.2 }
}

export function FormulaPlotCard({
  expression,
  compact = false,
  className = '',
  onHide,
}: FormulaPlotCardProps) {
  const parsed = useMemo(() => parsePlotInput(expression), [expression])
  const [viewport, setViewport] = useState<Viewport>(() => computeDefaultViewport(expression))
  const [hoverPoint, setHoverPoint] = useState<{ x: number; y: number; sx: number; sy: number } | null>(
    null,
  )

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ startX: number; startY: number; orig: Viewport } | null>(null)
  const [canvasWidth, setCanvasWidth] = useState(520)

  const canvasHeight = compact ? 200 : 270

  // Reset viewport cleanly when expression changes meaningfully
  useEffect(() => {
    setViewport(computeDefaultViewport(expression))
    setHoverPoint(null)
  }, [expression])

  // Observe container width for crisp responsive retina rendering
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = () => {
      const w = Math.max(240, Math.floor(el.clientWidth))
      setCanvasWidth(w)
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Draw coordinate grid, axes, shaded integrals, curves, and hover crosshair
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !parsed.ok) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = canvasWidth * dpr
    canvas.height = canvasHeight * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const { xMin, xMax, yMin, yMax } = viewport
    if (
      !Number.isFinite(xMin) ||
      !Number.isFinite(xMax) ||
      !Number.isFinite(yMin) ||
      !Number.isFinite(yMax) ||
      xMax <= xMin ||
      yMax <= yMin
    ) {
      return
    }
    const toSx = (x: number) => ((x - xMin) / (xMax - xMin)) * canvasWidth
    const toSy = (y: number) => canvasHeight - ((y - yMin) / (yMax - yMin)) * canvasHeight

    // Background
    ctx.fillStyle = '#090c12'
    ctx.fillRect(0, 0, canvasWidth, canvasHeight)

    // Grid lines (bounded & float-stall safe)
    const xStep = niceStep(xMax - xMin, compact ? 6 : 8)
    const yStep = niceStep(yMax - yMin, compact ? 4 : 6)
    const xTicks = buildSafeTicks(xMin, xMax, xStep, 48)
    const yTicks = buildSafeTicks(yMin, yMax, yStep, 48)

    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)'
    ctx.beginPath()
    for (const x of xTicks) {
      const sx = toSx(x)
      ctx.moveTo(sx, 0)
      ctx.lineTo(sx, canvasHeight)
    }
    for (const y of yTicks) {
      const sy = toSy(y)
      ctx.moveTo(0, sy)
      ctx.lineTo(canvasWidth, sy)
    }
    ctx.stroke()

    // Main X & Y Axes
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    if (yMin <= 0 && yMax >= 0) {
      const y0 = toSy(0)
      ctx.moveTo(0, y0)
      ctx.lineTo(canvasWidth, y0)
    }
    if (xMin <= 0 && xMax >= 0) {
      const x0 = toSx(0)
      ctx.moveTo(x0, 0)
      ctx.lineTo(x0, canvasHeight)
    }
    ctx.stroke()

    // Axis Tick Labels
    ctx.fillStyle = '#71717a'
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace'
    const axisY = yMin <= 0 && yMax >= 0 ? Math.min(canvasHeight - 14, Math.max(12, toSy(0) + 12)) : canvasHeight - 6
    const axisX = xMin <= 0 && xMax >= 0 ? Math.min(canvasWidth - 28, Math.max(6, toSx(0) + 5)) : 6

    ctx.textAlign = 'center'
    for (const x of xTicks) {
      if (Math.abs(x) < xStep * 0.01) continue
      const sx = toSx(x)
      if (sx > 22 && sx < canvasWidth - 18) {
        ctx.fillText(formatTick(x), sx, axisY)
      }
    }
    ctx.textAlign = 'left'
    for (const y of yTicks) {
      if (Math.abs(y) < yStep * 0.01) continue
      const sy = toSy(y)
      if (sy > 12 && sy < canvasHeight - 10) {
        ctx.fillText(formatTick(y), axisX, sy + 3)
      }
    }

    // Draw each curve
    parsed.curves.forEach((curve, idx) => {
      const color = CURVE_COLORS[idx % CURVE_COLORS.length]

      // Optional definite integral shaded area
      if (curve.mode === 'cartesian' && curve.integralRange) {
        const a = Math.min(curve.integralRange.a, curve.integralRange.b)
        const b = Math.max(curve.integralRange.a, curve.integralRange.b)
        const y0 = toSy(0)
        const steps = 180
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)'
        ctx.beginPath()
        let started = false
        for (let i = 0; i <= steps; i++) {
          const x = a + ((b - a) * i) / steps
          const y = curve.evalFn(x)
          if (!Number.isFinite(y)) continue
          const sx = toSx(x)
          const sy = toSy(y)
          if (!started) {
            ctx.moveTo(sx, y0)
            ctx.lineTo(sx, sy)
            started = true
          } else {
            ctx.lineTo(sx, sy)
          }
        }
        if (started) {
          ctx.lineTo(toSx(b), y0)
          ctx.closePath()
          ctx.fill()
        }
      }

      ctx.strokeStyle = color
      ctx.lineWidth = 2.2
      ctx.lineJoin = 'round'
      ctx.beginPath()

      if (curve.mode === 'polar') {
        const samples = 720
        const maxTheta = Math.PI * 4
        let drawing = false
        for (let i = 0; i <= samples; i++) {
          const theta = (maxTheta * i) / samples
          const r = curve.evalFn(theta)
          if (!Number.isFinite(r) || Math.abs(r) > 1e4) {
            drawing = false
            continue
          }
          const x = r * Math.cos(theta)
          const y = r * Math.sin(theta)
          const sx = toSx(x)
          const sy = toSy(y)
          if (!drawing) {
            ctx.moveTo(sx, sy)
            drawing = true
          } else {
            ctx.lineTo(sx, sy)
          }
        }
      } else {
        const samples = Math.max(360, canvasWidth * 2)
        let prevSy: number | null = null
        let drawing = false
        for (let i = 0; i <= samples; i++) {
          const x = xMin + ((xMax - xMin) * i) / samples
          const y = curve.evalFn(x)
          if (!Number.isFinite(y)) {
            drawing = false
            prevSy = null
            continue
          }
          const sx = toSx(x)
          const sy = toSy(y)
          // Break curve on sharp asymptote jumps (e.g., tan(x), 1/x)
          if (
            !drawing ||
            (prevSy !== null && Math.abs(sy - prevSy) > canvasHeight * 0.85)
          ) {
            ctx.moveTo(sx, sy)
            drawing = true
          } else {
            ctx.lineTo(sx, sy)
          }
          prevSy = sy
        }
      }
      ctx.stroke()
    })

    // Draw hover crosshair & snapped curve point
    if (hoverPoint) {
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.25)'
      ctx.setLineDash([4, 4])
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(hoverPoint.sx, 0)
      ctx.lineTo(hoverPoint.sx, canvasHeight)
      ctx.moveTo(0, hoverPoint.sy)
      ctx.lineTo(canvasWidth, hoverPoint.sy)
      ctx.stroke()
      ctx.setLineDash([])

      ctx.fillStyle = '#38bdf8'
      ctx.beginPath()
      ctx.arc(hoverPoint.sx, hoverPoint.sy, 4.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 1.5
      ctx.stroke()
    }
  }, [parsed, viewport, canvasWidth, canvasHeight, compact, hoverPoint])

  if (!parsed.ok) {
    return (
      <div
        className={`rounded-xl border border-dashed border-zinc-800 bg-zinc-950/60 px-3.5 py-3 text-xs text-zinc-500 ${className}`}
      >
        {parsed.error}
      </div>
    )
  }

  const zoomBy = (factor: number, centerRatioX = 0.5, centerRatioY = 0.5) => {
    setViewport((vp) => {
      const cx = vp.xMin + (vp.xMax - vp.xMin) * centerRatioX
      const cy = vp.yMax - (vp.yMax - vp.yMin) * centerRatioY
      const halfW = ((vp.xMax - vp.xMin) * factor) / 2
      const halfH = ((vp.yMax - vp.yMin) * factor) / 2
      return {
        xMin: cx - halfW * (centerRatioX * 2),
        xMax: cx + halfW * ((1 - centerRatioX) * 2),
        yMin: cy - halfH * ((1 - centerRatioY) * 2),
        yMax: cy + halfH * (centerRatioY * 2),
      }
    })
  }

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    const rect = e.currentTarget.getBoundingClientRect()
    const rx = (e.clientX - rect.left) / rect.width
    const ry = (e.clientY - rect.top) / rect.height
    zoomBy(e.deltaY > 0 ? 1.18 : 0.85, rx, ry)
  }

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    dragRef.current = { startX: e.clientX, startY: e.clientY, orig: viewport }
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (dragRef.current) {
      const dx = e.clientX - dragRef.current.startX
      const dy = e.clientY - dragRef.current.startY
      const { xMin, xMax, yMin, yMax } = dragRef.current.orig
      const shiftX = -(dx / rect.width) * (xMax - xMin)
      const shiftY = (dy / rect.height) * (yMax - yMin)
      setViewport({
        xMin: xMin + shiftX,
        xMax: xMax + shiftX,
        yMin: yMin + shiftY,
        yMax: yMax + shiftY,
      })
      setHoverPoint(null)
      return
    }

    const firstCartesian = parsed.curves.find((c) => c.mode === 'cartesian')
    if (!firstCartesian) return
    const sx = e.clientX - rect.left
    const x = viewport.xMin + (sx / rect.width) * (viewport.xMax - viewport.xMin)
    const y = firstCartesian.evalFn(x)
    if (Number.isFinite(y)) {
      const sy =
        canvasHeight - ((y - viewport.yMin) / (viewport.yMax - viewport.yMin)) * canvasHeight
      if (sy >= -20 && sy <= canvasHeight + 20) {
        setHoverPoint({ x, y, sx, sy })
        return
      }
    }
    setHoverPoint(null)
  }

  const handleMouseUpOrLeave = () => {
    dragRef.current = null
  }

  return (
    <div
      className={`overflow-hidden rounded-xl border border-zinc-800/90 bg-[#0b0e15] ${className}`}
    >
      {/* Top Legend & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-[#0e1118] px-3 py-1.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          {parsed.curves.map((curve, i) => (
            <span
              key={`${curve.latex}-${i}`}
              className="inline-flex items-center gap-1.5 rounded bg-zinc-950/80 px-2 py-0.5 text-zinc-200"
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: CURVE_COLORS[i % CURVE_COLORS.length] }}
              />
              <span
                className="max-w-[220px] truncate"
                dangerouslySetInnerHTML={{ __html: renderKatexString(curve.latex, false) }}
              />
              {curve.integralRange && (
                <span className="font-mono text-[10px] text-sky-300">
                  ≈ {curve.integralRange.area.toFixed(4)}
                </span>
              )}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-1 text-zinc-400">
          {hoverPoint && (
            <span className="mr-1.5 rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
              ({hoverPoint.x.toFixed(2)}, {hoverPoint.y.toFixed(2)})
            </span>
          )}
          <button
            type="button"
            onClick={() => zoomBy(0.75)}
            className="rounded p-1 hover:bg-zinc-800 hover:text-zinc-100"
            title="放大"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zoomBy(1.33)}
            className="rounded p-1 hover:bg-zinc-800 hover:text-zinc-100"
            title="缩小"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewport(computeDefaultViewport(expression))}
            className="rounded p-1 hover:bg-zinc-800 hover:text-zinc-100"
            title="重置视角"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          {onHide && (
            <button
              type="button"
              onClick={onHide}
              className="ml-1 rounded px-1.5 py-0.5 text-[10px] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
            >
              收起
            </button>
          )}
        </div>
      </div>

      {/* Interactive Retina Canvas */}
      <div ref={containerRef} className="w-full select-none">
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: canvasHeight }}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUpOrLeave}
          onMouseLeave={() => {
            handleMouseUpOrLeave()
            setHoverPoint(null)
          }}
          className="block cursor-grab active:cursor-grabbing"
        />
      </div>
    </div>
  )
}
