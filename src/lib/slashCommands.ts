import type { AgentMessage } from '../api/agentClient'

export type SlashCommandName =
  | 'start'
  | 'compact'
  | 'clear'
  | 'context'
  | 'memory'
  | 'search'
  | 'skills'
  | 'mcp'
  | 'export'
  | 'help'

export interface SlashCommandDef {
  name: SlashCommandName
  aliases?: string[]
  usage: string
  description: string
  acceptsArgs?: boolean
  requiresArgs?: boolean
}

export const SLASH_COMMANDS: SlashCommandDef[] = [
  { name: 'start', aliases: ['new'], usage: '/start [问题]', description: '开启新对话', acceptsArgs: true },
  { name: 'compact', usage: '/compact [重点]', description: '压缩上下文，保留要点', acceptsArgs: true },
  { name: 'clear', usage: '/clear', description: '清空当前对话' },
  { name: 'context', aliases: ['status'], usage: '/context', description: '查看上下文与工具状态' },
  { name: 'memory', usage: '/memory [内容]', description: '查看或记入长期记忆', acceptsArgs: true },
  {
    name: 'search',
    usage: '/search <关键词>',
    description: '本地检索课程资料',
    acceptsArgs: true,
    requiresArgs: true,
  },
  { name: 'skills', usage: '/skills', description: '查看已启用的教材扩展包与连接器' },
  { name: 'mcp', usage: '/mcp', description: '查看或配置 MCP 工具' },
  { name: 'export', usage: '/export', description: '导出当前对话为 Markdown' },
  { name: 'help', usage: '/help', description: '查看可用指令' },
]

export function parseSlashCommand(
  input: string,
): { command: SlashCommandDef; rawName: string; args: string } | null {
  const rawName = /^\/(\S+)/.exec(input)?.[1]
  if (!rawName) return null
  const name = rawName.toLowerCase()
  const command = SLASH_COMMANDS.find((cmd) => cmd.name === name || cmd.aliases?.includes(name))
  if (!command) return null
  return { command, rawName, args: input.slice(rawName.length + 1).trim() }
}

export function matchSlashCommands(input: string): SlashCommandDef[] {
  if (!input.startsWith('/') || /\s/.test(input)) return []
  const prefix = input.slice(1).toLowerCase()
  return SLASH_COMMANDS.filter(
    (cmd) => cmd.name.startsWith(prefix) || cmd.aliases?.some((alias) => alias.startsWith(prefix)),
  )
}

export function estimateTokens(text: string): number {
  // Count hundredths to avoid rounding an exact token count up by one.
  const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
  let total = 0
  for (const char of text) total += cjk.test(char) ? 120 : 28
  return Math.ceil(total / 100)
}

type HistoryMessage = Pick<AgentMessage, 'role' | 'content'>

export function selectActiveHistoryForApi(
  messages: AgentMessage[],
  overrideLastUserContent?: string,
): HistoryMessage[] {
  const checkpoint = messages.findLastIndex((m) => m.kind === 'compact')
  const history = messages
    .slice(Math.max(0, checkpoint))
    .filter((m) => m.kind !== 'notice')
    .map<HistoryMessage>(({ kind, role, content }) =>
      kind === 'compact'
        ? { role: 'assistant', content: `【先前对话上下文摘要】\n${content}` }
        : { role, content },
    )
  if (overrideLastUserContent !== undefined) {
    const lastUser = history.findLast((m) => m.role === 'user')
    if (lastUser) lastUser.content = overrideLastUserContent
  }
  return history
}

function excerpt(text: string, limit: number): string {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > limit ? `${Array.from(line).slice(0, limit - 1).join('')}…` : line
}

export function buildLocalFallbackCompactSummary(
  messages: HistoryMessage[],
  focus?: string,
): string {
  const questions: string[] = []
  const conclusions: string[] = []
  const citations = new Set<string>()
  for (const { role, content } of messages) {
    // Collect references before shortening the text so page links stay intact.
    const text = content
      .replace(/\[[^[\]\r\n]+?[·•,]\s*P\.?\d+\]/gi, (citation) => {
        citations.add(citation)
        return ' '
      })
      .trim()
    if (!text) continue
    if (role === 'user') {
      questions.push(excerpt(text, 48))
    } else {
      const marker = /结论|综上|因此|所以|由此可得|总之|\b(?:therefore|in summary|conclusion)\b/gi
      const last = text.length > 76 ? [...text.matchAll(marker)].at(-1) : undefined
      conclusions.push(excerpt(text.slice(last?.index ?? 0), 76))
    }
  }

  const sections: string[] = []
  if (focus?.trim()) sections.push(`**重点**  ${excerpt(focus, 60)}`)
  if (questions.length) sections.push(`### 近期问题\n- ${questions.slice(-3).join('\n- ')}`)
  if (conclusions.length) sections.push(`### 主要结论\n- ${conclusions.slice(-3).join('\n- ')}`)
  if (citations.size) sections.push(`### 已引用页码\n${[...citations].slice(-8).join(' ')}`)
  return sections.join('\n\n') || '暂无对话内容。'
}

export function formatHelpMarkdown(): string {
  return SLASH_COMMANDS.map(({ usage, description }) => `- \`${usage}\` ${description}`).join('\n')
}
