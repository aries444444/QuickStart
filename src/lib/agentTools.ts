/**
 * Unified QuickStart Agent Tools (Built-in Workspace Tools + External MCP Tool Bridge).
 *
 * Follows MCP JSON Schema tool conventions and maps 1:1 to OpenAI/Gemini/DeepSeek
 * Chat Completions `tools` (Function Calling) so the model autonomously runs
 * multi-step search -> read_page -> verify -> remember -> answer loops.
 */

import {
  exportMarkdownToObsidian,
  loadConnectorsConfig,
  pushCardToAnki,
  runArxivSearch,
  runWikipediaLookup,
  searchObsidianNotes,
} from './connectors'
import { retrieveCourseContextHybrid } from './courseRag'
import { retrieveDisciplineReferences } from './disciplinePacks'
import { getDesktopBridge } from './export'
import { upsertLearnerMemory, type MemoryCategory } from './learnerMemory'
import { normalizeTextForAgentUnderstanding } from './mathNormalize'
import { formatMathVerifyResult, verifyMathOperation, type MathVerifyInput } from './mathVerifier'
import { extractNativeTextFromPage, loadPdfFromUrl } from './pdf'
import { lookupQuickStartGuide } from './quickstartGuideSkill'
import { listInstalledSkillPacks, retrieveSkillPackContext } from './skillPacks'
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
      name: 'lookup_quickstart_guide',
      description:
        '查阅 QuickStart 软件自身的内置使用手册（Native Skill）。当用户询问本软件怎么使用、功能入口或设置项在哪、快捷键、斜杠指令、划词翻译与模型 API、格式转 PDF、公式输入、教材扩展包、开放连接器（公式验算/arXiv/Wikipedia/Obsidian/Anki）、MCP、学习热力图或数据保存与升级问题时调用。',
      parameters: {
        type: 'object',
        properties: {
          topic: {
            type: 'string',
            description:
              '可选。留空或传 "toc" 查看手册目录；传入问题关键词或章节 id（overview / library / reading_convert / translation_speech / annotations_notes / agent_memory / skills_connectors / heatmap_settings）查阅详细说明。',
          },
        },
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

const SKILL_PACK_TOOL: OpenAiToolDefinition = {
  type: 'function',
  function: {
    name: 'search_skill_packs',
    description:
      '查阅已安装的外部教材 Skill 扩展包（精炼后的经典教材定义、定理前提、推导骨架与经典反例，附带原书链接）。属于课程资料库之外的外部补充，优先级严格低于用户自己的课程原文和笔记。',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: '概念、定理或章节关键词（中英文均可）',
        },
        topK: {
          type: 'number',
          description: '返回章节片段数（默认 2，最多 4）',
        },
      },
      required: ['query'],
    },
  },
}

const MATH_VERIFY_TOOL: OpenAiToolDefinition = {
  type: 'function',
  function: {
    name: 'verify_math_calculation',
    description:
      '本地精确数学验算器（零幻觉，纯本机计算）。在做数值计算、求导、定积分、代数等价检验、矩阵行列式/秩/RREF/逆矩阵/线性方程组/乘法/特征值或检验特征对 (A, v, λ) 时主动调用以核对答案。',
    parameters: {
      type: 'object',
      properties: {
        operation: {
          type: 'string',
          enum: ['evaluate', 'derivative', 'integral', 'equivalence', 'matrix'],
          description: '验算类型',
        },
        expression: {
          type: 'string',
          description: '数学表达式（如 "sin(x)^2 + cos(x)^2"、"x^3 - 2*x"），支持 pi/e/sin/cos/tan/exp/ln/sqrt/abs/fact',
        },
        expression2: {
          type: 'string',
          description: '用于 equivalence 对比的第二个表达式',
        },
        variable: {
          type: 'string',
          enum: ['x', 't', 'n'],
          description: '自变量名（默认 x）',
        },
        vars: {
          type: 'object',
          description: 'evaluate 时的变量赋值映射（如 {"x": 2}）',
        },
        at: { type: 'number', description: 'derivative 求导点' },
        order: { type: 'number', enum: [1, 2], description: '导数阶数（1 或 2）' },
        lower: { type: 'number', description: 'integral 下限' },
        upper: { type: 'number', description: 'integral 上限' },
        matrixOp: {
          type: 'string',
          enum: ['det', 'trace', 'rank', 'rref', 'inverse', 'solve', 'multiply', 'eigenvalues', 'check_eigenpair'],
          description: 'matrix 运算类型',
        },
        matrix: {
          type: 'array',
          description: '二维数字矩阵（行优先），如 [[1,2],[3,4]]',
          items: { type: 'array', items: { type: 'number' } },
        },
        matrixB: {
          type: 'array',
          description: 'multiply 时的右矩阵',
          items: { type: 'array', items: { type: 'number' } },
        },
        vector: {
          type: 'array',
          description: 'solve 的右端向量 b 或 check_eigenpair 的特征向量 v',
          items: { type: 'number' },
        },
        lambda: { type: 'number', description: 'check_eigenpair 的特征值 λ' },
      },
      required: ['operation'],
    },
  },
}

