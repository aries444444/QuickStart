<div align="center">

# QuickStart

**对自学者友好的本地桌面学习工作台。把一整门课的阅读、翻译、批注、笔记和问答，收进同一个窗口。**

<p>
  <a href="https://github.com/aries444444/QuickStart/releases/latest">
    <img src="https://img.shields.io/github/v/release/aries444444/QuickStart?style=flat-square&color=18181b&label=Release" alt="Latest Release" />
  </a>
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS-18181b?style=flat-square" alt="Platform" />
  <img src="https://img.shields.io/badge/Self--Study%20Friendly-Free%20%26%20Local--First-18181b?style=flat-square" alt="Self-Study Friendly" />
</p>

<p>
  <a href="https://github.com/aries444444/QuickStart/releases/latest"><strong>下载桌面版</strong></a>
  &nbsp;|&nbsp;
  <a href="#核心体验">核心体验</a>
  &nbsp;|&nbsp;
  <a href="#安装与运行">安装与运行</a>
  &nbsp;|&nbsp;
  <a href="CHANGELOG.md">更新日志</a>
</p>

<br />

<img src="docs/assets/preview-workspace.png" alt="QuickStart 主界面：阅读讲义与侧边学习助手" width="100%" />

</div>

<br />

## 为什么做 QuickStart

平时啃外文教材、课件和论文，桌面上往往同时摊着 PDF 阅读器、翻译软件、笔记软件和聊天网页，思路总在切窗口的过程中断掉；不少好用的学习工具要么按月收费，要么需要折腾复杂的本地环境。QuickStart 希望做到真正对自学者友好：预算有限的新手不花钱、不配环境就能跑通完整自学流程，有更高要求的重度用户也能按需解锁教材扩展包、开放连接器和自定义工作流。

| 以前自学 | 用 QuickStart |
| :--- | :--- |
| 课件散落在各处，PPT、Word、PDF 要换不同软件开 | 整套课程文件夹直接导入并保留目录层级，Office 文件自动转 PDF 副本 |
| 遇到生词和数学符号要复制出去查，公式还经常被翻乱 | 光标一划直接翻译并保护公式，支持美音、英音、译文朗读与符号读法 |
| 批注和笔记分散在不同软件里，考前很难串起来 | 原文五色高亮批注不改原文件，随手记、公式盒和手写画板随时呼出 |
| 问通用大模型只能一页页贴上下文，很难跨讲义查证 | 侧边助手可自主检索整门课资料与笔记，回答直接附带可跳转页码 |

---

## 核心体验

### 划一下就翻译，公式和读音一起解决

打开文档后支持多标签页同时翻阅，软件会自动记住每份文件上次停留的页码和缩放比例。遇到扫描版 PDF 或图片会自动识别文字，并尽量保留二维上下标结构。

切到「翻译」后划选任意句子即可出译文。免费通道拿来速查大意足够顺手；如果在设置里填了自己的模型 API Key 并切到「模型 API」，划词翻译会结合当前课程的学科背景和术语表整句意译。浮窗里内置美音、英音和中文译文朗读，看不准怎么念的数学符号也能直接听读法。

切到「注释」可以在原文上叠加五色高亮与文字批注，支持整门课汇总导出。阅读时按 `Alt + N` 呼出随手记与手写画板，在笔记和批注里都能用 `Ctrl + M` 可视化编辑 LaTeX 公式、`/` 搜符号、`;短码` 快输以及画函数图像。

---

### 像用本地资源管理器一样管理整门课

每门课独立建库，支持直接导入本地多级目录。界面延续 Windows 文件资源管理器的操作直觉：左侧可展开目录树，顶部有前进后退与面包屑导航，支持新建空白 `.md` 或 `.txt` 文档、拖拽移动、剪切复制粘贴、右键菜单和删除二次确认。

新建或导入课程时可以顺手选定学科，支持数学、物理、计算机、经济金融、生物医学和人文社科，既用于专业术语翻译，也会为该课程的侧边助手按需挂接基础学科参考文档。

<p align="center">
  <img src="docs/assets/preview-library.png" alt="QuickStart 课程目录管理" width="100%" />
</p>

---

### 懂你整门课的侧边学习助手，还能按学科装教材包

按 `Alt + A` 打开侧边学习助手，填入你自己的模型 API Key 就能直连主流大模型。提问时它不仅看当前页，还能主动检索整门课的资料、按页翻阅原文、读取你写过的笔记，回答中的 `[文档名 P页码]` 点一下就能跳回原页。桌面端直接内置纯 CPU 运行的轻量语义检索，不需要独立显卡，也不用另装 Python 或 Ollama。

