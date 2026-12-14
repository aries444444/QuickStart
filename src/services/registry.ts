export type ToolCategory = 'parser' | 'ocr' | 'translation' | 'storage'

export interface RegisteredTool {
  id: string
  name: string
  category: ToolCategory
  mode: 'local-browser' | 'backend-api' | 'external-api'
  description: string
  endpoint?: string
  supportedFormats?: string[]
}

export const BUILTIN_TOOLS: RegisteredTool[] = [
  {
    id: 'backend-ingest',
    name: '本地全格式解析与 OCR 服务',
    category: 'parser',
    mode: 'backend-api',
    description: '支持 PDF、Word、PPT、Excel、EPUB 与图片导入自动解析及高精度 OCR',
    endpoint: 'POST /api/documents/ingest',
    supportedFormats: ['PDF', 'DOCX', 'PPTX', 'XLSX', 'CSV', 'EPUB', 'HTML', 'MD', 'TXT', 'IMG'],
  },
  {
    id: 'browser-pdfjs',
    name: '内置 PDF 渲染引擎',
    category: 'parser',
    mode: 'local-browser',
    description: '高清渲染 PDF 页面并支持光标划词选字与原位高亮',
    supportedFormats: ['PDF'],
  },
  {
    id: 'browser-tesseract',
    name: '内置离线 OCR 引擎',
    category: 'ocr',
    mode: 'local-browser',
    description: '遇到扫描版 PDF 或图片时在后台自动识别文字',
    supportedFormats: ['PDF', 'PNG', 'JPG', 'WEBP'],
  },
  {
    id: 'backend-translate',
    name: '本地高速翻译引擎',
    category: 'translation',
    mode: 'backend-api',
    description: '毫秒级本地离线翻译与学术术语翻译服务',
    endpoint: 'POST /api/translate',
  },
  {
    id: 'browser-translate',
    name: '在线翻译通道',
    category: 'translation',
    mode: 'external-api',
    description: '免配置快速回退翻译，并支持自定义 OpenAI 兼容 API',
  },
  {
    id: 'annotations-store',
    name: '独立注释存储引擎',
    category: 'storage',
    mode: 'backend-api',
    description: '独立保存原位彩色高亮与笔记，保持源文件只读',
    endpoint: 'GET/PUT /api/annotations/:docId',
  },
]