const ARXIV_TOOL: OpenAiToolDefinition = {
  type: 'function',
  function: {
    name: 'search_arxiv_papers',
    description: '通过 arXiv 公开接口检索学术论文或按 arXiv 编号（如 1706.03762）查询论文标题、作者、摘要和 PDF 链接。',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '论文关键词、标题或 arXiv 编号' },
        maxResults: { type: 'number', description: '返回条数（1-6，默认 4）' },
      },
      required: ['query'],
    },
  },
}

const WIKIPEDIA_TOOL: OpenAiToolDefinition = {
  type: 'function',
  function: {
    name: 'lookup_wikipedia',
    description: '查询 Wikipedia 公开词条摘要与出处链接，用于快速核对背景概念或专有名词。',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '概念或术语名称' },
        lang: { type: 'string', enum: ['en', 'zh'], description: '语言（默认 en，中文词条传 zh）' },
      },
      required: ['query'],
    },
  },
}

const OBSIDIAN_SEARCH_TOOL: OpenAiToolDefinition = {
  type: 'function',
  function: {
    name: 'search_obsidian_vault',
    description: '检索用户本地 Obsidian 笔记库中的相关 Markdown 笔记，用于跨课程联想历史笔记。',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '检索关键词' },
        limit: { type: 'number', description: '返回篇数（默认 4）' },
      },
      required: ['query'],
    },
  },
}

const OBSIDIAN_EXPORT_TOOL: OpenAiToolDefinition = {
  type: 'function',
  function: {
    name: 'export_to_obsidian',
    description: '当用户明确要求把总结或笔记保存到本地 Obsidian 仓库时调用，写入指定 Markdown 文件。',
    parameters: {
      type: 'object',
      properties: {
        fileName: { type: 'string', description: '文件名（如 特征值总结.md）' },
        content: { type: 'string', description: '完整的 Markdown 笔记正文' },
      },
      required: ['fileName', 'content'],
    },
  },
}

const ANKI_ADD_TOOL: OpenAiToolDefinition = {
  type: 'function',
  function: {
    name: 'add_anki_card',
    description: '当用户明确要求把概念、公式或易错题制成记忆卡片推送到本机 Anki 时调用。',
    parameters: {
      type: 'object',
      properties: {
        front: { type: 'string', description: '卡片正面（问题或概念）' },
        back: { type: 'string', description: '卡片背面（精炼解答、条件或反例）' },
        deckName: { type: 'string', description: '可选，目标牌组名' },
        tags: { type: 'array', items: { type: 'string' }, description: '可选标签列表' },
      },
      required: ['front', 'back'],
    },
  },
}

/**
 * Assemble all available tools: built-in workspace tools + enabled open connectors + external MCP server tools.
 */
