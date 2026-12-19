/**
 * Native Skill: QuickStart Guide (Progressive Disclosure Software Manual).
 *
 * Mirrors the in-app manual and actual UI paths so the built-in assistant can
 * answer questions about QuickStart itself accurately on demand, with zero
 * permanent context bloat during normal subject studying.
 */

export interface QuickStartGuideSection {
  id: string
  title: string
  summary: string
  keywords: string[]
  content: string
}

export const QUICKSTART_GUIDE_META = {
  id: 'quickstart-guide',
  name: 'QuickStart 使用手册',
  description:
    'QuickStart 软件自身的操作手册与导航索引，覆盖课程目录、文档阅读与转 PDF、划词翻译与朗读、原位批注与公式输入、学习助手与斜杠指令、教材扩展包、开放连接器、热力图与数据安全。',
} as const

export const QUICKSTART_GUIDE_SECTIONS: QuickStartGuideSection[] = [
  {
    id: 'overview',
    title: '快速开始与数据存放',
    summary: '首页入口、多标签阅读、本地数据存储位置与覆盖升级保留说明。',
    keywords: ['快速开始', '首页', 'dashboard', '开始学习', '数据', '升级', '丢失', '原文件', '隐私', '安全', '备份', '目录'],
    content: `## 快速开始与数据存放

1. **进入学习**：在首页（Dashboard）点击右上角「开始学习」进入课程资料库，随时点左上角「Dashboard」返回首页。
2. **多标签页阅读**：点击任意文档会在顶栏新建独立标签页，可同时打开多份课件或论文，鼠标中键点击标签即可关闭。每份文档独立记住上次停留的页码、滚动位置与缩放比例（可在「设置 → 常规与导出」关闭或清空）。
3. **非破坏性副本**：导入的课程文件全部保存为软件内部副本，重命名、移动、删除、高亮和批注都**不会改动硬盘上的原始文件**。
4. **覆盖升级保留数据**：桌面端把课程数据、批注、笔记、对话归档、长期记忆、热力图和设置保存在系统用户数据目录（与程序安装目录分离）。下载新版安装包覆盖安装或更换便携版时，历史学习数据会自动保留。`,
  },
  {
    id: 'library',
    title: '课程目录与文件管理',
    summary: '新建课程、导入本地文件夹、Windows 资源管理器式目录树与删除二次确认。',
    keywords: ['课程', '文件夹', '目录', '目录树', '导入', '新建', 'md', 'txt', '拖拽', '剪切', '复制', '粘贴', '重命名', '删除', '确认', '学科'],
    content: `## 课程目录与文件管理

1. **创建与导入课程**：在左侧栏点「新建课程」，可直接选择本地课程文件夹批量导入，自动提取目录名并完整保留多级子目录。创建时可顺手选择学科（通用学术、数学/统计、物理/力学、计算机、经济/金融、生物/医学、人文/社科/法学），创建后也可随时在课程顶部修改。
2. **资源管理器操作**：
   - 左侧支持展开和折叠多级子目录树。
   - 顶部提供前进、后退、上一级与可拖放的面包屑地址栏。
   - 点击顶部「新建」可创建子文件夹或空白 \`.md\` / \`.txt\` 文档（打开后直接编辑保存）；点击「导入」可导入文件或整个子文件夹。
   - 支持直接拖拽移动文件与文件夹、右键菜单、框选批量操作。
3. **常用目录快捷键**：\`F2\` 重命名、\`Delete\` 删除、\`Ctrl + X / C / V\` 剪切复制粘贴、\`Alt + ← / →\` 前进后退、\`Ctrl + Shift + N\` 新建文件夹。
4. **删除二次确认**：删除课程、子文件夹、单个或批量文件与笔记时，均会弹出带背景模糊的确认窗口，防止误触。`,
  },
  {
    id: 'reading_convert',
    title: '多格式阅读、格式转 PDF 与 OCR',
    summary: '支持格式清单、PPT/Word/Excel 自动转 PDF、图片转 PDF、扫描件上下标 OCR。',
    keywords: ['格式', 'pdf', 'ppt', 'pptx', 'word', 'docx', 'excel', 'xlsx', 'epub', '图片', '转pdf', '转换', 'office', 'libreoffice', 'ocr', '扫描', '上下标'],
    content: `## 多格式阅读、格式转 PDF 与 OCR

1. **支持格式**：PDF、PPT/PPTX、Word（.doc/.docx）、Excel/CSV（.xls/.xlsx/.csv）、常见图片（PNG/JPG/WEBP/BMP）、Markdown/TXT/HTML/JSON/TeX、EPUB。
2. **Office 自动转 PDF**：在桌面端导入 \`.ppt/.pptx/.doc/.docx/.xls/.xlsx\` 时，后台会自动调用本机 Microsoft Office 或 LibreOffice 无损转为原版排版 PDF 副本（未安装时降级为内置文本提取），立刻兼容划词翻译与五色原位批注。
3. **图片与笔记转 PDF**：文件列表图片右侧可点「转 PDF」；课程笔记编辑页右上角支持「导出 PDF」（含完整 LaTeX 公式排版）。
4. **自动 OCR**：导入图片或无文字层的扫描版 PDF 时会自动静默 OCR 识别，并针对二维排版尽量保留数学上标与下标结构。识别语言可在「设置 → 翻译与 OCR」切换中英混合、纯英文或简体中文。`,
  },
  {
    id: 'translation_speech',
    title: '划词翻译、学科术语表与公式朗读',
    summary: '免费翻译与模型 API 切换、学科术语纠偏、美音/英音/中文及数学符号朗读。',
    keywords: ['翻译', '划词', '模型api', 'google', 'mymemory', '术语', '术语表', '学科', '朗读', '读音', '发音', '语音', '美音', '英音', '数学符号'],
    content: `## 划词翻译、学科术语表与公式朗读

1. **划词即译**：阅读文档时点击顶部「翻译」切到翻译模式，光标划选文字即弹出可拖动译文浮窗（自动修复 PDF 断行连字符并保护行内数学公式），译文可一键转存为原位批注。
2. **两种翻译引擎的区别（在「设置 → 翻译与 OCR → 划词翻译引擎」切换）**：
   - **Google 翻译 / MyMemory**（免 Key）：快速查大意；课程选定学科后会在浮窗底部提示命中的专业术语及译法，支持一键「+ 记术语」加入本课自定义术语表。
   - **模型 API**：在同一页面下方填入自己的 API Key 与模型并把划词翻译引擎切为「模型 API」后，划词会结合当前课程的学科语境和术语表做整句专业翻译。
3. **语音与数学符号朗读**：译文浮窗提供美音、英音与中文译文朗读按钮，并针对常见数学符号给出读法提示；桌面端内置纯本地无 Python 朗读通道，离线时自动回退系统语音。`,
  },
  {
    id: 'annotations_notes',
    title: '原位批注、课程笔记、随手记与公式输入',
    summary: '五色高亮批注、汇总笔记、Alt+N 随手记与画板、Ctrl+M 可视化公式与函数图像。',
    keywords: ['注释', '批注', '高亮', '颜色', '笔记', '随手记', '画板', '手写', '公式', 'latex', 'mathlive', '符号', '短码', '函数图像', 'alt+n', 'ctrl+m'],
    content: `## 原位批注、课程笔记、随手记与公式输入

1. **五色原位批注**：阅读文档时点「注释」，选中文字即可叠加五种颜色（暖黄、晴蓝、薄荷、珊瑚、淡紫）的高亮与文字批注，右侧注释栏可按页或颜色筛选，并支持按课程一键汇总成新的 Markdown 笔记。
2. **随手记与手写画板（仅在打开文档时可用）**：阅读文档时按 \`Alt + N\` 或点顶栏「随手记」呼出浮窗，可新建或继续编辑本课笔记，内置文字编辑与手写画板（钢笔、荧光笔、几何图形、底纹、PNG 导出），数据与课程笔记实时双向同步。
3. **三种公式输入方式（笔记、随手记与原位批注通用）**：
   - \`Ctrl + M\`：打开可视化 LaTeX 公式编辑框（光标停在已有公式内按可回改）。
   - \`/ + 关键词\`：按中文、拼音或英文快搜数学符号（如 \`/积分\`、\`/极限\`、\`/属于\`）。
   - \`;短码 + 空格\`：快速输入高频符号（如 \`;a\` \`;e\` \`;d\` \`;inf\` \`;all\` \`;ex\` \`;in\` \`;le\` \`;->\` \`;=>\`）。
4. **函数图像**：在笔记编辑器中可按需插入交互式函数图像（直角坐标多曲线、极坐标、定积分区域着色与数值积分，支持缩放与平移）。`,
  },
  {
    id: 'agent_memory',
    title: '学习助手、对话归档、长期记忆与斜杠指令',
    summary: 'Alt+A 侧边学习助手配置、工具调用、跳页引用、长期记忆和全部斜杠指令。',
    keywords: ['ai', '导师', '助手', 'alt+a', 'api', 'key', '对话', '历史', '归档', '记忆', '画像', '检索', 'rag', '斜杠', '指令', 'compact', 'start', 'context', 'memory', 'search', 'skills', 'mcp', 'export', '跳页', '沉淀'],
    content: `## 学习助手、长期记忆与斜杠指令

1. **打开与配置**：任意界面按 \`Alt + A\` 或点顶栏「AI 导师」打开侧边栏；在「设置 → 模型 API」选择常用服务商与模型预设（或自定义接口）并填入自己的 API Key，支持一键拉取服务商最新模型列表。
2. **跨全课查证与跳页**：提问时助手会自动通过本地混合检索（内置纯 CPU 语义模块 + BM25，无需 Python、Ollama 或独显）查找整门课资料，也可自主调用工具翻阅任意页码和课程笔记。回答中的 \`[文档名 · P页码]\` 支持直接点击跳转到原页；结果可一键沉淀为当前页批注或独立课程笔记。
3. **对话归档与长期记忆**：历史对话自动本地存档，支持搜索、按时间分组、置顶、重命名、归档和导出 Markdown。长期记忆在「画像」页可见可删，区分常驻偏好与按需语义召回的薄弱点/已掌握点。
4. **全部斜杠指令（输入框键入 \`/\` 呼出菜单）**：
   - \`/start [问题]\`（别名 \`/new\`）：开启新对话
   - \`/compact [重点]\`：将长对话压缩为摘要，缩减后续上下文占用并外溢沉淀关键知识点进长期记忆
   - \`/search <关键词>\`：零费用本地混合检索当前课程资料
   - \`/memory [内容]\`：查看或直接写入当前课程长期记忆
   - \`/context\`（别名 \`/status\`）：查看模型、上下文占用、课程索引、学科参考、教材扩展包、连接器与 MCP 状态
   - \`/skills\`：查看本课已启用的教材扩展包与已开启连接器
   - \`/mcp\`：查看或配置外部 MCP 服务
   - \`/export\` / \`/clear\` / \`/help\`：导出 Markdown、清空对话或查看帮助`,
  },
  {
    id: 'skills_connectors',
    title: '教材扩展包、开放连接器与 MCP 扩展',
    summary: '从 GitHub 下载或导入本地 Skill（.zip / SKILL.md / 文件夹），开启公式验算、arXiv、Wikipedia、Obsidian、Anki 与 MCP。',
    keywords: ['skill', '扩展包', '教材包', 'github', 'zip', '导入', '连接器', 'connector', '公式验算', '计算', 'arxiv', '论文', 'wikipedia', '维基', 'obsidian', 'anki', 'ankiconnect', 'mcp', 'stdio', 'http'],
    content: `## 教材扩展包、开放连接器与 MCP 扩展

所有扩展都在 **「AI 导师 → 设置」** 中统一管理（默认折叠，按需展开）：

1. **教材扩展包（Skill）**：
   - **在线拉取**：点击「从 GitHub 获取」可浏览并一键安装各学科公开教材精炼包（包含导览、分章高密度知识点与原教材链接）。
   - **用户自定义导入**：点击「导入文件」支持导入 \`.zip\` 扩展包、单个 \`SKILL.md\`（兼容 YAML 头部）或多个 \`.md\` 文件；点击「文件夹」可直接导入整个本地 Skill 目录。
   - **按课开关**：每门课可独立勾选启用哪些扩展包；检索优先级严格低于你自己的课程文档和笔记。
2. **开放连接器（仅接本机开放工具与公开科研接口）**：
   - **公式验算**（默认开启）：纯本机精确验算表达式、导数、定积分、表达式等价以及 9 类矩阵运算（行列式、秩、RREF、求逆、解线性方程组、乘法、特征值与特征对残差）。
   - **arXiv**（默认开启）：通过公开接口按关键词或编号检索论文摘要与 PDF 链接。
   - **Wikipedia**（默认开启）：查询中英文词条摘要与出处链接。
   - **Obsidian**（桌面端可选）：绑定本机 Markdown 笔记库文件夹，支持跨课检索历史笔记或将总结写入指定子目录。
   - **Anki**（桌面端可选）：仅连接本机运行的 AnkiConnect（\`127.0.0.1\`），支持将知识点推送为记忆卡片。
3. **MCP 工具服务（桌面端）**：支持标准 MCP 协议（\`stdio\` 与 \`Streamable HTTP\`），在「MCP 工具服务」直接粘贴 JSON 配置保存并连接即可。`,
  },
  {
    id: 'heatmap_settings',
    title: '学习热力图、主题切换与导出设置',
    summary: '首页热力图交互、月度概览、深浅主题切换、默认导出文件夹与阅读位置开关。',
    keywords: ['热力图', 'heatmap', '活跃', '连续', '月度', '统计', '主题', '浅色', '深色', '白底', '导出', '下载', '设置', '排错', '报错'],
    content: `## 学习热力图、主题切换与导出设置

1. **首页学习热力图**：在 Dashboard 核心区按天汇总阅读时长、原位批注、课程笔记、查词翻译与问答次数。支持切换「近半年 / 近一年」、三套配色（翠绿、极光蓝、暖琥珀）、悬停查看当日统计、点击方块展开单日明细、悬停右下角色块筛选活跃强度，以及查看底部的月度活动概览。
2. **外观主题**：在 **「设置 → 常规与导出 → 外观主题」** 可一键切换「深色（默认）」与「浅色（白底黑字）」，桌面端窗口标题栏会同步适配。
3. **导出目录与阅读位置**：在同一页面可设置默认导出文件夹（桌面端保存 PDF / Markdown / 图片时直达该目录），也可开关或清空「保留每个文件的上次阅读位置」。`,
  },
]

