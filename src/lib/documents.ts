import type { DocumentKind } from '../types'

export const ACCEPTED_DOCUMENT_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.csv',
  '.md',
  '.markdown',
  '.txt',
  '.html',
  '.htm',
  '.json',
  '.epub',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.bmp',
]

export const ACCEPTED_MIME_STRING = ACCEPTED_DOCUMENT_EXTENSIONS.join(',')

export function detectDocumentKind(fileName: string): DocumentKind {
  const ext = fileName.toLowerCase().split('.').pop() ?? ''
  if (ext === 'pdf') return 'pdf'
  if (ext === 'doc' || ext === 'docx') return 'docx'
  if (ext === 'ppt' || ext === 'pptx') return 'pptx'
  if (ext === 'xls' || ext === 'xlsx' || ext === 'csv') return 'xlsx'
  if (['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'].includes(ext)) return 'image'
  if (ext === 'md' || ext === 'markdown') return 'markdown'
  if (['txt', 'html', 'htm', 'json', 'log', 'tex'].includes(ext)) return 'text'
  if (ext === 'epub') return 'epub'
  return 'other'
}

export function getDocumentKindMeta(kind: DocumentKind): {
  label: string
  badgeClass: string
  accentText: string
  supportsBrowserPreview: boolean
} {
  switch (kind) {
    case 'pdf':
      return {
        label: 'PDF',
        badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
        accentText: 'text-rose-400',
        supportsBrowserPreview: true,
      }
    case 'docx':
      return {
        label: 'Word',
        badgeClass: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
        accentText: 'text-blue-400',
        supportsBrowserPreview: false,
      }
    case 'pptx':
      return {
        label: 'PPT',
        badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
        accentText: 'text-orange-400',
        supportsBrowserPreview: false,
      }
    case 'xlsx':
      return {
        label: 'Excel/CSV',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        accentText: 'text-emerald-400',
        supportsBrowserPreview: false,
      }
    case 'image':
      return {
        label: '图片 OCR',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        accentText: 'text-amber-400',
        supportsBrowserPreview: true,
      }
    case 'markdown':
      return {
        label: 'Markdown',
        badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
        accentText: 'text-violet-400',
        supportsBrowserPreview: true,
      }
    case 'text':
      return {
        label: 'Text',
        badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
        accentText: 'text-cyan-400',
        supportsBrowserPreview: true,
      }
    case 'epub':
      return {
        label: 'EPUB',
        badgeClass: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30',
        accentText: 'text-fuchsia-400',
        supportsBrowserPreview: false,
      }
    default:
      return {
        label: '文档',
        badgeClass: 'bg-slate-700/60 text-slate-300 border-slate-600/40',
        accentText: 'text-slate-400',
        supportsBrowserPreview: false,
      }
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}