export async function getAvailableAgentTools(): Promise<OpenAiToolDefinition[]> {
  const tools: OpenAiToolDefinition[] = [...BUILTIN_TOOLS]
  if (listInstalledSkillPacks().length > 0) {
    tools.push(SKILL_PACK_TOOL)
  }
  const conn = loadConnectorsConfig()
  if (conn.mathVerifierEnabled) tools.push(MATH_VERIFY_TOOL)
  if (conn.arxivEnabled) tools.push(ARXIV_TOOL)
  if (conn.wikipediaEnabled) tools.push(WIKIPEDIA_TOOL)
  const bridge = getDesktopBridge()
  if (conn.obsidianEnabled && conn.obsidianVaultDir && bridge?.connectorObsidianSearch) {
    tools.push(OBSIDIAN_SEARCH_TOOL, OBSIDIAN_EXPORT_TOOL)
  }
  if (conn.ankiEnabled && bridge?.connectorAnkiAdd) {
    tools.push(ANKI_ADD_TOOL)
  }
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
              description: `[MCP ${t.serverName}] ${t.description || t.name}`.slice(0, 500),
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
  if (name === 'lookup_quickstart_guide') return '查阅 QuickStart 手册'
  if (name === 'search_skill_packs') return '查阅教材扩展包'
  if (name === 'verify_math_calculation') return '本地数学验算'
  if (name === 'search_arxiv_papers') return '检索 arXiv 论文'
  if (name === 'lookup_wikipedia') return '查询 Wikipedia'
  if (name === 'search_obsidian_vault') return '检索 Obsidian 笔记'
  if (name === 'export_to_obsidian') return '保存至 Obsidian'
  if (name === 'add_anki_card') return '推送至 Anki'
  if (name === 'save_learner_memory') return '更新学习记忆'
  if (name === 'navigate_to_page') return '定位文档页码'
  if (name.startsWith('mcp__')) {
    const parts = name.split('__')
    return `MCP ${parts.slice(2).join('__') || name}`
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

      const cleanPageText = normalizeTextForAgentUnderstanding(pageText)
      const pageAnns = (runtime.annotationsMap[doc.id] ?? []).filter(
        (a) => a.pageNumber === pageNum,
      )
      const annText = pageAnns.length
        ? `\n\n【该页学生批注】\n${pageAnns
            .map(
              (a) =>
                `- 「${normalizeTextForAgentUnderstanding(a.quote)}」→ ${normalizeTextForAgentUnderstanding(a.comment)}`,
            )
            .join('\n')}`
        : ''

      if (!cleanPageText && !annText) {
        return {
          ok: true,
          summary: `${doc.title} · P${pageNum} 暂无文本`,
          content: `[${doc.title} · P${pageNum}] 未提取到可选文字（可能是扫描页或超出总页数）。`,
        }
      }

      return {
        ok: true,
        summary: `${doc.title} · P${pageNum}`,
        content: `出处：[${doc.title} · P${pageNum}]\n${cleanPageText.slice(0, 2400)}${annText}`,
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
            .map(
              (n) =>
                `### ${n.title}\n${normalizeTextForAgentUnderstanding(n.content).slice(0, 360)}`,
            )
            .join('\n\n'),
        }
      }
      const matched =
        courseNotes.find((n) => n.title.toLowerCase().includes(hint)) || courseNotes[0]
      return {
        ok: true,
        summary: `笔记 · ${matched.title}`,
        content: `### 课程笔记：${matched.title}\n${normalizeTextForAgentUnderstanding(matched.content).slice(0, 2600)}`,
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

    case 'search_skill_packs': {
      const query = String(args.query || '').trim()
      const topK = Math.max(1, Math.min(4, Number(args.topK) || 2))
      if (!query) {
        return { ok: false, summary: '缺少查询词', content: 'Error: query is required.' }
      }
      const res = await retrieveSkillPackContext(query, folderId, runtime.folder?.discipline, topK)
      if (res.hits.length === 0) {
        return {
          ok: true,
          summary: '未命中教材扩展包内容',
          content: '当前课程已启用的外部教材扩展包中未命中相关章节（可在设置中安装或启用对应学科包）。',
        }
      }
      return {
        ok: true,
        summary: res.hits.map((h) => h.chapterTitle).join('，'),
        content: res.promptBlock,
      }
    }

    case 'verify_math_calculation': {
      const result = verifyMathOperation(args as unknown as MathVerifyInput)
      const text = formatMathVerifyResult(result)
      return {
        ok: result.ok,
        summary: text.split('\n')[0].slice(0, 80),
        content: text,
      }
    }

    case 'search_arxiv_papers': {
      const query = String(args.query || '').trim()
      const maxResults = Math.max(1, Math.min(6, Number(args.maxResults) || 4))
      if (!query) return { ok: false, summary: '缺少检索词', content: 'Error: query is required.' }
      const res = await runArxivSearch(query, maxResults)
      if (!res.ok) {
        return { ok: false, summary: res.error || 'arXiv 请求失败', content: `arXiv error: ${res.error}` }
      }
      if (res.items.length === 0) {
        return { ok: true, summary: '未找到相关论文', content: `arXiv 未检索到「${query}」相关论文。` }
      }
      const content = res.items
        .map(
          (p, i) =>
            `[${i + 1}] ${p.title} (${p.published}, arXiv:${p.id})\n作者：${p.authors.join(', ')}\n链接：${p.absUrl} | PDF: ${p.pdfUrl}\n摘要：${p.summary}`,
        )
        .join('\n\n')
      return {
        ok: true,
        summary: `命中 ${res.items.length} 篇论文`,
        content,
      }
    }

    case 'lookup_wikipedia': {
      const query = String(args.query || '').trim()
      const lang = args.lang === 'zh' ? 'zh' : 'en'
      if (!query) return { ok: false, summary: '缺少词条名', content: 'Error: query is required.' }
      const res = await runWikipediaLookup(query, lang)
      if (!res.ok) {
        return { ok: false, summary: res.error || '查询失败', content: `Wikipedia error: ${res.error}` }
      }
      if (!res.found) {
        return { ok: true, summary: '未找到词条', content: `Wikipedia (${lang}) 未找到「${query}」。` }
      }
      return {
        ok: true,
        summary: res.title || query,
        content: `### ${res.title}${res.description ? `（${res.description}）` : ''}\n${res.extract}\n出处：${res.url || ''}`,
      }
    }

    case 'search_obsidian_vault': {
      const query = String(args.query || '').trim()
      const limit = Math.max(1, Math.min(6, Number(args.limit) || 4))
      if (!query) return { ok: false, summary: '缺少检索词', content: 'Error: query is required.' }
      const res = await searchObsidianNotes(query, limit)
      if (!res.ok) {
        return { ok: false, summary: res.error || '检索失败', content: `Obsidian error: ${res.error}` }
      }
      if (res.items.length === 0) {
        return { ok: true, summary: '未找到匹配笔记', content: `在本地 Obsidian 笔记库中未找到与「${query}」匹配的笔记。` }
      }
      const content = res.items
        .map((n, i) => `[${i + 1}] ${n.title} (${n.relativePath})\n${n.excerpt}`)
        .join('\n\n')
      return {
        ok: true,
        summary: res.items.map((n) => n.title).join('，'),
        content,
      }
    }

    case 'export_to_obsidian': {
      const fileName = String(args.fileName || '').trim()
      const content = String(args.content || '').trim()
      if (!fileName || !content) {
        return { ok: false, summary: '缺少文件名或内容', content: 'Error: fileName and content are required.' }
      }
      const res = await exportMarkdownToObsidian(fileName, content)
      if (!res.ok) {
        return { ok: false, summary: res.error || '写入失败', content: `Obsidian export error: ${res.error}` }
      }
      return {
        ok: true,
        summary: `已保存 ${fileName}`,
        content: `已保存至本地 Obsidian：${res.savedPath}`,
      }
    }

    case 'add_anki_card': {
      const front = String(args.front || '').trim()
      const back = String(args.back || '').trim()
      if (!front || !back) {
        return { ok: false, summary: '缺少卡片正反面内容', content: 'Error: front and back are required.' }
      }
      const deckName = typeof args.deckName === 'string' ? args.deckName.trim() : undefined
      const tags = Array.isArray(args.tags) ? args.tags.map(String) : undefined
      const res = await pushCardToAnki({ front, back, deckName, tags })
      if (!res.ok) {
        return { ok: false, summary: res.error || '推送失败', content: `AnkiConnect error: ${res.error}` }
      }
      return {
        ok: true,
        summary: `已添加到牌组 ${res.deckName}`,
        content: `已推送卡片至本机 Anki 牌组「${res.deckName}」（noteId=${res.noteId}）。`,
      }
    }

    case 'lookup_quickstart_guide': {
      const topic = typeof args.topic === 'string' ? args.topic : ''
      const res = lookupQuickStartGuide(topic)
      return {
        ok: true,
        summary: res.summary,
        content: res.content,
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
