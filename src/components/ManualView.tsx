import { useState } from 'react'
import {
  BookMarked,
  FileOutput,
  FolderOpen,
  Highlighter,
  Keyboard,
  Languages,
  Plug,
  Sparkles,
} from 'lucide-react'

const SECTIONS = [
  { id: 'overview', label: '快速开始', icon: BookMarked },
  { id: 'library', label: '课程与文件管理', icon: FolderOpen },
  { id: 'convert', label: '内置格式转 PDF', icon: FileOutput },
  { id: 'translate', label: '划词翻译与学科术语表', icon: Languages },
  { id: 'annotations', label: '原位注释与课程笔记', icon: Highlighter },
  { id: 'shortcuts', label: '快捷键与技巧', icon: Keyboard },
  { id: 'architecture', label: '工具与导出设置', icon: Plug },
] as const

type SectionId = (typeof SECTIONS)[number]['id']

interface ManualViewProps {
  onReopenOnboarding?: () => void
}

export function ManualView({ onReopenOnboarding }: ManualViewProps) {
  const [active, setActive] = useState<SectionId>('overview')

  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/90 pb-5">
        <h1 className="text-xl font-semibold tracking-tight text-zinc-100">使用手册</h1>
        {onReopenOnboarding && (
          <button
            type="button"
            onClick={onReopenOnboarding}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            重新查看新手引导
          </button>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-12">
        {/* Left TOC */}
        <nav className="space-y-1 md:col-span-3">
          {SECTIONS.map((s) => {
            const Icon = s.icon
            const isActive = active === s.id
            return (
              <button
                key={s.id}
                onClick={() => setActive(s.id)}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                  isActive
                    ? 'bg-zinc-800/90 text-zinc-100'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {s.label}
              </button>
            )
          })}
        </nav>

        {/* Right Documentation Body */}
        <article className="space-y-6 rounded-xl border border-zinc-800/90 bg-zinc-900/35 p-6 text-xs leading-6 text-zinc-300 md:col-span-9">
          {active === 'overview' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-zinc-100">快速开始</h2>
              <ol className="list-decimal space-y-2.5 pl-4">
                <li>
                  <strong className="text-zinc-100">从 Dashboard 进入：</strong>
                  点击「开始学习」进入学习笔记模块，顶栏最左侧「Dashboard」可随时返回总控台。
                </li>
                <li>
                  <strong className="text-zinc-100">按课程建立文件夹：</strong>
                  在左侧栏点击「新建课程」，可直接选择一个本地课程文件夹——系统会自动读取文件夹名称预填并允许修改，同时批量导入其中支持的文档。
                </li>
                <li>
                  <strong className="text-zinc-100">多标签页阅读：</strong>
                  点击任意文档即在顶栏以独立标签页打开，支持多份资料同时切换，各自独立记忆页码、缩放与注释状态。
                </li>
              </ol>
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3.5 text-zinc-400">
                <strong className="text-zinc-200">只读安全保障：</strong>
                QuickStart 中的所有重命名、移动课程、删除记录、彩色高亮与注释都独立保存在页面本地存储（或本地后端数据库）中，
                <strong className="text-zinc-200">绝不会修改或删除你硬盘上的任何源文件</strong>。
              </div>
            </div>
          )}

          {active === 'library' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-zinc-100">课程与文件管理</h2>
              <div className="space-y-2.5">
                <p>
                  <strong className="text-zinc-100">支持导入的文档格式：</strong>
                  PDF（<code>.pdf</code>）、Word（<code>.docx/.doc</code>）、PowerPoint（
                  <code>.pptx/.ppt</code>）、Excel / CSV（<code>.xlsx/.xls/.csv</code>）、图片（
                  <code>.png/.jpg/.webp/.bmp</code>）、Markdown / 文本（
                  <code>.md/.txt/.html/.json/.tex</code>）、EPUB（<code>.epub</code>）。
                </p>
                <p>
                  <strong className="text-zinc-100">创建课程文件夹：</strong>
                  支持创建空课程，或在创建弹窗中点击「选择文件夹」直接导入本地目录（自动提取目录名预填为可编辑的课程名）。
                </p>
                <p>
                  <strong className="text-zinc-100">课程编辑与删除：</strong>
                  课程顶部提供「编辑」与「删除课程」按钮；删除前会有二次确认弹窗。
                </p>
                <p>
                  <strong className="text-zinc-100">文件管理与批量操作：</strong>
                  每行文件均提供重命名、移动到其他课程、删除按钮；勾选多选框后可进行批量移动与批量删除。
                </p>
              </div>
            </div>
          )}

          {active === 'convert' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-zinc-100">内置格式转 PDF（兼容 PPT / Word / 图片 / 笔记）</h2>
              <p>
                为了让 PPT、Word、Excel、图片和课程笔记都能无缝使用完整的 PDF 阅读体验（光标划词翻译、5 色原位高亮批注、翻页记忆等），QuickStart 内置了本地格式转 PDF 能力：
              </p>
              <ul className="list-disc space-y-2.5 pl-4">
                <li>
                  <strong className="text-zinc-100">PPT / Word / Excel 导入自动转换：</strong>
                  向课程文件夹导入 <code>.ppt / .pptx / .doc / .docx / .xls / .xlsx</code> 时，桌面端会在后台静默检测并优先调用本机已安装的{' '}
                  <strong className="text-zinc-100">Microsoft Office</strong>（Windows）或{' '}
                  <strong className="text-zinc-100">LibreOffice</strong>（Windows / macOS）将其无损转为原版排版 PDF 副本；若电脑未安装 Office/LibreOffice，则自动降级为内置轻量解析引擎提取文字与页面，不会报错卡住。
                </li>
                <li>
                  <strong className="text-zinc-100">图片一键转 PDF：</strong>
                  在文件列表点击图片右侧的「转 PDF」按钮，可直接由纯前端内置引擎封为 PDF 副本，支持 PDF 缩放、框选 OCR 翻译与 5 色原位批注。
                </li>
                <li>
                  <strong className="text-zinc-100">课程笔记（含 LaTeX 公式）导出 PDF：</strong>
                  在课程笔记编辑页右上角点击「导出 PDF」，可直接把 Markdown 与规整的 KaTeX 数学公式渲染并保存为印刷级 PDF。
                </li>
                <li>
                  <strong className="text-zinc-100">源文件绝对安全：</strong>
                  所有格式转换均在软件内部生成独立副本，绝不会修改或覆盖你硬盘上的原始 PPT / Word / 图片文件。
                </li>
              </ul>
            </div>
          )}

          {active === 'translate' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-zinc-100">划词翻译、学科隔离与术语表</h2>
              <ul className="list-disc space-y-2.5 pl-4">
                <li>
                  <strong className="text-zinc-100">划词即译与断行清洗：</strong>
                  在阅读标签页点击顶部「翻译」进入翻译模式，用光标选取任意文字即弹出可拖动译文浮窗；系统会自动修复 PDF 断行与连字符并保护内联数学公式。
                </li>
                <li>
                  <strong className="text-zinc-100">课程级学科模式（互不干扰）：</strong>
                  在每个课程顶部可独立选择学科（默认「通用学术」，可选数学 / 物理 / 计算机 / 经济金融 / 生物医学 / 人文社科）。设定为「数学」仅增强该课程的数理术语准确率，不会影响其他学科课程。
                </li>
                <li>
                  <strong className="text-zinc-100">本课专属术语表（Glossary）：</strong>
                  点击课程顶部的「术语表」按钮，或在划词译文浮窗中点「+ 记术语」，即可随时维护本课程专属专业词对照；走免费通道时译文下方会高亮展示本句命中的专业术语，走 AI / API 通道时会自动注入提示词精准翻译。
                </li>
                <li>
                  <strong className="text-zinc-100">扫描件 / 图片自动 OCR 与区域翻译：</strong>
                  导入图片或翻到扫描版 PDF 时于后台静默完成 OCR；翻译模式下可直接框选区域识别并翻译。
                </li>
                <li>
                  <strong className="text-zinc-100">译文转注释：</strong>
                  悬浮译文卡片支持一键「复制」或「存为原位注释」。
                </li>
              </ul>
            </div>
          )}

          {active === 'annotations' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-zinc-100">原位注释与课程笔记</h2>
              <ul className="list-disc space-y-2.5 pl-4">
                <li>
                  <strong className="text-zinc-100">原位彩色高亮：</strong>
                  点击顶部「注释」，在工具栏选择高亮颜色（暖黄 / 晴蓝 / 薄荷 / 珊瑚 / 淡紫），光标拖选文档文字后填写批注并保存，高亮会精准覆盖在原文字位置。
                </li>
                <li>
                  <strong className="text-zinc-100">随时改色与编辑：</strong>
                  点击文档上的任意高亮色块、高亮角标，或右侧注释栏中的色点/编辑按钮，即可实时更改颜色、修改文字或删除。
                </li>
                <li>
                  <strong className="text-zinc-100">自由记一笔：</strong>
                  在右侧注释栏点击「+ 记一笔」，无需先划词即可为当前页添加独立笔记。
                </li>
                <li>
                  <strong className="text-zinc-100">多篇课程笔记与随手记一体化管理：</strong>
                  每门课程支持创建和管理多篇独立笔记（搜索、排序、重命名、跨课程移动、批量删除、导出{' '}
                  <code>.md</code>，以及一键汇总本课原位注释为新笔记）。按 <code>Alt + N</code>{' '}
                  或点击顶栏「随手记」打开浮窗时，可直接选择新建一篇课程笔记或点选已有课程笔记继续编写与手绘，文字与画板实时双向同步。
                </li>
                <li>
                  <strong className="text-zinc-100">可视化 LaTeX 公式与免背符号输入：</strong>
                  在课程笔记、随手记与原位注释中均支持三种零负担公式输入：按 <code>Ctrl + M</code>（或点工具栏「公式盒」）打开所见即所得可视化公式框；输入 <code>/</code> 后用中文或英文快搜符号（如 <code>/积分</code>、<code>/极限</code>、<code>/属于</code>）；或敲短码加空格自动转为标准 LaTeX（如 <code>;a</code>→α、<code>;all</code>→∀、<code>;inf</code>→∞、<code>;-&gt;</code>→→）。所有公式均通过 KaTeX 毫秒级实时渲染，无需编译。
                </li>
              </ul>
            </div>
          )}

          {active === 'shortcuts' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-zinc-100">快捷键与操作技巧</h2>
              <div className="divide-y divide-zinc-800/80 rounded-lg border border-zinc-800 bg-zinc-950/60">
                {[
                  ['Alt + N', '在任意页面一键唤出 / 关闭「随手记」笔记与画笔浮窗'],
                  ['Ctrl + M', '在笔记或注释输入框中打开可视化 LaTeX 公式盒（光标在已有公式内可直接可视化修改）'],
                  ['/ + 中文或英文', '在笔记或注释中输入 / 呼出 LaTeX 符号快搜（如 /积分、/属于、/矩阵）'],
                  [';短码 + 空格', '快速插入高频 LaTeX 符号（如 ;a ;e ;d ;inf ;all ;ex ;in ;le ;-> ;=>）'],
                  ['Esc', '关闭当前翻译/注释弹窗，或退出翻译/注释模式回到浏览状态'],
                  ['鼠标中键点击标签页', '快速关闭对应的已打开文档标签页'],
                  ['全局拖放文件', '在工作区任意位置拖入本地文件，自动添加到当前课程文件夹'],
                  ['回车 (Enter)', '在新建课程、重命名文件/课程输入框中快速确认保存'],
                ].map(([key, desc]) => (
                  <div key={key} className="flex items-center justify-between gap-4 px-4 py-2.5">
                    <kbd className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                      {key}
                    </kbd>
                    <span className="text-right text-zinc-400">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {active === 'architecture' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-zinc-100">本地服务与工具扩展</h2>
              <p>QuickStart 支持接入本地增强服务与自定义外部工具：</p>
              <ul className="list-disc space-y-2 pl-4">
                <li>
                  <strong className="text-zinc-100">本地解析与离线翻译服务：</strong>
                  在「系统设置 → 本地服务连接」配置服务地址（默认 <code>http://localhost:8000</code>）并检测连通后，即可自动启用 Office/EPUB 全格式解析、高精度离线 OCR 与毫秒级本地翻译。
                </li>
                <li>
                  <strong className="text-zinc-100">自定义下载与导出目录：</strong>
                  在「系统设置 → 下载与导出位置」指定目标文件夹后，所有导出的笔记、注释 <code>.md</code> 与画板 <code>.png</code> 都会直接保存至该目录。
                </li>
              </ul>
            </div>
          )}
        </article>
      </div>
    </div>
  )
}
