<div align="center">

<img src="docs/assets/banner.svg" alt="QuickStart — 一个窗口，读完一整门课" width="100%" />

<br />

<p>
  <a href="#-核心功能"><b>核心功能</b></a> &nbsp;·&nbsp;
  <a href="#-适用场景"><b>适用场景</b></a> &nbsp;·&nbsp;
  <a href="#-快速开始"><b>快速开始</b></a> &nbsp;·&nbsp;
  <a href="#-快捷键"><b>快捷键</b></a>
</p>

<p>
  <img src="https://img.shields.io/badge/Platform-Windows_.exe_%7C_Web-18181b?style=flat-square" alt="Platform" />
  <img src="https://img.shields.io/badge/Format-PDF_%7C_Office_%7C_MD_%7C_IMG-18181b?style=flat-square" alt="Formats" />
  <img src="https://img.shields.io/badge/UI-Minimalist-18181b?style=flat-square" alt="Minimalist UI" />
  <img src="https://img.shields.io/badge/React_19_%2B_Electron-TypeScript-18181b?style=flat-square&logo=react&logoColor=38bdf8" alt="Tech Stack" />
</p>

<p>
  <b>QuickStart</b> 是一款极简的一体化桌面文档学习工具。<br />
  将 <b>课程目录管理 · 多标签阅读 · 划词即译 · 原位高亮 · 随手记画板</b> 收进同一个干净窗口，告别多软件来回切换。
</p>

<br />

<img src="docs/assets/workflow.svg" alt="QuickStart 三步学习流" width="100%" />

</div>

---

## ✨ 核心功能

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🗂️ 整课导入，保留原目录</h3>
      <p>选中本地课程文件夹即可一键创建课程，自动预填可编辑名称并完整保留多级子目录。支持目录视图与全部展开切换、重命名、跨目录移动及批量管理。</p>
    </td>
    <td width="50%" valign="top">
      <h3>📑 多标签页对照阅读</h3>
      <p>从清爽的 Dashboard 进入资料库，文档以独立标签页打开。同时对照讲义、习题与提纲，切换不丢页码和缩放。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🌐 划词即译，译窗可拖动</h3>
      <p>开启翻译模式，光标选中哪里即译哪里；译文浮窗可自由拖动，一键存为批注。扫描版 PDF 与图片自动识别文字，支持框选翻译。</p>
    </td>
    <td width="50%" valign="top">
      <h3>🖍️ 5 色原位高亮与汇总</h3>
      <p>在文档原位置叠加 5 色高亮与文字批注，随时改色、编辑或删除，不改动原文件。支持将整门课的所有批注一键汇总为课程 Markdown 笔记。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>✏️ 全局「随手记」与手写画板</h3>
      <p>随时按 <code>Alt + N</code> 呼出悬浮记事窗，不打断阅读。支持富文本快捷排版，以及含钢笔、荧光笔、箭头、点阵/方格底纹与半透明贴图的画板模式。</p>
    </td>
    <td width="50%" valign="top">
      <h3>📂 独立桌面端，定向导出</h3>
      <p>支持打包为 Windows <code>.exe</code> 秒开运行，所有资料、注释与草稿自动留存；可在设置中指定默认文件夹，笔记与画板一键直达保存。</p>
    </td>
  </tr>
</table>

---

## 🎯 适用场景

| 场景 | 使用方式 |
| :--- | :--- |
| **🎓 期末与考研复习** | 按课程保留讲义与习题层级，多标签对照刷题，重点直接 5 色标注并一键汇总成复习提纲 |
| **📖 外文教材与论文精读** | 光标划词即译，译文浮窗拖至一侧对照阅读，好句一键转存原位注释 |
| **🧮 理工科公式推导** | 随时 `Alt + N` 调出半透明点阵画板，对照讲义随手演算并导出 PNG |

---

## 🚀 快速开始

```bash
git clone https://github.com/aries444444/QuickStart.git
cd QuickStart
npm install
npm run dev
```

浏览器打开 `http://localhost:5173` 即可使用；如需打包为 Windows 独立桌面软件：

```bash
npm run desktop:build
```

运行生成的 `release/win-unpacked/QuickStart.exe` 即可独立窗口启动。

---

## ⌨️ 快捷键

| 操作 | 功能 |
| :--- | :--- |
| `Alt + N` | 呼出 / 收起「随手记」笔记与画笔浮窗 |
| `Esc` | 关闭当前浮窗或退出翻译 / 注释模式 |
| `鼠标中键点击标签页` | 关闭对应已打开文档标签页 |
| `拖放文件到窗口` | 导入到当前课程的当前子目录 |

---

<details>
<summary><b>📄 支持格式与技术栈</b></summary>
<br />

- **支持格式**：`PDF` · `PNG / JPG / WEBP / BMP` · `Markdown / TXT / HTML / JSON / TeX` · `Word (.docx)` · `PowerPoint (.pptx)` · `Excel / CSV` · `EPUB`
- **技术栈**：React 19 · TypeScript · Vite 8 · Tailwind CSS v4 · Electron · PDF.js · Tesseract.js · KaTeX

</details>

<div align="center">
  <p>如果对你有帮助，欢迎点个 ⭐ Star 支持！</p>
</div>