如果要往更深的方向学，可以在「设置」里按需展开两类进阶扩展：一类是按独立课程和理论划分的**教材扩展包**，目前仓库已提供覆盖数学、物理、计算机、经济金融与生物医学共 28 套中英文权威教材精炼包，从微积分、线性代数一路到实分析、抽象代数、拓扑、测度论、泛函分析、微分几何、量子力学、系统底层、机器学习与因果推断，支持从 GitHub 一键获取，也支持导入你自己的 `.zip`、单个 `SKILL.md` 或本地文件夹；另一类是零风控的**开放连接器**，覆盖本机公式验算、arXiv 论文检索、Wikipedia 查证、本地 Obsidian 笔记库读写、本机 Anki 制卡，以及支持 `stdio` 和 `Streamable HTTP` 的标准 MCP 服务。

---

### 把每天的学习节奏，画成一张热力图

首页按天汇总你的阅读时长、批注、笔记、查译和提问记录，提供近半年和近一年两种时间跨度，支持查看单日明细、展开月度活动概览以及切换三套热力图配色。整体界面提供深色与浅色两套主题，按习惯切换。

<p align="center">
  <img src="docs/assets/preview-dashboard.png" alt="QuickStart 首页与学习热力图" width="100%" />
</p>

---

## 对自学者友好，新手零门槛，进阶有上限

| 不花钱也能跑通主流程 | 不挑设备、零环境折腾 | 绝不破坏你的原文件 |
| :--- | :--- | :--- |
| 开源免费，阅读、划词翻译与朗读、原位批注、公式笔记和热力图全部开箱可用，按需再接自己的 API Key 或扩展包。 | 语义检索、公式验算、PDF 渲染和桌面朗读全部随安装包内置，不需要独立显卡、Python 或 Ollama。 | 导入资料全部保存为独立副本，批注、笔记、对话和记忆存在本地用户数据目录，覆盖升级不会丢失历史数据。 |

---

## 安装与运行

### 下载桌面安装包

前往 [GitHub Releases](https://github.com/aries444444/QuickStart/releases/latest) 获取最新版本：

| 平台 | 文件名 | 说明 |
| :--- | :--- | :--- |
| Windows 安装版 | `QuickStart-*-win-x64-setup.exe` | 标准安装程序，覆盖升级自动保留历史数据 |
| Windows 便携版 | `QuickStart-*-win-x64.zip` | 免安装压缩包，解压后双击即可运行 |
| macOS Apple Silicon | `QuickStart-*-mac-arm64.dmg` | 适用于 M 系列芯片 Mac |
| macOS Intel | `QuickStart-*-mac-x64.dmg` | 适用于 Intel 芯片 Mac |

### 本地开发与自行打包

```bash
git clone https://github.com/aries444444/QuickStart.git
cd QuickStart
npm install
npm run dev
```

启动后访问 `http://localhost:5173`。如需自行构建安装包：

```bash
npm run desktop:release:win   # 构建 Windows 安装包与 zip
npm run desktop:release:mac   # 在 macOS 下构建 dmg 与 zip
```

---

<details>
<summary><strong>查看常用快捷键与斜杠指令</strong></summary>

<br />

### 快捷键

| 操作 | 快捷键 |
| :--- | :--- |
| 打开或收起侧边学习助手 | `Alt + A` |
| 阅读文档时呼出随手记和画板 | `Alt + N` |
| 打开可视化 LaTeX 公式盒 | `Ctrl + M` |
| 搜索并插入 LaTeX 符号 | `/ + 关键词` |
| 短码快速输入符号，如 `;a` `;inf` `;->` | `;短码 + 空格` |
| 目录内重命名、删除、剪切复制粘贴 | `F2` / `Del` / `Ctrl + X/C/V` |
| 目录前进后退、新建文件夹 | `Alt + ←/→` / `Ctrl + Shift + N` |
| 关闭对应文档标签页 | 鼠标中键点击标签 |

### 学习助手斜杠指令

在输入框敲 `/` 可调出指令菜单：

| 指令 | 作用 |
| :--- | :--- |
| `/start [问题]` 或 `/new` | 开启新对话 |
| `/compact [重点]` | 压缩当前上下文为摘要，并将关键结论写入长期记忆 |
| `/search <关键词>` | 本地混合检索当前课程资料，返回可跳页结果 |
| `/memory [内容]` | 查看或直接记录当前课程长期记忆 |
| `/context` | 查看当前模型、上下文占用、课程索引、教材扩展包、连接器与 MCP 状态 |
| `/skills` | 查看本课已启用的教材扩展包与已开启连接器 |
| `/mcp` `/export` `/clear` `/help` | 管理 MCP 服务、导出 Markdown、清空对话或查看帮助 |

</details>