function tokenize(text: string): string[] {
  const lower = text.toLowerCase()
  const ascii = lower.match(/[a-z0-9_+.-]{2,}/g) ?? []
  const cjkRuns = lower.match(/[\u4e00-\u9fff]+/g) ?? []
  const cjk: string[] = []
  for (const run of cjkRuns) {
    if (run.length <= 2) {
      cjk.push(run)
    } else {
      for (let i = 0; i < run.length - 1; i++) cjk.push(run.slice(i, i + 2))
    }
  }
  return [...new Set([...ascii, ...cjk])]
}

export function formatQuickStartGuideToc(): string {
  const lines = [
    `# ${QUICKSTART_GUIDE_META.name}（目录）`,
    QUICKSTART_GUIDE_META.description,
    '',
    ...QUICKSTART_GUIDE_SECTIONS.map(
      (s, i) => `${i + 1}. \`${s.id}\` — **${s.title}**：${s.summary}`,
    ),
    '',
    '提示：再次调用 `lookup_quickstart_guide` 并传入章节 id 或具体问题关键词，即可读取对应章节详情。',
  ]
  return lines.join('\n')
}

export function lookupQuickStartGuide(topic?: string): {
  matchedIds: string[]
  summary: string
  content: string
} {
  const q = String(topic || '').trim()
  if (!q || /^(toc|index|all|目录|总览|手册)$/i.test(q)) {
    return {
      matchedIds: QUICKSTART_GUIDE_SECTIONS.map((s) => s.id),
      summary: `使用手册目录（${QUICKSTART_GUIDE_SECTIONS.length} 章）`,
      content: formatQuickStartGuideToc(),
    }
  }

  const lowerQ = q.toLowerCase()
  const exact = QUICKSTART_GUIDE_SECTIONS.find(
    (s) => s.id === lowerQ || s.title.toLowerCase() === lowerQ,
  )
  if (exact) {
    return {
      matchedIds: [exact.id],
      summary: exact.title,
      content: exact.content,
    }
  }

  const tokens = tokenize(q)
  const scored = QUICKSTART_GUIDE_SECTIONS.map((s) => {
    let score = 0
    const titleLower = s.title.toLowerCase()
    const bodyLower = s.content.toLowerCase()
    for (const kw of s.keywords) {
      const k = kw.toLowerCase()
      if (lowerQ.includes(k) || k.includes(lowerQ)) score += 8
    }
    for (const tok of tokens) {
      if (titleLower.includes(tok)) score += 6
      if (s.keywords.some((kw) => kw.toLowerCase().includes(tok))) score += 4
      if (bodyLower.includes(tok)) score += 1.5
    }
    return { section: s, score }
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)

  if (scored.length === 0) {
    return {
      matchedIds: [],
      summary: '返回使用手册目录',
      content: `未直接匹配到「${q}」对应章节，以下是完整手册目录：\n\n${formatQuickStartGuideToc()}`,
    }
  }

  const top = scored.slice(0, 2).map((s) => s.section)
  const otherToc = QUICKSTART_GUIDE_SECTIONS.filter((s) => !top.includes(s))
    .map((s) => `- \`${s.id}\` ${s.title}`)
    .join('\n')

  return {
    matchedIds: top.map((s) => s.id),
    summary: top.map((s) => s.title).join('，'),
    content: [
      ...top.map((s) => s.content),
      otherToc ? `\n---\n其它可查阅手册章节：\n${otherToc}` : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
  }
}
