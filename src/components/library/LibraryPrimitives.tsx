import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  Presentation,
} from 'lucide-react'
import type { FolderTreeNode } from '../../lib/folderHierarchy'
import type { DocumentItem, DocumentKind } from '../../types'

export const EXPLORER_DRAG_MIME = 'application/x-qs-explorer'

export interface ExplorerClipboard {
  mode: 'cut' | 'copy'
  folderId: string
  docIds: string[]
  subPaths: string[]
}

export interface ExplorerContextMenu {
  x: number
  y: number
  target:
    | { kind: 'blank' }
    | { kind: 'subfolder'; fullPath: string; name: string; fileCount: number }
    | { kind: 'doc'; doc: DocumentItem }
}

export function FormatIcon({ kind, className }: { kind: DocumentKind; className?: string }) {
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

export function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch {
    return ''
  }
}

export function SubfolderTreeBranch({
  folderId,
  nodes,
  activeFolderId,
  currentSubPath,
  expandedKeys,
  dragOverKey,
  onToggleExpand,
  onNavigate,
  onDragOverKey,
  onDropTarget,
}: {
  folderId: string
  nodes: FolderTreeNode[]
  activeFolderId: string
  currentSubPath: string
  expandedKeys: Set<string>
  dragOverKey: string | null
  onToggleExpand: (key: string) => void
  onNavigate: (subPath: string) => void
  onDragOverKey: (key: string | null) => void
  onDropTarget: (targetSubPath: string, dt: DataTransfer) => void
}) {
  return (
    <div className="space-y-0.5 pl-3.5">
      {nodes.map((node) => {
        const key = `sub:${folderId}:${node.fullPath}`
        const isExpanded = expandedKeys.has(key)
        const isActive = activeFolderId === folderId && currentSubPath === node.fullPath
        const isDropTarget = dragOverKey === key
        const hasChildren = node.children.length > 0

        return (
          <div key={key} className="space-y-0.5">
            <div
              onClick={() => onNavigate(node.fullPath)}
              onDragOver={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onDragOverKey(key)
              }}
              onDragLeave={() => onDragOverKey(null)}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onDropTarget(node.fullPath, e.dataTransfer)
              }}
              className={`flex cursor-pointer items-center justify-between gap-1 rounded-md px-1.5 py-1 text-[11.5px] transition ${
                isDropTarget
                  ? 'bg-blue-500/15 text-blue-200 ring-1 ring-blue-500/50'
                  : isActive
                    ? 'bg-zinc-800/90 text-zinc-100'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
              }`}
            >
              <div className="flex min-w-0 items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onToggleExpand(key)
                  }}
                  className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 ${
                    !hasChildren ? 'invisible' : ''
                  }`}
                >
                  {isExpanded ? (
                    <ChevronDown className="h-2.5 w-2.5" />
                  ) : (
                    <ChevronRight className="h-2.5 w-2.5" />
                  )}
                </button>
                {isActive ? (
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-300/90" />
                ) : (
                  <Folder className="h-3.5 w-3.5 shrink-0 text-amber-300/65" />
                )}
                <span className="truncate">{node.name}</span>
              </div>
              {node.totalDocCount > 0 && (
                <span className="shrink-0 text-[10px] text-zinc-500">{node.totalDocCount}</span>
              )}
            </div>

            {isExpanded && hasChildren && (
              <SubfolderTreeBranch
                folderId={folderId}
                nodes={node.children}
                activeFolderId={activeFolderId}
                currentSubPath={currentSubPath}
                expandedKeys={expandedKeys}
                dragOverKey={dragOverKey}
                onToggleExpand={onToggleExpand}
                onNavigate={onNavigate}
                onDragOverKey={onDragOverKey}
                onDropTarget={onDropTarget}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}
