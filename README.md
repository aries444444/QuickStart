# QuickStart

面向个人自学的本地桌面阅读与学习软件，把课程资料管理、多格式阅读、划词翻译、原位批注、公式笔记和学习助手放进同一个窗口。

[下载最新版本](https://github.com/aries444444/QuickStart/releases/latest) · [更新日志](CHANGELOG.md)

## 功能

- **课程目录管理**  
  支持直接导入本地文件夹并保留原有子目录层级（导入仅保存副本，不修改原文件）。提供左侧目录树、前进/后退与面包屑导航、新建空白 `.md / .txt` 文档和子文件夹、拖拽移动、剪切/复制/粘贴、右键菜单以及删除二次确认。

- **多格式阅读、划词翻译与朗读**  
  多标签页阅读常见文档，自动记录每个文件的页码与缩放位置。划词翻译自动处理 PDF 断行并保护数学公式，支持免费翻译和自带模型 API 两种方式；支持美音、英音、中文译文朗读及常见数学符号读法提示。扫描版 PDF 和图片自动 OCR 并保留上下标结构；导入 `.pptx / .docx / .xlsx` 时优先调用本机 Office 或 LibreOffice 生成 PDF 副本。

- **原位批注与公式笔记**  
  在文档原位置添加五色高亮与批注，支持整门课汇总导出。课程笔记、批注和「随手记」支持 `Ctrl + M` 可视化公式编辑、`/` 符号快搜、`;短码 + 空格` 快捷输入以及函数图像绘制；阅读文档时按 `Alt + N` 可打开随手记与手写画板。

- **学习助手（`Alt + A`）**  
  填入自己的模型 API Key 即可在侧边使用。助手可按需检索整门课程的资料、翻阅指定页码、读取笔记并维护长期记忆，回答中的 `[文档名 · P页码]` 可直接点击跳回原页。支持对话归档、结果转存为当前页批注或独立笔记，以及标准 MCP 协议（`stdio` / `Streamable HTTP`）接入外部工具。

- **本地检索与学科支持**  
  桌面端内置轻量本地语义检索（纯 CPU 运行，不依赖 Python、Ollama 或独立显卡），导入 PDF 后在后台索引全课页面，与 BM25 混合召回。创建或导入课程时可选择学科，用于专业术语翻译，并为对应学科按需提供参考文档。

- **学习热力图与主题**  
  首页按天记录阅读时长、批注、笔记、查译和提问，支持切换近半年或近一年视图、查看单日明细与月度概览；设置中提供深色和浅色两套主题。

## 安装与运行

### 下载桌面版

前往 [Releases](https://github.com/aries444444/QuickStart/releases/latest) 下载对应安装包：

- **Windows**：`QuickStart-*-win-x64-setup.exe`（安装版）或 `QuickStart-*-win-x64.zip`（免安装压缩包），升级时自动保留原有数据。
- **macOS**：Apple Silicon 下载 `QuickStart-*-mac-arm64.dmg`，Intel 芯片下载 `QuickStart-*-mac-x64.dmg`。

### 本地运行

```bash
git clone https://github.com/aries444444/QuickStart.git
cd QuickStart
npm install
npm run dev
```

启动后在浏览器打开 `http://localhost:5173`。

### 自行打包

```bash
# Windows（生成 .exe 安装包与 .zip）
npm run desktop:release:win

# macOS（需在 macOS 下运行）
npm run desktop:release:mac
```

## 快捷键与指令

### 常用快捷键

| 快捷键 | 说明 |
| :--- | :--- |
| `Alt + A` | 打开 / 收起学习助手 |
| `Alt + N` | 阅读文档时打开 / 收起随手记 |
| `Ctrl + M` | 在笔记或批注中打开可视化公式编辑框 |
| `/ + 关键词` | 在笔记或批注中搜索并插入 LaTeX 符号 |
| `;短码 + 空格` | 快速输入常用符号（如 `;a` `;e` `;d` `;inf` `;in` `;le` `;->`） |
| `F2` / `Del` / `Ctrl + X/C/V` | 目录内重命名、删除、剪切 / 复制 / 粘贴 |
| `Alt + ←/→` / `Ctrl + Shift + N` | 目录前进/后退、新建文件夹 |
| 鼠标中键点击标签页 | 关闭对应文档标签页 |

### 学习助手斜杠指令

在输入框键入 `/` 可直接选择：

- `/start [问题]`（`/new`）：新建对话
- `/compact [重点]`：压缩当前对话上下文，并将关键结论写入长期记忆
- `/search <关键词>`：本地混合检索当前课程资料，返回可跳页结果
- `/memory [内容]`：查看或记录当前课程的长期记忆
- `/context`（`/status`）：查看当前模型、上下文占用、课程索引、学科参考与 MCP 状态
- `/mcp` / `/export` / `/clear` / `/help`：查看 MCP 工具、导出 Markdown、清空对话或查看帮助

## 支持格式与数据说明

- **支持格式**：`PDF`、`PPT / PPTX`、`Word (.doc / .docx)`、`Excel (.xls / .xlsx / .csv)`、`PNG / JPG / WEBP / BMP`、`Markdown / TXT / HTML / JSON / TeX`、`EPUB`。
- **数据存储**：课程文件、批注、笔记、记忆与对话记录全部保存在本地用户数据目录，与程序本体分离；导入仅保存副本，不修改原文件。
- **主要依赖**：React 19、TypeScript、Vite、Tailwind CSS、Electron、ONNX Runtime、PDF.js、KaTeX、MathLive、pdf-lib、Tesseract.js。
