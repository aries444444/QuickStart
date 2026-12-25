import type { CourseFolder, CourseNote, DocumentItem } from '../../types'

export type PendingDeleteTarget =
  | { kind: 'course'; folder: CourseFolder }
  | {
      kind: 'subfolder'
      folderId: string
      fullPath: string
      name: string
      fileCount: number
      subCount: number
    }
  | { kind: 'items'; folderId: string; docIds: string[]; subPaths: string[]; title?: string }
  | { kind: 'notes'; noteIds: string[]; title?: string }

interface DeleteConfirmModalProps {
  pendingDelete: PendingDeleteTarget
  documents: DocumentItem[]
  notes: CourseNote[]
  onCancel: () => void
  onConfirm: (target: PendingDeleteTarget) => void
}

export function DeleteConfirmModal({
  pendingDelete,
  documents,
  notes,
  onCancel,
  onConfirm,
}: DeleteConfirmModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-[#12151c] p-5 shadow-2xl"
      >
        <h3 className="text-sm font-semibold text-zinc-100">
          {pendingDelete.kind === 'course'
            ? `确认删除课程「${pendingDelete.folder.name}」？`
            : pendingDelete.kind === 'subfolder'
              ? `确认删除文件夹「${pendingDelete.name}」？`
              : pendingDelete.kind === 'notes'
                ? pendingDelete.noteIds.length === 1 && pendingDelete.title
                  ? `确认删除笔记「${pendingDelete.title}」？`
                  : `确认删除选中的 ${pendingDelete.noteIds.length} 篇笔记？`
                : pendingDelete.docIds.length === 1 &&
                    pendingDelete.subPaths.length === 0 &&
                    pendingDelete.title
                  ? `确认删除「${pendingDelete.title}」？`
                  : `确认删除选中的 ${pendingDelete.docIds.length + pendingDelete.subPaths.length} 项？`}
        </h3>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400">
          {pendingDelete.kind === 'course'
            ? `将移除该课程内的 ${
                documents.filter((d) => d.folderId === pendingDelete.folder.id).length
              } 个文件副本与 ${
                notes.filter((n) => n.folderId === pendingDelete.folder.id).length
              } 篇笔记，不会影响电脑中的原始文件。`
            : pendingDelete.kind === 'subfolder'
              ? pendingDelete.fileCount === 0 && pendingDelete.subCount === 0
                ? '将删除该空文件夹。'
                : `将一并移除其中的 ${
                    pendingDelete.subCount > 0 ? `${pendingDelete.subCount} 个子文件夹和 ` : ''
                  }${pendingDelete.fileCount} 个文件副本，不会影响电脑中的原始文件。`
              : pendingDelete.kind === 'notes'
                ? '删除后该笔记内容将从本地移除，无法撤销。'
                : `将从当前课程移除${
                    pendingDelete.subPaths.length > 0
                      ? ` ${pendingDelete.subPaths.length} 个文件夹`
                      : ''
                  }${
                    pendingDelete.subPaths.length > 0 && pendingDelete.docIds.length > 0 ? '和' : ''
                  }${
                    pendingDelete.docIds.length > 0
                      ? ` ${pendingDelete.docIds.length} 个文件副本`
                      : ''
                  }及相关批注，不会影响电脑中的原始文件。`}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => onConfirm(pendingDelete)}
            className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
          >
            确认删除
          </button>
        </div>
      </div>
    </div>
  )
}
