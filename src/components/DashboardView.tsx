import {
  ArrowRight,
  BookMarked,
  BookOpen,
  FileText,
  FolderOpen,
  Highlighter,
  LayoutDashboard,
  Network,
  NotebookPen,
  Settings,
  StickyNote,
} from 'lucide-react'
import { getDesktopBridge } from '../lib/export'
import { PORTAL_MODULES, type PortalModuleDefinition } from '../services/modules'
import type {
  BackendHealth,
  CourseFolder,
  CourseNote,
  DocumentAnnotation,
  DocumentItem,
} from '../types'

interface DashboardViewProps {
  folders: CourseFolder[]
  documents: DocumentItem[]
  notes: CourseNote[]
  annotationsMap: Record<string, DocumentAnnotation[]>
  backendHealth: BackendHealth
  floatingPadOpen: boolean
  onToggleFloatingPad: () => void
  onEnterModule: (moduleId: string) => void
  onOpenFolderDirect: (folderId: string) => void
}

function ModuleIcon({
  name,
  className,
}: {
  name: PortalModuleDefinition['iconName']
  className?: string
}) {
  switch (name) {
    case 'folder':
      return <BookOpen className={className} />
    case 'manual':
      return <BookMarked className={className} />
    case 'settings':
      return <Settings className={className} />
    default:
      return <Network className={className} />
  }
}

export function DashboardView({
  folders,
  documents,
  notes,
  annotationsMap,
  backendHealth,
  floatingPadOpen,
  onToggleFloatingPad,
  onEnterModule,
  onOpenFolderDirect,
}: DashboardViewProps) {
  const totalAnnotations = Object.values(annotationsMap).reduce(
    (sum, list) => sum + list.length,
    0,
  )
  const coreModules = PORTAL_MODULES.filter((m) => m.status === 'active')

  const stats = [
    { label: '课程文件夹', value: folders.length, icon: FolderOpen },
    { label: '文档资料', value: documents.length, icon: FileText },
    { label: '课程笔记', value: notes.length, icon: NotebookPen },
    { label: '原位注释', value: totalAnnotations, icon: Highlighter },
  ]

  return (
    <div className="flex min-h-screen flex-col bg-[#0c0e12] text-zinc-100">
      {/* Minimalist Top Bar (integrated dark frameless titlebar on desktop) */}
      <header
        className={`qs-titlebar-drag flex h-12 items-center justify-between border-b border-zinc-800/90 bg-[#090b0f] ${
          getDesktopBridge()?.isDesktop
            ? getDesktopBridge()?.platform === 'darwin'
              ? 'pl-[80px] pr-5'
              : 'pl-5 pr-[144px]'
            : 'px-5'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-zinc-100 text-[11px] font-bold text-zinc-950">
            Q
          </div>
          <span className="text-sm font-semibold tracking-tight text-zinc-100">QuickStart</span>
          <span className="text-zinc-700">/</span>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400">
            <LayoutDashboard className="h-3.5 w-3.5" />
            Dashboard
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={onToggleFloatingPad}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
              floatingPadOpen
                ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
            }`}
            title="打开/关闭随手记浮窗 (Alt+N)"
          >
            <StickyNote className="h-3.5 w-3.5 text-amber-300" />
            <span>随手记</span>
          </button>

          <button
            onClick={() => onEnterModule('settings')}
            className="inline-flex items-center gap-2 rounded-md border border-zinc-800 bg-zinc-900/70 px-2.5 py-1 text-[11px] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                backendHealth.online ? 'bg-emerald-400' : 'bg-zinc-500'
              }`}
            />
            <span>{backendHealth.online ? '本地后端在线' : '本地模式'}</span>
          </button>
        </div>
      </header>

      {/* Main Dashboard Grid */}
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-6 py-10">
        {/* Top Welcome + Primary Action */}
        <section className="flex flex-col justify-between gap-4 border-b border-zinc-800/80 pb-7 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Workspace Dashboard
            </p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-50">
              QuickStart
            </h1>
          </div>

          <button
            onClick={() => onEnterModule('library')}
            className="group inline-flex w-fit items-center gap-2 rounded-lg bg-zinc-100 px-5 py-2.5 text-sm font-medium text-zinc-950 transition hover:bg-white"
          >
            <BookOpen className="h-4 w-4" />
            开始学习
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        </section>

        {/* Overview KPI Row */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => {
            const Icon = s.icon
            return (
              <div
                key={s.label}
                className="rounded-xl border border-zinc-800/90 bg-zinc-900/35 px-4 py-3.5"
              >
                <div className="flex items-center justify-between text-zinc-500">
                  <span className="text-xs">{s.label}</span>
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <p className="mt-2 font-mono text-2xl font-semibold text-zinc-100">{s.value}</p>
              </div>
            )
          })}
        </section>

        {/* Parallel Core Modules */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            模块入口
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {coreModules.map((mod) => (
              <button
                key={mod.id}
                onClick={() => onEnterModule(mod.id)}
                className="group flex flex-col justify-between rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-5 text-left transition hover:border-zinc-700 hover:bg-zinc-900/80"
              >
                <div>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-200">
                    <ModuleIcon name={mod.iconName} className="h-4 w-4" />
                  </div>
                  <h3 className="mt-3.5 text-sm font-semibold text-zinc-100">{mod.title}</h3>
                  <p className="mt-1 text-xs text-zinc-400">{mod.tagline}</p>
                </div>

                <span className="mt-5 inline-flex items-center gap-1 text-xs font-medium text-zinc-300 group-hover:text-white">
                  {mod.actionLabel}
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Course Quick Access */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              课程目录
            </h2>
            <button
              onClick={() => onEnterModule('library')}
              className="text-xs text-zinc-400 hover:text-zinc-200"
            >
              进入管理 →
            </button>
          </div>

          {folders.length === 0 ? (
            <button
              onClick={() => onEnterModule('library')}
              className="flex w-full items-center justify-between rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 px-4 py-5 text-xs text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
            >
              <span>暂无课程，点击进入「学习笔记」创建</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <div className="divide-y divide-zinc-800/70 overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-950/50">
              {folders.slice(0, 6).map((folder) => {
                const count = documents.filter((d) => d.folderId === folder.id).length
                const noteCount = notes.filter((n) => n.folderId === folder.id).length
                const annCount = documents
                  .filter((d) => d.folderId === folder.id)
                  .reduce((sum, d) => sum + (annotationsMap[d.id]?.length ?? 0), 0)
                return (
                  <button
                    key={folder.id}
                    onClick={() => onOpenFolderDirect(folder.id)}
                    className="group flex w-full items-center justify-between px-4 py-3 text-left text-xs transition hover:bg-zinc-900/70"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <FolderOpen className="h-4 w-4 shrink-0 text-zinc-400 group-hover:text-zinc-200" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-zinc-100">{folder.name}</p>
                        {folder.description && (
                          <p className="truncate text-[11px] text-zinc-500">
                            {folder.description}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-4 text-[11px] text-zinc-500">
                      <span>{count} 文件</span>
                      <span>{noteCount} 笔记</span>
                      {annCount > 0 && <span className="text-amber-300/90">{annCount} 注释</span>}
                      <ArrowRight className="h-3.5 w-3.5 text-zinc-600 transition group-hover:translate-x-0.5 group-hover:text-zinc-300" />
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
