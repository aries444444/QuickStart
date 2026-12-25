import {
  Archive,
  ArchiveRestore,
  Download,
  Pencil,
  Pin,
  PinOff,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import {
  deleteArchivedConversation,
  sanitizeDisplayModel,
  updateArchivedConversationMeta,
  type ArchivedConversation,
  type TimeGroupKey,
} from '../../lib/chatArchive'

interface AgentHistoryTabProps {
  courseName: string
  activeCount: number
  courseCount: number
  archivedCount: number
  historyQuery: string
  historyFilter: 'all' | 'course' | 'archived'
  groupedSessions: Array<{ group: TimeGroupKey; items: ArchivedConversation[] }>
  activeSessionId: string | null
  renamingId: string | null
  renameDraft: string
  onChangeQuery: (q: string) => void
  onChangeFilter: (f: 'all' | 'course' | 'archived') => void
  onSelectSession: (sessionId: string) => void
  onStartRename: (sessionId: string, currentTitle: string) => void
  onChangeRenameDraft: (value: string) => void
  onCommitRename: (sessionId: string) => void
  onCancelRename: () => void
  onUpdateSessions: (sessions: ArchivedConversation[]) => void
  onClearActiveSession: () => void
  onExportSession: (session: ArchivedConversation) => void
  onNotify?: (text: string, type?: 'info' | 'success' | 'error') => void
}

export function AgentHistoryTab({
  courseName,
  activeCount,
  courseCount,
  archivedCount,
  historyQuery,
  historyFilter,
  groupedSessions,
  activeSessionId,
  renamingId,
  renameDraft,
  onChangeQuery,
  onChangeFilter,
  onSelectSession,
  onStartRename,
  onChangeRenameDraft,
  onCommitRename,
  onCancelRename,
  onUpdateSessions,
  onClearActiveSession,
  onExportSession,
  onNotify,
}: AgentHistoryTabProps) {
  return (
    <div className="flex-1 overflow-y-auto p-3 space-y-3">
      {/* Top Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
        <input
          value={historyQuery}
          onChange={(e) => onChangeQuery(e.target.value)}
          placeholder="搜索对话、课程或内容…"
          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-7 text-[11.5px] text-zinc-200 placeholder-zinc-500 outline-none focus:border-zinc-600"
        />
        {historyQuery && (
          <button
            type="button"
            onClick={() => onChangeQuery('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 text-[11px]">
        {(
          [
            { id: 'all', label: `全部 ${activeCount}` },
            { id: 'course', label: `${courseName} ${courseCount}` },
            { id: 'archived', label: `已归档 ${archivedCount}` },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onChangeFilter(f.id)}
            className={`rounded-md px-2 py-1 transition-colors truncate max-w-[140px] ${
              historyFilter === f.id
                ? 'bg-zinc-800 text-zinc-100 font-medium'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Grouped Conversation List */}
      {groupedSessions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
          {historyQuery
            ? '没有匹配的对话'
            : historyFilter === 'archived'
              ? '暂无已归档对话'
              : '暂无历史对话，发送消息后会自动存档'}
        </div>
      ) : (
        <div className="space-y-3">
          {groupedSessions.map(({ group, items }) => (
            <div key={group} className="space-y-1.5">
              <div className="px-1 text-[10.5px] font-medium text-zinc-500">{group}</div>
              {items.map((s) => {
                const isActive = s.id === activeSessionId
                const isRenaming = renamingId === s.id
                return (
                  <div
                    key={s.id}
                    onClick={() => {
                      if (isRenaming) return
                      onSelectSession(s.id)
                    }}
                    className={`group rounded-xl border px-3 py-2 cursor-pointer transition-colors ${
                      isActive
                        ? 'border-zinc-700 bg-zinc-800/80'
                        : 'border-zinc-800/70 bg-zinc-900/40 hover:bg-zinc-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {isRenaming ? (
                          <input
                            autoFocus
                            value={renameDraft}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => onChangeRenameDraft(e.target.value)}
                            onBlur={() => onCommitRename(s.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                onCommitRename(s.id)
                              } else if (e.key === 'Escape') {
                                onCancelRename()
                              }
                            }}
                            className="w-full rounded border border-zinc-600 bg-zinc-950 px-1.5 py-0.5 text-xs text-zinc-100 outline-none"
                          />
                        ) : (
                          <div className="flex items-center gap-1.5 min-w-0">
                            {s.pinned && <Pin className="h-2.5 w-2.5 shrink-0 text-blue-400" />}
                            <span className="text-xs font-medium text-zinc-200 truncate">
                              {s.title}
                            </span>
                          </div>
                        )}
                        <div className="mt-1 flex items-center gap-2 text-[10.5px] text-zinc-500 truncate">
                          <span className="truncate max-w-[110px]">{s.subject}</span>
                          {sanitizeDisplayModel(s.modelUsed) && (
                            <span className="truncate font-mono max-w-[120px] text-zinc-400">
                              {sanitizeDisplayModel(s.modelUsed)}
                            </span>
                          )}
                          {typeof s.messageCount === 'number' && s.messageCount > 0 && (
                            <span className="shrink-0">{s.messageCount} 条</span>
                          )}
                        </div>
                      </div>

                      {/* Hover Action Bar */}
                      {!isRenaming && (
                        <div
                          className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {!s.archived && (
                            <button
                              type="button"
                              onClick={() => {
                                const updated = updateArchivedConversationMeta(s.id, {
                                  pinned: !s.pinned,
                                })
                                onUpdateSessions(updated.sessions)
                              }}
                              className={`rounded p-1 hover:bg-zinc-800 ${
                                s.pinned ? 'text-blue-400' : 'text-zinc-400 hover:text-zinc-200'
                              }`}
                              title={s.pinned ? '取消置顶' : '置顶'}
                            >
                              {s.pinned ? (
                                <PinOff className="h-3 w-3" />
                              ) : (
                                <Pin className="h-3 w-3" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onStartRename(s.id, s.title)}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                            title="重命名"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextArchived = !s.archived
                              const updated = updateArchivedConversationMeta(s.id, {
                                archived: nextArchived,
                                ...(nextArchived ? { pinned: false } : {}),
                              })
                              onUpdateSessions(updated.sessions)
                              if (nextArchived && activeSessionId === s.id) {
                                onClearActiveSession()
                              }
                              onNotify?.(
                                nextArchived ? '已归档该对话' : '已恢复到对话列表',
                                'info',
                              )
                            }}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                            title={s.archived ? '取消归档' : '归档'}
                          >
                            {s.archived ? (
                              <ArchiveRestore className="h-3 w-3" />
                            ) : (
                              <Archive className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onExportSession(s)}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                            title="导出 Markdown"
                          >
                            <Download className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const updated = deleteArchivedConversation(s.id)
                              onUpdateSessions(updated.sessions)
                              if (activeSessionId === s.id) {
                                onClearActiveSession()
                              }
                            }}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400"
                            title="删除"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
