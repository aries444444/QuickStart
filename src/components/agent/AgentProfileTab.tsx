import { BookOpen, Loader2, X } from 'lucide-react'
import {
  deleteLearnerMemory,
  upsertLearnerMemory,
  type LearnerMemoryItem,
} from '../../lib/learnerMemory'
import {
  clearCourseTelemetry,
  formatStudyDuration,
  type CourseLearnerProfile,
} from '../../lib/learnerTelemetry'
import { renderMarkdownWithMath } from '../../lib/markdownMath'

interface AgentProfileTabProps {
  courseName: string
  learnerProfile: CourseLearnerProfile
  courseMemories: LearnerMemoryItem[]
  newMemoryDraft: string
  compressingMap: boolean
  onChangeMemoryDraft: (value: string) => void
  onSendPrompt: (prompt: string) => void
  onCompressCourseMap: () => void
  onNotify?: (text: string, type?: 'info' | 'success' | 'error') => void
}

export function AgentProfileTab({
  courseName,
  learnerProfile,
  courseMemories,
  newMemoryDraft,
  compressingMap,
  onChangeMemoryDraft,
  onSendPrompt,
  onCompressCourseMap,
  onNotify,
}: AgentProfileTabProps) {
  return (
    <div className="flex-1 overflow-y-auto p-3 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-200">《{courseName}》本地学习画像</span>
        <button
          type="button"
          onClick={() => {
            clearCourseTelemetry(learnerProfile.folderId)
            onNotify?.(`已清空《${courseName}》的行为统计记录`, 'info')
          }}
          className="text-[11px] text-zinc-500 hover:text-rose-400"
        >
          清空记录
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5">
          <div className="text-[10.5px] text-zinc-500">有效专注</div>
          <div className="text-sm font-semibold text-zinc-100 mt-0.5">
            {learnerProfile.totalActiveSeconds > 0
              ? formatStudyDuration(learnerProfile.totalActiveSeconds)
              : '刚开始'}
          </div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5">
          <div className="text-[10.5px] text-zinc-500">已读进度</div>
          <div className="text-sm font-semibold text-zinc-100 mt-0.5">
            {learnerProfile.docsTouched}/{learnerProfile.totalDocs}
          </div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5">
          <div className="text-[10.5px] text-zinc-500">疑问批注</div>
          <div className="text-sm font-semibold text-zinc-100 mt-0.5">
            {learnerProfile.questionAnnotations.length}
          </div>
        </div>
      </div>

      {/* Struggle / Hotspot Pages */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-2.5 space-y-2">
        <div className="text-[11.5px] font-medium text-zinc-300">高停留 / 卡壳页面</div>
        {learnerProfile.hotspotPages.length === 0 ? (
          <p className="text-[11px] text-zinc-500">
            正常阅读 PDF、划词翻译或回翻页面时，这里会自动记录你的卡壳热点（纯本地存储）。
          </p>
        ) : (
          learnerProfile.hotspotPages.map((h) => (
            <button
              key={`${h.docId}-${h.pageNumber}`}
              type="button"
              onClick={() =>
                onSendPrompt(
                  `我在《${courseName}》「${h.docTitle}」第 ${h.pageNumber} 页停留较久（有效 ${formatStudyDuration(h.activeSeconds)}，回翻 ${h.revisits} 次，查词 ${h.lookups} 次），请帮我用直觉讲透这一页并出 1 道自测题。`,
                )
              }
              className="w-full text-left rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-2 hover:border-zinc-700 transition-colors"
            >
              <div className="text-xs font-medium text-zinc-200 truncate">
                {h.docTitle}（第 {h.pageNumber} 页）
              </div>
              <div className="text-[10.5px] text-zinc-500 mt-0.5">
                停留 {formatStudyDuration(h.activeSeconds)}，回翻 {h.revisits} 次，查词{' '}
                {h.lookups} 次
              </div>
            </button>
          ))
        )}
      </div>

      {/* Top Lookup Terms */}
      {learnerProfile.topLookups.length > 0 && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-2.5 space-y-1.5">
          <div className="text-[11.5px] font-medium text-zinc-300">高频查词 / 听读概念</div>
          <div className="flex flex-wrap gap-1.5">
            {learnerProfile.topLookups.map((item) => (
              <button
                key={item.term}
                type="button"
                onClick={() =>
                  onSendPrompt(
                    `我在《${courseName}》里多次查到「${item.term}」，请简洁讲清它的含义、几何/学科直觉和常见考法。`,
                  )
                }
                className="rounded-md border border-zinc-800 bg-zinc-950/70 px-2 py-0.5 text-[11px] text-zinc-300 hover:border-blue-500/40 hover:text-blue-200"
              >
                {item.term} <span className="text-zinc-500">×{item.count}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Structured Semantic Long-Term Memory */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-medium text-zinc-300">长期记忆</span>
          <span className="text-[10.5px] text-zinc-500">{courseMemories.length} 条</span>
        </div>
        {courseMemories.length === 0 ? (
          <p className="text-[11px] text-zinc-500">
            对话中识别到的易错点或讲解偏好会自动沉淀在这里，也可手动添加。
          </p>
        ) : (
          <div className="space-y-1">
            {courseMemories.slice(0, 12).map((mem) => (
              <div
                key={mem.id}
                className="group flex items-start justify-between gap-2 rounded-lg bg-zinc-950/60 px-2.5 py-1.5 text-[11px]"
              >
                <div className="min-w-0 flex-1 text-zinc-300 leading-relaxed">
                  <span className="mr-1.5 text-[10px] text-zinc-500">
                    {mem.category === 'weakness'
                      ? '易错'
                      : mem.category === 'mastered'
                        ? '已掌握'
                        : '偏好'}
                  </span>
                  <span>{mem.fact}</span>
                </div>
                <button
                  type="button"
                  onClick={() => deleteLearnerMemory(mem.id)}
                  className="mt-0.5 shrink-0 rounded p-0.5 text-zinc-600 opacity-0 group-hover:opacity-100 hover:text-zinc-300"
                  title="删除记忆"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <input
          value={newMemoryDraft}
          onChange={(e) => onChangeMemoryDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && newMemoryDraft.trim()) {
              e.preventDefault()
              upsertLearnerMemory({
                folderId: learnerProfile.folderId,
                category: 'preference',
                fact: newMemoryDraft.trim(),
                source: 'user',
              })
              onChangeMemoryDraft('')
            }
          }}
          placeholder="手动添加一条偏好或薄弱点，回车保存…"
          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-[11px] text-zinc-200 placeholder-zinc-500 outline-none focus:border-zinc-600"
        />
      </div>

      {/* Compressed Course Map */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-zinc-300">
            <BookOpen className="h-3.5 w-3.5 text-blue-400" />
            本课压缩知识地图
          </span>
          <button
            type="button"
            disabled={compressingMap}
            onClick={onCompressCourseMap}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800/80 px-2 py-0.5 text-[10.5px] text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
          >
            {compressingMap ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
            {compressingMap ? '生成中…' : '生成摘要'}
          </button>
        </div>
        <div
          className="qs-markdown-preview max-h-56 overflow-y-auto text-[11.5px] leading-relaxed text-zinc-400 space-y-1.5"
          dangerouslySetInnerHTML={{
            __html: renderMarkdownWithMath(
              learnerProfile.aiCourseMap?.summaryMarkdown || learnerProfile.localCourseDigest,
            ),
          }}
        />
      </div>
    </div>
  )
}
