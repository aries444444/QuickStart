# QuickStart

平时看英文教材、课件和论文的时候，经常要同时开 PDF 阅读器、翻译软件、笔记软件和浏览器查资料，切来切去很打断思路。QuickStart 是一个本地优先的桌面自学工具，把课程文件管理、文档阅读、划词翻译、原位批注、公式笔记和侧边问答都放进了同一个窗口里。

[下载最新版本](https://github.com/aries444444/QuickStart/releases/latest) | [更新日志](CHANGELOG.md)

<p align="center">
  <img src="docs/assets/preview-workspace.png" alt="QuickStart 阅读与侧边学习助手界面" width="100%" />
</p>

## 阅读、翻译和批注

打开课件或论文后，可以用多标签页同时翻看几份资料，软件会自动记住每份文档上次看到哪一页以及缩放比例。导入的 PPT、Word 和 Excel 在桌面端会优先调用本机 Office 或 LibreOffice 转成 PDF 副本，扫描版 PDF 和图片则会自动跑 OCR 并尽量保留上下标结构。

看外文资料时点一下「翻译」，直接划选句子或公式就能出译文。免费通道拿来查大意够用，如果填了自己的模型 API Key，也可以在「设置 / 翻译与 OCR」里把划词引擎切成模型 API，整句翻译会结合当前课程的学科语境和术语表。译文浮窗里还带了美音、英音和中文译文朗读，遇到不认识的数学符号也能直接听读法。

需要做记号的时候切到「注释」，可以在原文上叠五种颜色的高亮和批注，所有内容单独存成数据，不会改动硬盘里的原文件。读文档时按 `Alt + N` 会呼出「随手记」和手写画板，笔记和批注里都支持 `Ctrl + M` 可视化公式输入、`/` 搜索符号、`;短码` 快输以及简单的函数图像绘制。

## 课程目录与学科设置

每门课对应一个文件夹，直接拖入或导入整套本地目录就能保留原来的多级结构，导入进来的是副本，删改都不会动到你原本存好的文件。界面按 Windows 文件资源管理器的习惯来做，左侧有可展开的目录树，支持面包屑和前进后退、新建空白 `.md` 或 `.txt` 文档、拖拽移动、剪切复制粘贴、右键菜单以及删除二次确认。

新建或导入课程时可以顺手选一下学科（数学、物理、计算机、经济金融、生物医学或人文社科），后面做划词翻译时会自动套用对应术语，侧边问答也会按需带上该学科的基础参考文档。

<p align="center">
  <img src="docs/assets/preview-library.png" alt="QuickStart 课程目录管理界面" width="100%" />
</p>

## 侧边学习助手与本地检索

按 `Alt + A` 可以拉出侧边问答面板，填入你自己的模型 API Key 就能直接连主流大模型。提问时它不是只看你发出去的那一句话，而是可以自己去翻整门课的资料、跳到对应页码、读你写过的笔记，回答里带出的 `[文档名 P页码]` 点一下就能跳回原页。

为了不让普通电脑装一堆环境，桌面端直接内置了一个纯 CPU 运行的轻量语义检索模块，不需要独显、Python 或 Ollama。导入 PDF 后会在后台默默建好索引，配合关键词检索一起找资料。长期记忆也会跟着你的学习过程动态更新，上下文聊长了可以用 `/compact` 压缩，需要接外部工具的话还内置了标准 MCP 客户端（支持 `stdio` 和 `Streamable HTTP`）。

## 学习记录与主题

首页放了一张按天统计的学习热力图，把每天的阅读时长、批注、笔记、查译和提问都记在一起，可以切近半年或近一年看节奏，也能点开某一天看明细或展开月度概览。界面默认是深色，习惯白底黑字的话可以在设置里切到浅色主题。

<p align="center">
  <img src="docs/assets/preview-dashboard.png" alt="QuickStart 首页与学习热力图" width="100%" />
</p>

## 安装和运行

### 直接下载桌面版

去 [Releases 页面](https://github.com/aries444444/QuickStart/releases/latest) 下对应系统的包就行：

- Windows：推荐下载 `QuickStart-*-win-x64-setup.exe` 安装版，或者下 `QuickStart-*-win-x64.zip` 解压直接运行。覆盖升级时原来的课程、批注和笔记都会保留。
- macOS：Apple Silicon 芯片下 `arm64.dmg`，Intel 芯片下 `x64.dmg`。

### 从源码运行或打包

```bash
git clone https://github.com/aries444444/QuickStart.git
cd QuickStart
npm install
npm run dev
```

启动后在浏览器打开 `http://localhost:5173`。如果要自己打桌面安装包：

```bash
npm run desktop:release:win   # Windows 安装包和 zip
npm run desktop:release:mac   # macOS dmg 和 zip（需在 macOS 下运行）
```

## 快捷键和斜杠指令

| 操作 | 快捷键 |
| :--- | :--- |
| 打开或收起侧边学习助手 | `Alt + A` |
| 阅读文档时呼出随手记和画板 | `Alt + N` |
| 打开可视化公式编辑框 | `Ctrl + M` |
| 搜索并插入 LaTeX 符号 | `/ + 关键词` |
| 短码快速输入符号（如 `;a` `;inf` `;->`） | `;短码 + 空格` |
| 目录内重命名、删除、剪切复制粘贴 | `F2` / `Del` / `Ctrl + X/C/V` |
| 目录前进后退、新建文件夹 | `Alt + ←/→` / `Ctrl + Shift + N` |
| 关闭对应文档标签页 | 鼠标中键点击标签 |

在侧边助手输入框里敲 `/` 会弹出指令菜单，常用的有 `/start`（新对话）、`/compact`（压缩上下文并沉淀记忆）、`/search`（本地检索本课资料）、`/memory`（查看或写入记忆）、`/context`（查看当前模型与索引状态）、`/mcp`、`/export` 和 `/clear`。

## 支持的格式与数据存放

目前支持 PDF、PPT/PPTX、Word、Excel/CSV、常见图片（PNG/JPG/WEBP/BMP）、Markdown、TXT、HTML、JSON、TeX 和 EPUB。所有导入的副本、批注、笔记、对话和记忆都存在本地用户数据目录里，和软件安装目录分开，不上传也不改动你的原始文件。
