<div align="center">

<img src="docs/assets/banner.svg" alt="QuickStart — 一个窗口，读完一整门课" width="100%" />

<br />

<p>
  <a href="#-核心能力"><b>核心能力</b></a> &nbsp;·&nbsp;
  <a href="#-适用场景"><b>适用场景</b></a> &nbsp;·&nbsp;
  <a href="#-30-秒跑起来"><b>快速上手</b></a> &nbsp;·&nbsp;
  <a href="#-快捷键与指令"><b>快捷键与指令</b></a>
</p>

<p>
  <a href="https://github.com/aries444444/QuickStart/releases/latest">
    <img src="https://img.shields.io/github/v/release/aries444444/QuickStart?style=flat-square&color=2563eb&label=Release" alt="Latest Release" />
  </a>
  <img src="https://img.shields.io/badge/Platform-Windows_%7C_macOS_%7C_Web-18181b?style=flat-square&logoColor=white" alt="Platform" />
  <img src="https://img.shields.io/badge/Format-PDF_%7C_Office_%7C_MD_%7C_IMG-18181b?style=flat-square" alt="Formats" />
  <img src="https://img.shields.io/badge/Protocol-MCP_2024--11--05-18181b?style=flat-square" alt="MCP" />
</p>

<p>
  <b>QuickStart</b> 是一款极简、本地优先的一体化桌面自学软件——将 <b>文件资源管理器式课程目录 · 多格式文档阅读与翻译朗读 · 原位批注与公式笔记 · 个人学习 Agent（动态记忆 / 本地混合检索 / MCP 扩展 / 学科参考库） · 学习热力图</b> 收进同一个干净窗口，打开即学。
</p>

<br />

<img src="docs/assets/workflow.svg" alt="QuickStart 三步学习流" width="100%" />

</div>

---

## ✨ 核心能力

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🗂️ 原生资源管理器式课程目录</h3>
      <p>
        新建课程时可直接导入整套本地文件夹（拷贝入库、<b>绝不改动硬盘源文件</b>），完整保留多级子目录。支持左侧可展开目录树、面包屑地址栏与前进/后退导航、新建空白 <code>.md / .txt</code> 文档与子文件夹、拖拽移动、剪切/复制/粘贴、右键菜单、<code>F2</code> 重命名及高斯模糊删除二次确认。
      </p>
    </td>
    <td width="50%" valign="top">
      <h3>🤖 个人学习 Agent &amp; 标准 MCP 扩展</h3>
      <p>
        按 <code>Alt + A</code> 打开侧边 AI 导师（自带 API Key 直连主流大模型），支持<b>自主多步检索课程资料、翻阅指定页、读取笔记、记录学习记忆与定位跳页</b>，回答中的 <code>[文档名 · P页码]</code> 可直接点击跳转。内置 <code>/start</code>、<code>/compact</code>、<code>/search</code>、<code>/memory</code>、<code>/context</code>、<code>/mcp</code> 等斜杠指令，并支持标准 <b>MCP（stdio / Streamable HTTP）</b> 协议接入外部工具。
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🧠 内置本地语义检索 &amp; 动态长期记忆</h3>
      <p>
        桌面端直接内置轻量级本地语义检索模块（纯 CPU 运行，<b>无需独显、无需 Python、无需 Ollama</b>），导入 PDF 后后台静默索引全课页面，与 BM25 混合召回。长期记忆采用「常驻偏好 + 按需语义召回 + 冲突自动消解 + 时间衰减」机制，即使搭配小上下文模型也能保持精准清爽。
      </p>
    </td>
    <td width="50%" valign="top">
      <h3>📚 六大学科术语表 &amp; 专业参考库</h3>
      <p>
        创建或导入课程时可顺手选择学科（数学统计 / 物理力学 / 计算机 / 经济金融 / 生物医学 / 人文社科法学）。确定学科后，不仅自动启用对应学科术语翻译，还会为该课程的 AI 导师按需配备 <b>32 份精炼学科参考文档</b>（核心定义、定理条件、符号约定与易错反例），且始终以你的课程原文为最高优先级。
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🌐 划词翻译 · 公式朗读 · 上下标 OCR</h3>
      <p>
        点一下「翻译」，光标划选任意英文/公式即译，自动修复 PDF 断行并保护数学式；支持<b>美音 / 英音 / 中文译文</b>朗读与常见数学符号读法提示（内置桌面端朗读服务，离线自动回退系统语音）。扫描版 PDF 与图片自动静默 OCR，保留二维上下标几何结构。
      </p>
    </td>
    <td width="50%" valign="top">
      <h3>🖍️ 5 色原位批注 · 课程笔记 · 可视化公式</h3>
      <p>
        点一下「注释」，在原文档位置叠加 <b>暖黄 · 晴蓝 · 薄荷 · 珊瑚 · 淡紫</b> 5 色高亮批注，一键汇总全课批注。支持 <code>Ctrl + M</code> 可视化公式盒、<code>/</code> 符号快搜、<code>;短码 + 空格</code> 及可选函数图像绘制；阅读文档时按 <code>Alt + N</code> 唤出「随手记」与手写画板。
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>📄 PPT / Word / 图片内置转 PDF</h3>
      <p>
        导入 <code>.pptx / .docx / .xlsx</code> 时，桌面端后台调用本机 Office 或 LibreOffice 无损生成原版排版 PDF 副本（无 Office 自动降级内置解析），即刻支持划词翻译与 5 色批注；图片与含 LaTeX 公式的课程笔记也支持一键转/导出 PDF。
      </p>
    </td>
    <td width="50%" valign="top">
      <h3>📊 学习热力图 &amp; 深浅主题</h3>
      <p>
        首页内置 GitHub 风格滚动学习热力图，自动汇总每日阅读时长、批注、笔记、查译与提问，支持连续天数统计、悬停预览、点击查看当日明细、按强度筛选、月度活动概览与三套配色；设置中支持一键切换<b>深色 / 浅色（白底黑字）</b>主题。
      </p>
    </td>
  </tr>
