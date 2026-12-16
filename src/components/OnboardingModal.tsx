import {
  Check,
  FileOutput,
  FolderOpen,
  Languages,
  Sigma,
  Sparkles,
  X,
} from 'lucide-react'

export const ONBOARDING_STORAGE_KEY = 'quickstart:onboarding-seen:v1'

export function hasSeenOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) === '1'
  } catch {
    return true
  }
}

export function markOnboardingSeen(): void {
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, '1')
  } catch {
    // Ignore quota errors
  }
}

interface OnboardingModalProps {
  open: boolean
  onDismiss: () => void
  onOpenManual?: () => void
}

const GUIDE_CARDS = [
  {
    icon: FolderOpen,
    accent: 'text-zinc-200 bg-zinc-800/90 border-zinc-700/80',
    title: '整门课导入 · 原目录保留',
    desc: '在「学习笔记」新建课程时可直接选本地文件夹，自动预填课程名并完整保留原有子目录。所有高亮、重命名与移动均只读隔离，绝不修改硬盘源文件。',
  },
  {
    icon: FileOutput,
    accent: 'text-sky-300 bg-sky-500/15 border-sky-500/30',
    title: 'PPT / Word / 图片内置转 PDF',
    desc: '导入 PPT、Word、Excel 时，桌面端会自动调用本机 Office 或 LibreOffice 静默转为原版排版 PDF（无 Office 时自动降级轻量版），立即兼容划词翻译与 5 色注释；图片与课程笔记也支持一键转/导出 PDF。',
  },
  {
    icon: Languages,
    accent: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
    title: '课程级精准翻译与术语表',
    desc: '每门课可独立选择学科（默认「通用」，不同学科互不干扰）并维护本课术语表。划词翻译自动清洗 PDF 断行并保护公式，译文浮窗支持一键「+ 记术语」。',
  },
  {
    icon: Sigma,
    accent: 'text-amber-300 bg-amber-400/15 border-amber-400/30',
    title: '随手记合一 · 可视化 LaTeX 公式',
    desc: '任意页面按 Alt + N 打开随手记，可新建或继续已有课程笔记（文字与画板实时同步）。笔记与注释中按 Ctrl + M 唤出可视化公式盒，或输 / 中文搜符号、;a 空格快打符号，免编译实时规整排版。',
  },
]

export function OnboardingModal({ open, onDismiss, onOpenManual }: OnboardingModalProps) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onDismiss}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-zinc-800 bg-[#11141b] shadow-2xl shadow-black/80"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-zinc-800/90 bg-[#0d1016] px-6 py-5">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-[11px] font-medium text-zinc-300">
              <Sparkles className="h-3 w-3 text-amber-300" />
              欢迎使用 QuickStart
            </div>
            <h2 className="mt-2 text-lg font-semibold tracking-tight text-zinc-50">
              快速了解核心功能
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              本引导仅在首次打开时显示，随时可取消，后续可在「使用手册」中重新查看。
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
            title="关闭引导"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 4 Scannable Cards */}
        <div className="grid grid-cols-1 gap-3 p-6 sm:grid-cols-2">
          {GUIDE_CARDS.map((card) => {
            const Icon = card.icon
            return (
              <div
                key={card.title}
                className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4"
              >
                <div
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${card.accent}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="mt-3 text-xs font-semibold text-zinc-100">{card.title}</h3>
                <p className="mt-1.5 text-[11px] leading-5 text-zinc-400">{card.desc}</p>
              </div>
            )
          })}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/90 bg-[#0d1016] px-6 py-3.5">
          <button
            type="button"
            onClick={onDismiss}
            className="text-xs text-zinc-400 transition hover:text-zinc-200"
          >
            跳过引导，不再提示
          </button>

          <div className="flex items-center gap-2">
            {onOpenManual && (
              <button
                type="button"
                onClick={() => {
                  onDismiss()
                  onOpenManual()
                }}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
              >
                查看完整使用手册
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-white"
            >
              <Check className="h-3.5 w-3.5" />
              开始使用
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
