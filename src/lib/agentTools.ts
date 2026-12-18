/**
 * Unified QuickStart Agent Tools (Built-in Workspace Tools + External MCP Tool Bridge).
 *
 * Follows MCP JSON Schema tool conventions and maps 1:1 to OpenAI/Gemini/DeepSeek
 * Chat Completions `tools` (Function Calling) so the model autonomously runs
 * multi-step search -> read_page -> verify -> remember -> answer loops.
 */

import { retrieveCourseContextHybrid } from './courseRag'
import { retrieveDisciplineReferences } from './disciplinePacks'
import { getDesktopBridge } from './export'
import { upsertLearnerMemory, type MemoryCategory } from './learnerMemory'
import { extractNativeTextFromPage, loadPdfFromUrl } from './pdf'
import type { CourseFolder, CourseNote, DocumentAnnotation, DocumentItem } from '../types'

export interface OpenAiToolDefinition {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: Record<string, unknown>
  }
}

export interface WorkspaceToolRuntime {
  folder: CourseFolder | null
  documents: DocumentItem[]
  notes: CourseNote[]
  annotationsMap: Record<string, DocumentAnnotation[]>
  activeDoc?: DocumentItem | null
  currentPage?: number
  onJumpToPage?: (docId: string, pageNumber: number) => void
  onUpdateDocumentPages?: (docId: string, pages: Record<number, string>) => void
}

export interface ToolExecutionResult {
  ok: boolean
  summary: string
  content: string
  citations?: Array<{ docId?: string; pageNumber?: number; label: string }>
}

