import { X } from 'lucide-react'
import { QuickStartLogo } from './QuickStartLogo'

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

const GUIDE_ITEMS = [
  {
    index: '01',
    title: '按课程管理文件夹',
    desc: '新建课程时可直接选本地目录，保留原有多级结构；所有标注、重命名和移动都只保存在软件内，不改动硬盘原文件。',
  },
  {
    index: '02',
    title: 'PPT / Word 自动转 PDF',
    desc: '导入 PPT、Word、Excel 时会自动生成 PDF 副本以支持划词翻译和原位批注。桌面端优先调用本机 Office 或 LibreOffice 保留原排版，未安装时仅提取正文；图片和课程笔记也支持转成 PDF。',
  },
  {
    index: '03',
    title: '分课程学科与术语表',
    desc: '每门课可单独设置学科并添加常用术语，翻译时只对当前课程生效，避免不同学科之间互相影响。',
  },
  {
    index: '04',
    title: '随手记与公式输入',
    desc: '按 Alt + N 打开随手记，可直接新建或继续编辑已有课程笔记；写公式可按 Ctrl + M 打开公式框，或输入 / 按中文搜符号。',
  },
]

export function OnboardingModal({ open, onDismiss, onOpenManual }: OnboardingModalProps) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onDismiss}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-xl border border-zinc-800 bg-[#11141a] shadow-2xl shadow-black/75"
      >
        {/* Plain, restrained header */}
        <div className="flex items-start justify-between gap-4 border-b border-zinc-800/80 px-6 py-4">
          <div className="flex items-start gap-3">
            <QuickStartLogo size={28} className="mt-0.5 shrink-0 text-zinc-100" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">QuickStart 使用说明</h2>
              <p className="mt-1 text-xs text-zinc-500">
                仅首次打开时显示，后续可随时在「使用手册」中查看。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-md p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
            title="关闭"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Clean single-column monochrome list */}
        <div className="divide-y divide-zinc-800/70 px-6 py-1">
          {GUIDE_ITEMS.map((item) => (
            <div key={item.index} className="flex items-start gap-3.5 py-3.5">
              <span className="mt-0.5 font-mono text-[11px] font-medium text-zinc-600">
                {item.index}
              </span>
              <div className="min-w-0">
                <h3 className="text-xs font-medium text-zinc-100">{item.title}</h3>
                <p className="mt-1 text-xs leading-5 text-zinc-400">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Simple footer */}
        <div className="flex items-center justify-between border-t border-zinc-800/80 bg-[#0d1015] px-6 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onDismiss}
              className="text-xs text-zinc-500 transition hover:text-zinc-300"
            >
              不再提示
            </button>
            {onOpenManual && (
              <button
                type="button"
                onClick={() => {
                  onDismiss()
                  onOpenManual()
                }}
                className="text-xs text-zinc-400 transition hover:text-zinc-200"
              >
                打开手册
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-white"
          >
            知道了
          </button>
        </div>
      </div>
    </div>
  )
}