</table>

---

## 🎯 适用场景

| 场景 | QuickStart 怎么帮你省时间 |
| :--- | :--- |
| **🎓 大学生期末 / 考研复习** | 一门课一个目录，保留讲义与作业层级；AI 直接跨整门课检索定位 `[文档 · P页码]`，考前把重点批注与问答一键沉淀为笔记 |
| **📖 外文论文 / 全英教材精读** | 遇到长难句和陌生数学符号直接划词翻译 + 听英/美音读法，译文一键转存原位注释，告别频繁切窗复制 |
| **🧮 理工科公式推导与自学** | 选定数学/物理/计算机学科自动加持术语与定理参考；读文档时按 `Alt + N` 呼出画板写推导，用可视化公式盒免背 LaTeX 代码 |

---

## 🚀 30 秒跑起来

### 方式一：直接下载桌面安装包（推荐）

前往 [**GitHub Releases 页面**](https://github.com/aries444444/QuickStart/releases/latest) 下载对应系统的预编译安装包：

- **Windows**：下载 `QuickStart-*-win-x64-setup.exe`（安装版，覆盖升级自动保留历史数据）或 `QuickStart-*-win-x64.zip`（免安装解压即用）
- **macOS**：M 系列芯片下载 `QuickStart-*-mac-arm64.dmg`，Intel 芯片下载 `QuickStart-*-mac-x64.dmg`

> 版本更新记录详见 [`CHANGELOG.md`](CHANGELOG.md)。

### 方式二：本地开发 / 浏览器体验

```bash
git clone https://github.com/aries444444/QuickStart.git
cd QuickStart
npm install
npm run dev
```

打开浏览器访问 `http://localhost:5173` 即可开始使用。

### 方式三：自行构建桌面安装包

```bash
# Windows（生成 .exe 安装包与 .zip）
npm run desktop:release:win

# macOS（需在 macOS 下运行，生成 arm64 / x64 .dmg 与 .zip）
npm run desktop:release:mac
```

---

## ⌨️ 快捷键与指令

### 全局与编辑快捷键

| 快捷键 / 操作 | 功能 |
| :--- | :--- |
| `Alt + A` | 打开 / 收起 AI 导师学习面板 |
| `Alt + N` | 阅读文档时呼出 / 收起「随手记」笔记与画板浮窗 |
| `Ctrl + M` | 在笔记或注释中打开可视化 LaTeX 公式盒（光标在公式内可直接修改） |
| `/ + 中文或英文` | 在笔记或注释中呼出 LaTeX 符号快搜（如 `/积分`、`/极限`、`/属于`） |
| `;短码 + 空格` | 快速输入高频 LaTeX 符号（如 `;a` `;e` `;d` `;inf` `;all` `;ex` `;in` `;le` `;->` `;=>`） |
| `F2` / `Del` / `Ctrl+X/C/V` | 目录内重命名、删除确认、剪切 / 复制 / 粘贴，支持 `Alt+←/→` 前进后退与 `Ctrl+Shift+N` 新建文件夹 |
| `鼠标中键点击标签页` | 一键关闭对应的已打开文档标签页 |

### AI 导师斜杠指令

在 AI 导师输入框敲 `/` 即可唤出联想菜单：

- `/start [问题]`（别名 `/new`）：开启新对话
- `/compact [重点]`：压缩当前上下文为结构化摘要，并自动将关键结论沉淀进长期记忆
- `/search <关键词>`：零费用本地混合检索当前课程资料，返回可点击跳页结果
- `/memory [内容]`：查看或直接写入当前课程长期记忆
- `/context`（别名 `/status`）：查看模型、有效上下文 Token、课程索引、学科参考与 MCP 状态
- `/mcp` / `/export` / `/clear` / `/help`：管理 MCP 工具、导出 Markdown、清空对话或查看指令列表

---

<details>
<summary><b>📄 支持的文档格式与技术栈</b></summary>
<br />

- **支持格式**：`PDF` · `PPT / PPTX` · `Word (.doc / .docx)` · `Excel (.xls / .xlsx / .csv)` · `PNG / JPG / WEBP / BMP` · `Markdown / TXT / HTML / JSON / TeX` · `EPUB`
- **技术栈**：React 19 · TypeScript · Vite 8 · Tailwind CSS v4 · Electron · ONNX Runtime (CPU) · MCP (`2024-11-05`) · PDF.js · KaTeX · MathLive · pdf-lib · Tesseract.js
- **数据隐私**：全部资料、批注、笔记、记忆与对话默认保存在本地，导入文件仅保存副本，不修改硬盘原文件。

</details>

---

<div align="center">
  <p><b>如果 QuickStart 让你的阅读和自学更顺手，欢迎点个 ⭐ Star 支持一下！</b></p>
</div>
