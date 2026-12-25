import { Languages, Trash2, X } from 'lucide-react'
import {
  BUILTIN_DISCIPLINE_GLOSSARY,
  COURSE_DISCIPLINES,
  getDisciplineMeta,
} from '../../lib/glossary'
import type { CourseDiscipline, CourseFolder } from '../../types'

interface CourseDisciplineModalProps {
  folder: CourseFolder
  newTerm: string
  newTrans: string
  onChangeNewTerm: (val: string) => void
  onChangeNewTrans: (val: string) => void
  onChangeDiscipline: (discipline: CourseDiscipline) => void
  onAddEntry: () => void
  onRemoveEntry: (id: string) => void
  onClose: () => void
}

export function CourseDisciplineModal({
  folder,
  newTerm,
  newTrans,
  onChangeNewTerm,
  onChangeNewTrans,
  onChangeDiscipline,
  onAddEntry,
  onRemoveEntry,
  onClose,
}: CourseDisciplineModalProps) {
  const discipline = folder.discipline ?? 'general'
  const builtInTerms = BUILTIN_DISCIPLINE_GLOSSARY[discipline] ?? []

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#12151c] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Languages className="h-4 w-4 text-sky-400" />
            <h3 className="text-sm font-semibold text-zinc-100">{folder.name} 翻译术语表</h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-3.5 py-2.5">
            <span className="text-zinc-400">当前课程学科（仅作用于本课程，不影响其他学科）：</span>
            <select
              value={discipline}
              onChange={(e) => onChangeDiscipline(e.target.value as CourseDiscipline)}
              className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-100 outline-none"
            >
              {COURSE_DISCIPLINES.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <p className="font-medium text-zinc-300">添加本课自定义术语</p>
            <div className="flex items-center gap-2">
              <input
                value={newTerm}
                onChange={(e) => onChangeNewTerm(e.target.value)}
                placeholder="原文术语（如 compact）"
                className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-600 outline-none focus:border-zinc-600"
              />
              <span className="text-zinc-500">→</span>
              <input
                value={newTrans}
                onChange={(e) => onChangeNewTrans(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onAddEntry()
                }}
                placeholder="标准译名（如 紧致）"
                className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-600 outline-none focus:border-zinc-600"
              />
              <button
                type="button"
                onClick={onAddEntry}
                className="shrink-0 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 hover:bg-white"
              >
                添加
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="font-medium text-zinc-300">
              已添加自定义术语 ({folder.glossary?.length ?? 0})
            </p>
            {(folder.glossary?.length ?? 0) === 0 ? (
              <p className="rounded-lg border border-dashed border-zinc-800 px-3 py-3 text-center text-[11px] text-zinc-500">
                暂无自定义术语，划词翻译时也可在译文浮窗里一键收录
              </p>
            ) : (
              <div className="max-h-40 divide-y divide-zinc-800/70 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950/60">
                {(folder.glossary ?? []).map((g) => (
                  <div key={g.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-zinc-200">{g.term}</span>
                      <span className="text-zinc-600">→</span>
                      <span className="font-medium text-sky-300">{g.translation}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveEntry(g.id)}
                      className="rounded p-1 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                      title="删除"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {builtInTerms.length > 0 && (
            <div className="space-y-1.5">
              <p className="font-medium text-zinc-400">
                「{getDisciplineMeta(folder.discipline).label}」内置学科词库（
                {builtInTerms.length} 词自动生效）
              </p>
              <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-zinc-800/70 bg-zinc-950/40 p-2.5">
                {builtInTerms.slice(0, 36).map(([term, trans]) => (
                  <span
                    key={term}
                    className="rounded border border-zinc-800 bg-zinc-900/90 px-2 py-0.5 text-[10px] text-zinc-300"
                  >
                    {term} → <span className="text-sky-300">{trans}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