const BUILTIN_TOOLS: OpenAiToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'search_course',
      description:
        '在当前课程的全部 PDF 文档、笔记和批注中执行混合检索（BM25 + 语义向量），返回带精确出处 [文档名 · P页码] 的原文片段。需要查找概念、定理、公式、定义或笔记时调用；第一次未命中可换中/英文术语再搜。',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: '检索词或问题（支持中英文混合或数学术语，如 "eigenvalue diagonalizable"）',
          },
          topK: {
            type: 'number',
            description: '返回最相关片段数（默认 4，最多 6）',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_course_files',
      description: '列出当前课程文件夹中的所有文档资料与课程笔记清单（含已索引页数和批注数），用于了解整门课的资料结构。',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_document_page',
      description:
        '精确翻阅当前课程中任意文档的指定页原文及该页批注。当检索片段引用了其它页的定理/例题或需要看完整推导时主动调用。',
      parameters: {
        type: 'object',
        properties: {
          docTitle: {
            type: 'string',
            description: '文档标题或文档 ID（支持模糊匹配）',
          },
          pageNumber: {
            type: 'number',
            description: '要翻阅的页码（从 1 开始）',
          },
        },
        required: ['docTitle', 'pageNumber'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_course_notes',
      description: '读取学生在当前课程中写的课程笔记内容（不传 noteTitle 时返回目录概览，传入则返回对应笔记正文）。',
      parameters: {
        type: 'object',
        properties: {
          noteTitle: {
            type: 'string',
            description: '可选，要读取的笔记标题关键词',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'save_learner_memory',
      description:
        '仅当对话中明确发现学生的重要薄弱盲区、已扎实掌握的核心点、或明确表达的讲解偏好时，保存 1 条简短长期记忆（不超过 60 字）。不要每轮滥用。',
      parameters: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            enum: ['weakness', 'mastered', 'preference'],
            description: 'weakness=易错/薄弱点, mastered=已掌握, preference=讲解偏好',
          },
          fact: {
            type: 'string',
            description: '简洁具体的记忆内容（例如：推导特征向量时容易漏掉 v ≠ 0 的前提）',
          },
        },
        required: ['category', 'fact'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_discipline_reference',
      description:
        '查阅当前课程所属学科内置的专业参考文档（核心定理条件、标准记号约定、中英术语与常见易错点）。当课程资料未展开前置定理或需要核对学科规范时调用；课程原文始终优先。',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: '要核对的概念、定理或公式关键词（中英文均可）',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'navigate_to_page',
      description: '当学生明确要求“帮我翻到/打开某份资料的某一页”时，直接将左侧阅读器跳转到该文档对应页。',
      parameters: {
        type: 'object',
        properties: {
          docTitle: {
            type: 'string',
            description: '目标文档标题或 ID',
          },
          pageNumber: {
            type: 'number',
            description: '目标页码（从 1 开始）',
          },
        },
        required: ['docTitle', 'pageNumber'],
      },
    },
  },
]

function findDocByHint(docs: DocumentItem[], hint: string): DocumentItem | undefined {
  const clean = (hint || '').trim().toLowerCase()
  if (!clean) return undefined
  return (
    docs.find((d) => d.id.toLowerCase() === clean) ||
    docs.find((d) => d.title.toLowerCase() === clean) ||
    docs.find((d) => d.title.toLowerCase().includes(clean) || clean.includes(d.title.toLowerCase())) ||
    docs.find((d) => d.fileName.toLowerCase().includes(clean))
  )
}

/**
 * Assemble all available tools: built-in workspace tools + connected external MCP server tools.
 */
export async function getAvailableAgentTools(): Promise<OpenAiToolDefinition[]> {
  const tools: OpenAiToolDefinition[] = [...BUILTIN_TOOLS]
  const bridge = getDesktopBridge()
  if (bridge?.mcpListTools) {
    try {
      const mcpTools = await bridge.mcpListTools()
      if (Array.isArray(mcpTools)) {
        for (const t of mcpTools) {
          if (!t?.namespacedName) continue
          tools.push({
            type: 'function',
            function: {
              name: t.namespacedName,
              description: `[MCP · ${t.serverName}] ${t.description || t.name}`.slice(0, 500),
              parameters:
                t.inputSchema && typeof t.inputSchema === 'object'
                  ? t.inputSchema
                  : { type: 'object', properties: {} },
            },
          })
        }
      }
    } catch {
      // Never block chat if external MCP listing fails
    }
  }
  return tools
}

export function getFriendlyToolTitle(name: string, args?: Record<string, unknown>): string {
  if (name === 'search_course') {
    const q = typeof args?.query === 'string' ? args.query.slice(0, 24) : ''
    return q ? `检索「${q}」` : '检索课程资料'
  }
  if (name === 'list_course_files') return '查看课程目录'
  if (name === 'read_document_page') {
    const doc = typeof args?.docTitle === 'string' ? args.docTitle.slice(0, 22) : '文档'
    const p = args?.pageNumber ? ` P${args.pageNumber}` : ''
    return `翻阅 ${doc}${p}`
  }
  if (name === 'read_course_notes') return '查看课程笔记'
  if (name === 'search_discipline_reference') return '查阅学科参考文档'
  if (name === 'save_learner_memory') return '更新学习记忆'
  if (name === 'navigate_to_page') return '定位文档页码'
  if (name.startsWith('mcp__')) {
    const parts = name.split('__')
    return `MCP · ${parts.slice(2).join('__') || name}`
  }
  return name
}

export async function executeAgentTool(
  name: string,
  args: Record<string, unknown>,
  runtime: WorkspaceToolRuntime,
): Promise<ToolExecutionResult> {
  const folderId = runtime.folder?.id ?? ''
  const courseDocs = folderId
    ? runtime.documents.filter((d) => d.folderId === folderId)
    : runtime.documents
  const courseNotes = folderId
    ? runtime.notes.filter((n) => n.folderId === folderId)
    : runtime.notes

  // External MCP tool call via Electron IPC
  if (name.startsWith('mcp__')) {
    const bridge = getDesktopBridge()
    if (!bridge?.mcpCallTool) {
      return {
        ok: false,
        summary: '当前环境不支持 MCP 调用',
        content: 'External MCP tools require the QuickStart desktop runtime.',
      }
    }
    try {
      const res = await bridge.mcpCallTool(name, args)
      const text = (res?.text || '').slice(0, 4000)
      return {
        ok: Boolean(res?.ok && !res?.isError),
        summary: res?.ok ? text.slice(0, 90) || '已返回结果' : text.slice(0, 90) || '调用失败',
        content: text || '(empty result)',
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      return { ok: false, summary: msg.slice(0, 80), content: `MCP error: ${msg}` }
    }
  }

  switch (name) {
    case 'search_course': {
      const query = String(args.query || '').trim()
      const topK = Math.max(1, Math.min(6, Number(args.topK) || 4))
      if (!query) {
        return { ok: false, summary: '缺少检索词', content: 'Error: query is required.' }
      }
      const res = await retrieveCourseContextHybrid({
        query,
        folderId,
        documents: runtime.documents,
        notes: runtime.notes,
        annotationsMap: runtime.annotationsMap,
        glossary: runtime.folder?.glossary,
        activeDocId: runtime.activeDoc?.id,
        topK,
      })
      if (res.hits.length === 0) {
        return {
          ok: true,
          summary: '未命中相关段落',
          content: `未在当前课程资料中检索到与「${query}」直接匹配的段落（共检索 ${res.totalChunksSearched} 个片段）。可尝试换英文术语或用 list_course_files 查看目录。`,
        }
      }
      const citations = res.hits.map((h) => ({
        docId: h.chunk.docId,
        pageNumber: h.chunk.pageNumber,
        label: h.chunk.citationLabel,
      }))
      const content = res.hits
        .map((h, i) => `[${i + 1}] 出处：[${h.chunk.citationLabel}]\n${h.chunk.parentText.slice(0, 720)}`)
        .join('\n\n')
      return {
        ok: true,
        summary: res.hits.map((h) => h.chunk.citationLabel).join(' · '),
        content,
        citations,
      }
    }

    case 'search_discipline_reference': {
      const query = String(args.query || '').trim()
      if (!query) {
        return { ok: false, summary: '缺少查询词', content: 'Error: query is required.' }
      }
      const discipline = runtime.folder?.discipline
      if (!discipline || discipline === 'general') {
        return {
          ok: true,
          summary: '当前课程未指定学科',
          content: '当前课程为通用分类，未配备特定学科参考文档；可在课程顶部选择学科分类。',
        }
      }
      const res = await retrieveDisciplineReferences({ discipline, query, topK: 2 })
      if (!res.pack || res.hits.length === 0) {
        return {
          ok: true,
          summary: '未命中学科参考条目',
          content: res.pack
            ? `在「${res.pack.label}」参考文档中未直接命中「${query}」，请结合课程资料与学科规范作答。`
            : '无匹配学科参考文档。',
        }
      }
      return {
        ok: true,
        summary: res.hits.map((h) => h.title).join(' · '),
        content: res.hits.map((h) => `### ${h.title}\n${h.content}`).join('\n\n'),
      }
    }

    case 'list_course_files': {
      const docLines = courseDocs.map((d) => {
        const pageCount = d.extractedPages ? Object.keys(d.extractedPages).length : 0
        const annCount = (runtime.annotationsMap[d.id] ?? []).length
        return `- [文档] ${d.title} (id=${d.id}, kind=${d.kind}, 已提取页数=${pageCount}, 批注=${annCount})`
      })
      const noteLines = courseNotes.map(
        (n) => `- [笔记] ${n.title} (${n.content.length} 字)`,
      )
      const total = docLines.length + noteLines.length
      return {
        ok: true,
        summary: `${docLines.length} 份资料 · ${noteLines.length} 篇笔记`,
        content:
          total === 0
            ? '当前课程暂无文档或笔记。'
            : `当前课程《${runtime.folder?.name || '未命名'}》资料清单：\n${[...docLines, ...noteLines].join('\n')}`,
      }
    }

    case 'read_document_page': {
      const hint = String(args.docTitle || '').trim()
      const pageNum = Math.max(1, Math.floor(Number(args.pageNumber) || 1))
      const doc = findDocByHint(courseDocs, hint) || (hint === '' ? runtime.activeDoc ?? undefined : undefined)
      if (!doc) {
        return {
          ok: false,
          summary: `未找到文档「${hint}」`,
          content: `未找到匹配「${hint}」的文档。可用文档：${courseDocs.map((d) => d.title).join(', ')}`,
        }
      }

      let pageText = doc.extractedPages?.[pageNum]?.trim() || ''
      // On-demand single-page extraction if this PDF page hasn't been indexed yet
      if (!pageText && doc.kind === 'pdf' && (doc.objectUrl || doc.url)) {
        try {
          const pdf = await loadPdfFromUrl(doc.objectUrl || doc.url)
          if (pageNum <= pdf.numPages) {
            pageText = (await extractNativeTextFromPage(pdf, pageNum)).trim()
            if (pageText) {
              runtime.onUpdateDocumentPages?.(doc.id, {
                ...(doc.extractedPages ?? {}),
                [pageNum]: pageText,
              })
            }
          }
          await (pdf as { cleanup?: () => Promise<void> }).cleanup?.().catch(() => undefined)
        } catch {
          // Fall through to rawText check
        }
      }
      if (!pageText && pageNum === 1 && doc.rawText) {
        pageText = doc.rawText.slice(0, 2200)
      }

      const pageAnns = (runtime.annotationsMap[doc.id] ?? []).filter(
        (a) => a.pageNumber === pageNum,
      )
      const annText = pageAnns.length
        ? `\n\n【该页学生批注】\n${pageAnns.map((a) => `- 「${a.quote}」→ ${a.comment}`).join('\n')}`
        : ''

      if (!pageText && !annText) {
        return {
          ok: true,
          summary: `${doc.title} · P${pageNum} 暂无文本`,
          content: `[${doc.title} · P${pageNum}] 未提取到可选文字（可能是扫描页或超出总页数）。`,
        }
      }

      return {
        ok: true,
        summary: `${doc.title} · P${pageNum}`,
        content: `出处：[${doc.title} · P${pageNum}]\n${pageText.slice(0, 2400)}${annText}`,
        citations: [{ docId: doc.id, pageNumber: pageNum, label: `${doc.title} · P${pageNum}` }],
      }
    }

    case 'read_course_notes': {
      const hint = String(args.noteTitle || '').trim().toLowerCase()
      if (courseNotes.length === 0) {
        return { ok: true, summary: '暂无课程笔记', content: '当前课程还没有任何笔记。' }
      }
      if (!hint) {
        return {
          ok: true,
          summary: `读取 ${courseNotes.length} 篇笔记概览`,
          content: courseNotes
            .slice(0, 8)
            .map((n) => `### ${n.title}\n${n.content.slice(0, 360)}`)
            .join('\n\n'),
        }
      }
      const matched =
        courseNotes.find((n) => n.title.toLowerCase().includes(hint)) || courseNotes[0]
      return {
        ok: true,
        summary: `笔记 · ${matched.title}`,
        content: `### 课程笔记：${matched.title}\n${matched.content.slice(0, 2600)}`,
      }
    }

    case 'save_learner_memory': {
      const rawCat = String(args.category || '')
      const category: MemoryCategory =
        rawCat === 'mastered' || rawCat === 'weakness' || rawCat === 'preference'
          ? rawCat
          : 'weakness'
      const fact = String(args.fact || '').trim()
      if (fact.length < 3) {
        return { ok: false, summary: '记忆内容过短', content: 'Error: fact is too short.' }
      }
      const saved = upsertLearnerMemory({
        folderId,
        category,
        fact,
        source: 'agent',
      })
      return {
        ok: true,
        summary: saved.fact.slice(0, 48),
        content: `已保存学习记忆（${category}）：${saved.fact}`,
      }
    }

    case 'navigate_to_page': {
      const hint = String(args.docTitle || '').trim()
      const pageNum = Math.max(1, Math.floor(Number(args.pageNumber) || 1))
      const doc = findDocByHint(courseDocs, hint) || runtime.activeDoc || undefined
      if (!doc) {
        return { ok: false, summary: '未找到目标文档', content: `未找到文档「${hint}」。` }
      }
      runtime.onJumpToPage?.(doc.id, pageNum)
      return {
        ok: true,
        summary: `已定位到 ${doc.title} · P${pageNum}`,
        content: `已将左侧阅读器跳转到 [${doc.title} · P${pageNum}]。`,
        citations: [{ docId: doc.id, pageNumber: pageNum, label: `${doc.title} · P${pageNum}` }],
      }
    }

    default:
      return { ok: false, summary: `未知工具 ${name}`, content: `Unknown tool: ${name}` }
  }
}

/**
 * Resolves a clickable citation label like "Lecture 5 · P12" or "Chapter_5 · P8"
 * back to a real DocumentItem + pageNumber in the workspace.
 */
export function resolveCitationToDocPage(
  label: string,
  documents: DocumentItem[],
  folderId?: string,
): { docId: string; pageNumber: number; docTitle: string } | null {
  const m = label.match(/^(.+?)\s*[·•,]\s*[Pp]\.?(\d+)\b/)
  if (!m) return null
  const titlePart = m[1].replace(/^[\s【[]+|[\s】\]]+$/g, '').trim()
  const pageNumber = Math.max(1, parseInt(m[2], 10))
  const pool = folderId ? documents.filter((d) => d.folderId === folderId) : documents
  const doc = findDocByHint(pool, titlePart) || findDocByHint(documents, titlePart)
  if (!doc) return null
  return { docId: doc.id, pageNumber, docTitle: doc.title }
}
