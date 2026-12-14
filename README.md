<div align="center">

<img src="docs/assets/banner.svg" alt="QuickStart Banner" width="100%" />

<br />

<p>
  <img src="https://img.shields.io/badge/React-19-18181b?style=flat-square&logo=react&logoColor=38bdf8" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-18181b?style=flat-square&logo=typescript&logoColor=60a5fa" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8-18181b?style=flat-square&logo=vite&logoColor=a78bfa" alt="Vite" />
  <img src="https://img.shields.io/badge/Electron-Desktop_.exe-18181b?style=flat-square&logo=electron&logoColor=38bdf8" alt="Electron Desktop" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-18181b?style=flat-square&logo=tailwindcss&logoColor=38bdf8" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Storage-Local_First-18181b?style=flat-square&color=18181b&labelColor=18181b" alt="Local First" />
</p>

<p>
  <a href="#-核心特性">核心特性</a> &nbsp;·&nbsp;
  <a href="#-架构与扩展">架构与扩展</a> &nbsp;·&nbsp;
  <a href="#-快速开始">快速开始</a> &nbsp;·&nbsp;
  <a href="#-桌面版打包">桌面版打包</a> &nbsp;·&nbsp;
  <a href="#-后端扩展开发">后端扩展</a>
</p>

</div>

---

> [!IMPORTANT]
> **源文件 100% 只读保护**：QuickStart 中的所有文件重命名、目录整理、原位彩色高亮、批注、课程笔记与随手记草图均独立持久化在本地（`IndexedDB` + `localStorage` / 本地后端数据库），**绝不会修改或删除你硬盘上的任何源文件**。

## ✨ 核心特性

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🧭 极简 Dashboard 与多标签页阅读</h3>
      <ul>
        <li>启动进入清爽的 <b>Dashboard 总控台</b>，平行连接「学习笔记」「使用手册」「系统设置」与可扩展模块插槽</li>
        <li>点击任意文件即在顶栏以<b>独立标签页进程</b>打开，多文档无缝切换，独立保留页码与缩放状态</li>
        <li>支持桌面端 <code>QuickStart.exe</code> 秒开运行，无需打开浏览器</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🗂️ 课程文件夹与完整原目录树</h3>
      <ul>
        <li>新建课程时直接选择本地文件夹，<b>自动提取文件夹名预填并可编辑</b></li>
        <li>导入后<b>完整保留原有嵌套子目录架构</b>，支持目录视图 / 全部展开切换与面包屑导航</li>
        <li>完整的文件管理（重命名、跨目录/跨课程移动、单选与批量删除）+ 每门课专属可编辑<b>课程总笔记</b></li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🌐 划词即时翻译 &amp; 导入自动 OCR</h3>
      <ul>
        <li>点击「翻译」，光标在文档中拖选哪些文字就即时翻译哪些；<b>翻译浮窗支持自由拖动</b>，不遮挡正文</li>
        <li>OCR 静默融入导入与扫描页渲染流程，无需手动点选识别；扫描件与图片自动支持框选区域翻译</li>
        <li>内置快速超时回退、并发分段与本地缓存，同时预留 <code>CTranslate2 / Argos</code> 本地毫秒级离线翻译接口</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🖍️ 原位彩色注释 &amp; 随手记画笔浮窗</h3>
      <ul>
        <li>点击「注释」拖选文字，直接在原位置叠加 <b>5 色半透明高亮</b>（暖黄 / 晴蓝 / 薄荷 / 珊瑚 / 淡紫），随时点击改色或编辑</li>
        <li>全局单按钮「随手记」（<code>Alt + N</code>）呼出无遮罩可拖动/缩放浮窗，含<b>文字排版工具</b>与<b>钢笔 / 荧光笔 / 图形 / 橡皮擦 / 点阵画板</b></li>
        <li>可在设置中自定义<b>默认下载与导出文件夹</b>，笔记、注释 <code>.md</code> 与画板 <code>.png</code> 一键直存指定目录</li>
      </ul>
    </td>
  </tr>
</table>

---

## 🏗️ 架构与扩展

QuickStart 采用**“冻结 UI/UX 设计层 + 插件化注册表 + 解耦后端契约”**架构，方便持续接入新页面与外部解析/OCR/翻译工具：

