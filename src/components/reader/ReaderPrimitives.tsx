import { useMemo } from 'react'
import {
  BookOpen,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Presentation,
} from 'lucide-react'
import { HIGHLIGHT_COLORS } from '../../lib/storage'
import type { DocumentAnnotation, DocumentKind, NormalizedRect } from '../../types'

export function KindIcon({ kind, className }: { kind: DocumentKind; className?: string }) {
  switch (kind) {
    case 'image':
      return <ImageIcon className={className} />
    case 'xlsx':
      return <FileSpreadsheet className={className} />
    case 'pptx':
      return <Presentation className={className} />
    case 'markdown':
    case 'text':
      return <FileCode2 className={className} />
    case 'epub':
      return <BookOpen className={className} />
    default:
      return <FileText className={className} />
  }
}

export interface RectLike {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

/** Merge tiny fragmented DOM client rects on the same line into crisp clean highlight bands */
export function normalizeSelectionRects(
  clientRects: ArrayLike<RectLike>,
  surfaceRect: Pick<RectLike, 'left' | 'top' | 'width' | 'height'>,
): NormalizedRect[] {
  if (surfaceRect.width <= 0 || surfaceRect.height <= 0) return []
  const raw: NormalizedRect[] = []
  for (let i = 0; i < clientRects.length; i++) {
    const r = clientRects[i]
    if (r.width < 2 || r.height < 2) continue
    const left = Math.max(0, Math.min(1, (r.left - surfaceRect.left) / surfaceRect.width))
    const top = Math.max(0, Math.min(1, (r.top - surfaceRect.top) / surfaceRect.height))
    const right = Math.max(0, Math.min(1, (r.right - surfaceRect.left) / surfaceRect.width))
    const bottom = Math.max(0, Math.min(1, (r.bottom - surfaceRect.top) / surfaceRect.height))
    if (right - left < 0.002 || bottom - top < 0.002) continue
    raw.push({ left, top, width: right - left, height: bottom - top })
  }

  if (raw.length <= 1) return raw

  raw.sort((a, b) => (Math.abs(a.top - b.top) < 0.008 ? a.left - b.left : a.top - b.top))
  const merged: NormalizedRect[] = []
  for (const r of raw) {
    const last = merged[merged.length - 1]
    if (
      last &&
      Math.abs(last.top - r.top) < 0.01 &&
      Math.abs(last.height - r.height) < 0.015 &&
      r.left <= last.left + last.width + 0.015
    ) {
      const right = Math.max(last.left + last.width, r.left + r.width)
      const bottom = Math.max(last.top + last.height, r.top + r.height)
      last.left = Math.min(last.left, r.left)
      last.top = Math.min(last.top, r.top)
      last.width = right - last.left
      last.height = bottom - last.top
    } else {
      merged.push({ ...r })
    }
  }
  return merged
}

/** Renders plain text / markdown source with non-destructive inline color highlights */
export function HighlightedTextSurface({
  text,
  annotations,
  flashAnnotationId,
  onClickAnnotation,
}: {
  text: string
  annotations: DocumentAnnotation[]
  flashAnnotationId: string | null
  onClickAnnotation: (ann: DocumentAnnotation, x: number, y: number) => void
}) {
  const segments = useMemo(() => {
    const withOffsets = annotations
      .filter((a) => a.textOffset && a.textOffset.end > a.textOffset.start)
      .sort((a, b) => a.textOffset!.start - b.textOffset!.start)

    if (withOffsets.length === 0) {
      return [{ text, ann: null as DocumentAnnotation | null }]
    }

    const out: Array<{ text: string; ann: DocumentAnnotation | null }> = []
    let cursor = 0
    for (const ann of withOffsets) {
      const start = Math.max(cursor, Math.min(text.length, ann.textOffset!.start))
      const end = Math.max(start, Math.min(text.length, ann.textOffset!.end))
      if (start > cursor) {
        out.push({ text: text.slice(cursor, start), ann: null })
      }
      if (end > start) {
        out.push({ text: text.slice(start, end), ann })
        cursor = end
      }
    }
    if (cursor < text.length) {
      out.push({ text: text.slice(cursor), ann: null })
    }
    return out
  }, [text, annotations])

  return (
    <div className="whitespace-pre-wrap break-words font-sans text-[15px] leading-8 text-slate-200">
      {segments.map((seg, i) => {
        if (!seg.ann) return <span key={i}>{seg.text}</span>
        const palette = HIGHLIGHT_COLORS[seg.ann.color]
        const isFlashing = flashAnnotationId === seg.ann.id
        return (
          <mark
            key={seg.ann.id}
            onClick={(e) => {
              const sel = window.getSelection()?.toString().trim()
              if (sel) return
              e.stopPropagation()
              onClickAnnotation(seg.ann!, e.clientX, e.clientY)
            }}
            style={{
              backgroundColor: palette.overlayBg,
              borderBottom: `2px solid ${palette.overlayBorder}`,
              color: '#f8fafc',
            }}
            className={`cursor-pointer rounded-sm px-0.5 transition ${
              isFlashing ? 'ring-2 ring-white' : ''
            }`}
            title={seg.ann.comment || '点击查看/修改注释颜色'}
          >
            {seg.text}
          </mark>
        )
      })}
    </div>
  )
}
