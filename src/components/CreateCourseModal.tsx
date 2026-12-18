import { useEffect, useRef, useState } from 'react'
import { FolderPlus, FolderUp, Trash2, X } from 'lucide-react'
import { detectDocumentKind, getDocumentKindMeta } from '../lib/documents'
import { suggestDisciplineFromCourseName } from '../lib/disciplinePacks'
import { COURSE_DISCIPLINES } from '../lib/glossary'
import type { CourseDiscipline } from '../types'

export const SUPPORTED_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'ppt',
  'pptx',
  'xls',
  'xlsx',
  'csv',
  'md',
  'markdown',
  'txt',
  'html',
  'htm',
  'json',
  'epub',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'bmp',
  'tex',
])

interface CreateCourseModalProps {
  open: boolean
  onClose: () => void
  onSubmit: (payload: {
    name: string
    description: string
    discipline: CourseDiscipline
    files: File[]
  }) => void
}

export function CreateCourseModal({ open, onClose, onSubmit }: CreateCourseModalProps) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [discipline, setDiscipline] = useState<CourseDiscipline>('general')
  const [manualDiscipline, setManualDiscipline] = useState(false)
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [detectedSourceFolder, setDetectedSourceFolder] = useState<string | null>(null)

  const nameInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setName('')
      setDescription('')
      setDiscipline('general')
      setManualDiscipline(false)
      setSelectedFiles([])
      setDetectedSourceFolder(null)
      setTimeout(() => nameInputRef.current?.focus(), 60)
    }
  }, [open])

  if (!open) return null

  const handleFolderPicked = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    const all = Array.from(fileList)
    const supported = all.filter((f) => {
      const ext = f.name.toLowerCase().split('.').pop() ?? ''
      return SUPPORTED_EXTENSIONS.has(ext)
    })

    // Auto-extract root folder name from webkitRelativePath and pre-fill editable input
    const firstRel = (all[0] as File & { webkitRelativePath?: string }).webkitRelativePath || ''
    const rootFolderName = firstRel.split('/')[0]?.trim() || ''

    setSelectedFiles(supported)
    setDetectedSourceFolder(rootFolderName || null)

    if (rootFolderName) {
      setName(rootFolderName)
      if (!manualDiscipline) {
        const guessed = suggestDisciplineFromCourseName(rootFolderName)
        if (guessed) setDiscipline(guessed)
      }
      setTimeout(() => {
        nameInputRef.current?.focus()
        nameInputRef.current?.select()
      }, 30)
    }
  }

  // Extract preserved subfolder structure preview (relative to picked root folder)
  const subfolderSet = new Set<string>()
  for (const file of selectedFiles) {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || ''
    const parts = rel.split('/').filter(Boolean)
    if (parts.length > 2) {
      subfolderSet.add(parts.slice(1, -1).join('/'))
    }
  }
  const subfolderCount = subfolderSet.size

  // Group counts by kind for clean preview
  const kindCounts = selectedFiles.reduce<Record<string, number>>((acc, file) => {
    const label = getDocumentKindMeta(detectDocumentKind(file.name)).label
    acc[label] = (acc[label] ?? 0) + 1
    return acc
  }, {})

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      nameInputRef.current?.focus()
      return
    }
    onSubmit({
      name: trimmed,
      description: description.trim(),
      discipline,
      files: selectedFiles,
    })
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#12151c] p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800/90 pb-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <FolderPlus className="h-4 w-4 text-zinc-300" />
            新建课程文件夹
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Direct local folder import */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-zinc-300">从本地文件夹导入</span>
              <button
                type="button"
                onClick={() => folderInputRef.current?.click()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-100 transition hover:border-zinc-600 hover:bg-zinc-800"
              >
                <FolderUp className="h-3.5 w-3.5 text-zinc-400" />
                选择文件夹
              </button>
              <input
                ref={folderInputRef}
                type="file"
                multiple
                webkitdirectory=""
                className="hidden"
                onChange={(e) => {
                  handleFolderPicked(e.target.files)
                  e.target.value = ''
                }}
              />
            </div>

            {detectedSourceFolder && (
              <div className="mt-3 flex items-center justify-between rounded-lg border border-zinc-800/90 bg-zinc-900/70 px-3 py-2 text-[11px]">
                <div className="min-w-0">
                  <p className="truncate font-medium text-zinc-200">
                    已选目录：{detectedSourceFolder}
                  </p>
                  <p className="mt-0.5 text-zinc-400">
                    {selectedFiles.length > 0
                      ? `${selectedFiles.length} 份文件${subfolderCount > 0 ? ` · 保留 ${subfolderCount} 个子目录层级` : ''}（${Object.entries(
                          kindCounts,
                        )
                          .map(([k, v]) => `${k} ×${v}`)
                          .join(' · ')}）`
                      : '未发现支持的文档格式，仍可创建空课程'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFiles([])
                    setDetectedSourceFolder(null)
                  }}
                  className="ml-2 rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-rose-300"
                  title="清除已选本地文件夹"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Editable Course Name */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              课程名称 <span className="text-rose-400">*</span>
            </label>
            <input
              ref={nameInputRef}
              value={name}
              onChange={(e) => {
                const nextName = e.target.value
                setName(nextName)
                if (!manualDiscipline) {
                  const guessed = suggestDisciplineFromCourseName(nextName)
                  if (guessed) setDiscipline(guessed)
                }
              }}
              placeholder="例如：MTH107 线性代数 / CS201 算法"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-zinc-400"
            />
          </div>

          {/* Optional Discipline Selection */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              学科分类 <span className="font-normal text-zinc-500">（可选）</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {COURSE_DISCIPLINES.map((d) => {
                const active = discipline === d.id
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setDiscipline(d.id)
                      setManualDiscipline(true)
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11.5px] transition ${
                      active
                        ? 'border-zinc-300 bg-zinc-100 font-medium text-zinc-950'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    {d.label}
                  </button>
                )
              })}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
              确定学科可优化专业术语翻译，并为该课程配备对应学科参考文档（创建后也可随时更改）。
            </p>
          </div>

          {/* Optional Description */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">
              课程备注（可选）
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="例如：2026 秋季 · 讲义与作业整理"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 placeholder-zinc-500 outline-none focus:border-zinc-600"
            />
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-zinc-800/80 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-800 px-3.5 py-2 text-xs text-zinc-400 hover:text-zinc-200"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-40"
          >
            {selectedFiles.length > 0
              ? `创建并导入 (${selectedFiles.length})`
              : '创建课程'}
          </button>
        </div>
      </form>
    </div>
  )
}