```mermaid
flowchart LR
  subgraph UI["Frontend UI / UX (React + Vite + Electron)"]
    Dash["Dashboard 总控台<br/>src/services/modules.ts"]
    Lib["学习笔记 / 课程目录树<br/>LibraryView + IndexedDB"]
    Reader["多标签页文档阅读器<br/>划词翻译 · 原位 5 色注释"]
    Pad["随手记浮窗 (Alt+N)<br/>文字排版 · 手写画板"]
    Manual["使用手册 & 系统设置<br/>自定义导出目录"]
    Dash --> Lib --> Reader
    Dash --> Manual
  end

  subgraph Bridge["Pluggable Tool & API Layer"]
    Reg["Tool Registry<br/>src/services/registry.ts"]
    Client["Typed REST Client<br/>src/api/client.ts"]
  end

  subgraph Backend["Local Backend Service (server/)"]
    Parse["全格式解析器<br/>PDF / Office / EPUB"]
    OCR["离线高精度 OCR<br/>RapidOCR / PaddleOCR"]
    Trans["极速离线翻译<br/>CTranslate2 / Opus-MT"]
    DB["本地持久化<br/>SQLite / Files"]
  end

  Reader --> Client
  Lib --> Client
  Client -. "http://localhost:8000" .-> Backend
  Reg --- Client
```

<details>
<summary><b>📄 查看支持的文档格式与快捷键一览</b></summary>
<br />

| 类型 | 支持扩展名 | 默认处理方式 |
| :--- | :--- | :--- |
| **PDF** | `.pdf` | 内置 PDF.js 高清渲染 + 可选文字层，扫描页自动 OCR |
| **图片** | `.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp` | 缩放预览 + 导入自动 OCR + 框选区域翻译/高亮 |
| **文本 / 笔记** | `.md`, `.markdown`, `.txt`, `.html`, `.json`, `.tex` | 直接阅读、划词翻译与原位彩色高亮 |
| **Office / 电子书** | `.docx`, `.doc`, `.pptx`, `.ppt`, `.xlsx`, `.xls`, `.csv`, `.epub` | 接入 `server/` 本地后端后导入自动分页解析 |

| 快捷键 / 手势 | 作用 |
| :--- | :--- |
| `Alt + N` | 全局唤出 / 收起「随手记」文字与画笔浮窗 |
| `Esc` | 关闭翻译/注释浮窗，或退出当前工具回到浏览模式 |
| 鼠标中键点击标签页 | 快速关闭已打开的文档标签页 |
| 全局拖放文件 | 直接导入到当前选中的课程与子目录 |

</details>

<details>
<summary><b>📁 查看项目目录结构</b></summary>
<br />

```text
QuickStart/
├── electron/                 # Electron 桌面外壳（固定端口本地托管 + 原生文件导出 IPC）
│   ├── main.mjs
│   └── preload.cjs
├── src/
│   ├── api/client.ts         # 标准前后端 REST 接口契约
│   ├── services/
│   │   ├── modules.ts        # Dashboard 可扩展模块注册表（非写死）
│   │   ├── registry.ts       # 插件化工具注册表（解析 / OCR / 翻译 / 存储）
│   │   └── ingest.ts         # 导入自动解析与后台 OCR 管道
│   ├── lib/
│   │   ├── localDb.ts        # IndexedDB 本地文件与目录持久化
│   │   ├── export.ts         # 桌面原生目录导出 & 浏览器回退适配器
│   │   ├── pdf.ts            # PDF.js 渲染与可选文字层引擎
│   │   ├── ocr.ts            # 本地 Tesseract.js OCR 回退引擎
│   │   └── translate.ts      # 并发分段 + 快速超时回退 + 内存缓存翻译层
│   └── components/
│       ├── DashboardView.tsx
│       ├── LibraryView.tsx
│       ├── DocumentReader.tsx
│       ├── FloatingNotePad.tsx
│       ├── CreateCourseModal.tsx
│       ├── ManualView.tsx
│       └── SettingsView.tsx
├── docs/
│   ├── assets/banner.svg     # README 视觉头图
│   └── CODEX_HANDOFF.md      # 给 Codex 的后端与工具架构交接规范
└── AGENTS.md                 # UI/UX 冻结边界与 Codex 协作协议
```

</details>

---

## 🚀 快速开始

### 网页开发模式

```bash
npm install
npm run dev
```

启动后访问 `http://localhost:5173`。

### 桌面版打包

```bash
npm run desktop:build
```

打包完成后，直接双击根目录的 `QuickStart.exe`（或 `release/win-unpacked/QuickStart.exe`）即可秒开独立桌面窗口。

---

## 🧩 后端扩展开发

QuickStart 前端内置完整的本地预览、PDF 渲染、离线 OCR 与 IndexedDB 持久化，同时也通过 [`src/api/client.ts`](src/api/client.ts) 预留了标准 HTTP 接口。如需在 `server/` 扩展 Office/EPUB 深度解析、高精度离线 OCR（PaddleOCR / RapidOCR）或 `CTranslate2` 毫秒级离线翻译后端，请查阅 [`docs/CODEX_HANDOFF.md`](docs/CODEX_HANDOFF.md)。

---

<div align="center">
  <sub>Built with focus for local-first reading, annotating, and studying.</sub>
</div>
