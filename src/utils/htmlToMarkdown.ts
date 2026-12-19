/**
 * 轻量 HTML → Markdown 转换器，用于把 Mammoth 输出的 Word HTML 转为可编辑的 Markdown。
 *
 * Mammoth 的输出限定在标题、段落、列表、表格、链接、强调等常见标签范围内，
 * 这里使用纯字符串解析（不依赖浏览器 DOM），因此可以直接在 Web Worker 中运行。
 * 同时提供旧版 .doc 纯文本转 HTML / Markdown 的辅助函数。
 */

interface HtmlElementNode {
  type: 'element'
  tag: string
  attrs: Record<string, string>
  children: HtmlNode[]
}

interface HtmlTextNode {
  type: 'text'
  text: string
}

type HtmlNode = HtmlElementNode | HtmlTextNode

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
])

const IGNORED_TAGS = new Set(['script', 'style', 'head', 'title', 'meta', 'link'])

const BLOCK_TAGS = new Set([
  'p',
  'div',
  'section',
  'article',
  'header',
  'footer',
  'main',
  'aside',
  'ul',
  'ol',
  'li',
  'table',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'pre',
  'hr',
  'figure',
  'figcaption',
  'dl',
  'dt',
  'dd',
])

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  ndash: '\u2013',
  mdash: '\u2014',
  hellip: '\u2026',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201c',
  rdquo: '\u201d',
  middot: '\u00b7',
  bull: '\u2022',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase()
    if (lower.startsWith('#x')) {
      const code = Number.parseInt(lower.slice(2), 16)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
    }
    if (lower.startsWith('#')) {
      const code = Number.parseInt(lower.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
    }
    return NAMED_ENTITIES[lower] ?? match
  })
}

function parseAttributes(source: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(source)) !== null) {
    const name = match[1].toLowerCase()
    const rawValue = match[2] ?? match[3] ?? match[4] ?? ''
    attrs[name] = decodeEntities(rawValue)
  }
  return attrs
}

/** 将 HTML 字符串解析为轻量节点树（容错处理未闭合标签）。 */
export function parseHtmlToNodes(html: string): HtmlElementNode {
  const root: HtmlElementNode = { type: 'element', tag: '#root', attrs: {}, children: [] }
  const stack: HtmlElementNode[] = [root]
  const tokenPattern = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\/\s*([a-zA-Z][\w:-]*)[^>]*>|<([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+)/g
  let match: RegExpExecArray | null

  while ((match = tokenPattern.exec(html)) !== null) {
    const [token, closeTag, openTag, attrSource, text] = match
    if (token.startsWith('<!--') || token.startsWith('<![CDATA[')) continue

    const parent = stack[stack.length - 1]
    if (closeTag) {
      const tag = closeTag.toLowerCase()
      for (let index = stack.length - 1; index > 0; index -= 1) {
        if (stack[index].tag === tag) {
          stack.length = index
          break
        }
      }
      continue
    }

    if (openTag) {
      const tag = openTag.toLowerCase()
      const selfClosing = /\/\s*$/.test(attrSource ?? '')
      const element: HtmlElementNode = {
        type: 'element',
        tag,
        attrs: parseAttributes(attrSource ?? ''),
        children: [],
      }
      parent.children.push(element)
      if (!selfClosing && !VOID_TAGS.has(tag)) stack.push(element)
      continue
    }

    if (text) {
      const decoded = decodeEntities(text)
      const lastChild = parent.children[parent.children.length - 1]
      if (lastChild && lastChild.type === 'text') lastChild.text += decoded
      else parent.children.push({ type: 'text', text: decoded })
    }
  }

  return root
}

function collapseWhitespace(text: string): string {
  return text.replace(/[\t\n\r ]+/g, ' ')
}

function escapeInlineText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/([`*_\[\]~])/g, '\\$1')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function wrapInline(marker: string, inner: string): string {
  if (!inner.trim()) return inner
  const match = inner.match(/^(\s*)([\s\S]*?)(\s*)$/)
  if (!match) return `${marker}${inner}${marker}`
  return `${match[1]}${marker}${match[2]}${marker}${match[3]}`
}

function extractRawText(node: HtmlNode): string {
  if (node.type === 'text') return node.text
  if (IGNORED_TAGS.has(node.tag)) return ''
  if (node.tag === 'br') return '\n'
  return node.children.map(extractRawText).join('')
}

function normalizeInlineBlock(text: string): string {
  return text
    .replace(/[ \t]+\n/g, '  \n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

class MarkdownRenderer {
  render(nodes: HtmlNode[]): string {
    const blocks = this.renderBlocks(nodes)
    return `${blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim()}\n`
  }

  private renderBlocks(nodes: HtmlNode[]): string[] {
    const blocks: string[] = []
    let inlineBuffer = ''

    const flushInline = () => {
      const text = normalizeInlineBlock(inlineBuffer)
      inlineBuffer = ''
      if (text) blocks.push(text)
    }

    for (const node of nodes) {
      if (node.type === 'text') {
        inlineBuffer += this.renderInlineText(node.text)
        continue
      }
      if (IGNORED_TAGS.has(node.tag)) continue
      if (BLOCK_TAGS.has(node.tag)) {
        flushInline()
        blocks.push(...this.renderBlockElement(node))
      } else {
        inlineBuffer += this.renderInline(node)
      }
    }
    flushInline()
    return blocks.filter((block) => block.trim().length > 0)
  }

  private renderBlockElement(node: HtmlElementNode): string[] {
    const tag = node.tag
    if (tag === 'p') {
      const text = normalizeInlineBlock(this.renderInlineChildren(node.children))
      return text ? [text] : []
    }
    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag[1])
      const text = this.renderInlineChildren(node.children).replace(/\s*\n\s*/g, ' ').trim()
      return text ? [`${'#'.repeat(level)} ${text}`] : []
    }
    if (tag === 'ul' || tag === 'ol') {
      const list = this.renderList(node, tag === 'ol', 0)
      return list ? [list] : []
    }
    if (tag === 'table') {
      const table = this.renderTable(node)
      return table ? [table] : []
    }
    if (tag === 'blockquote') {
      const inner = this.renderBlocks(node.children)
      if (inner.length === 0) return []
      const quoted = inner
        .join('\n\n')
        .split('\n')
        .map((line) => (line ? `> ${line}` : '>'))
        .join('\n')
      return [quoted]
    }
    if (tag === 'pre') {
      const code = extractRawText(node).replace(/^\n+|\n+$/g, '')
      if (!code) return []
      const fence = code.includes('```') ? '~~~~' : '```'
      return [`${fence}\n${code}\n${fence}`]
    }
    if (tag === 'hr') return ['---']
    if (tag === 'li') {
      const inline = normalizeInlineBlock(this.renderInlineChildren(node.children))
      return inline ? [`- ${inline}`] : []
    }
    if (tag === 'dt') {
      const inline = normalizeInlineBlock(this.renderInlineChildren(node.children))
      return inline ? [`**${inline}**`] : []
    }
    if (tag === 'dd') {
      const inline = normalizeInlineBlock(this.renderInlineChildren(node.children))
      return inline ? [inline] : []
    }
    return this.renderBlocks(node.children)
  }

  private renderList(node: HtmlElementNode, ordered: boolean, depth: number): string {
    const indent = '  '.repeat(depth)
    const start = Number.parseInt(node.attrs.start ?? '', 10)
    let count = Number.isFinite(start) && start > 0 ? start - 1 : 0
    const lines: string[] = []

    for (const child of node.children) {
      if (child.type !== 'element' || child.tag !== 'li') continue
      count += 1
      const inlineParts: string[] = []
      const nestedLists: HtmlElementNode[] = []

      for (const itemChild of child.children) {
        if (itemChild.type !== 'element') {
          inlineParts.push(this.renderInline(itemChild))
          continue
        }
        if (itemChild.tag === 'ul' || itemChild.tag === 'ol') {
          nestedLists.push(itemChild)
        } else if (itemChild.tag === 'p' || itemChild.tag === 'div' || itemChild.tag === 'section') {
          const part = normalizeInlineBlock(this.renderInlineChildren(itemChild.children))
          if (part) inlineParts.push(part)
        } else if (IGNORED_TAGS.has(itemChild.tag)) {
          continue
        } else if (BLOCK_TAGS.has(itemChild.tag)) {
          const part = this.renderBlockElement(itemChild).join('<br>')
          if (part) inlineParts.push(part)
        } else {
          inlineParts.push(this.renderInline(itemChild))
        }
      }

      const marker = ordered ? `${count}. ` : '- '
      const content = normalizeInlineBlock(inlineParts.join(' '))
      if (content) {
        const continuationIndent = `${indent}${' '.repeat(marker.length)}`
        const contentLines = content.split('\n').map((line) => line.replace(/[ \t]+$/g, ''))
        lines.push(`${indent}${marker}${contentLines[0]}`)
        for (let index = 1; index < contentLines.length; index += 1) {
          lines.push(`${continuationIndent}${contentLines[index].trimStart()}`)
        }
      } else {
        lines.push(`${indent}${marker.trimEnd()}`)
      }

      for (const nested of nestedLists) {
        const nestedBlock = this.renderList(nested, nested.tag === 'ol', depth + 1)
        if (nestedBlock) lines.push(nestedBlock)
      }
    }

    return lines.join('\n')
  }

  private collectTableRows(node: HtmlElementNode): HtmlElementNode[] {
    const rows: HtmlElementNode[] = []
    const walk = (element: HtmlElementNode) => {
      for (const child of element.children) {
        if (child.type !== 'element') continue
        if (child.tag === 'tr') rows.push(child)
        else if (child.tag === 'thead' || child.tag === 'tbody' || child.tag === 'tfoot') walk(child)
      }
    }
    walk(node)
    return rows
  }

  private renderCell(cell: HtmlElementNode): string {
    const blocks = this.renderBlocks(cell.children)
    return blocks
      .join('<br>')
      .replace(/[ \t]*\n[ \t]*/g, '<br>')
      .replace(/\|/g, '\\|')
      .replace(/(<br>){2,}/g, '<br>')
      .trim()
  }

  private renderTable(node: HtmlElementNode): string {
    const rows = this.collectTableRows(node)
    const matrix: string[][] = []
    for (const row of rows) {
      const cells = row.children.filter(
        (child): child is HtmlElementNode =>
          child.type === 'element' && (child.tag === 'td' || child.tag === 'th'),
      )
      if (cells.length === 0) continue
      matrix.push(cells.map((cell) => this.renderCell(cell)))
    }
    if (matrix.length === 0) return ''

    const columnCount = Math.max(...matrix.map((row) => row.length))
    if (columnCount === 0) return ''
    const normalized = matrix.map((row) => {
      const next = [...row]
      while (next.length < columnCount) next.push('')
      return next
    })
    const formatRow = (cells: string[]) => `| ${cells.join(' | ')} |`
    const lines = [
      formatRow(normalized[0]),
      formatRow(Array.from({ length: columnCount }, () => '---')),
      ...normalized.slice(1).map(formatRow),
    ]
    return lines.join('\n')
  }

  private renderInlineText(text: string): string {
    return escapeInlineText(collapseWhitespace(text))
  }

  private renderInlineChildren(children: HtmlNode[]): string {
    return children.map((child) => this.renderInline(child)).join('')
  }

  private renderInline(node: HtmlNode): string {
    if (node.type === 'text') return this.renderInlineText(node.text)
    const tag = node.tag
    if (IGNORED_TAGS.has(tag)) return ''

    switch (tag) {
      case 'br':
        return '  \n'
      case 'strong':
      case 'b':
        return wrapInline('**', this.renderInlineChildren(node.children))
      case 'em':
      case 'i':
        return wrapInline('*', this.renderInlineChildren(node.children))
      case 'del':
      case 's':
      case 'strike':
        return wrapInline('~~', this.renderInlineChildren(node.children))
      case 'code': {
        const code = collapseWhitespace(extractRawText(node)).trim()
        if (!code) return ''
        return code.includes('`') ? `\`\` ${code} \`\`` : `\`${code}\``
      }
      case 'a': {
        const href = (node.attrs.href ?? '').trim()
        const inner = this.renderInlineChildren(node.children).trim()
        if (!href) return inner
        return `[${inner || escapeInlineText(href)}](${href.replace(/ /g, '%20')})`
      }
      case 'img': {
        const src = (node.attrs.src ?? '').trim()
        const alt = escapeInlineText((node.attrs.alt ?? '').trim())
        if (!src) return alt
        return `![${alt}](${src.replace(/ /g, '%20')})`
      }
      case 'p':
      case 'div':
      case 'section':
      case 'li':
        return this.renderBlockElement(node).join('<br>')
      default:
        return this.renderInlineChildren(node.children)
    }
  }
}

/** 将 Mammoth 风格的 HTML 片段转换为 GFM Markdown（支持标题、列表、表格、强调、链接与图片）。 */
export function convertHtmlToMarkdown(html: string): string {
  if (!html.trim()) return ''
  const root = parseHtmlToNodes(html)
  return new MarkdownRenderer().render(root.children)
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function escapeMarkdownBlockLine(line: string): string {
  let escaped = escapeInlineText(line)
  // 避免纯文本被误解析为标题、引用、列表或分隔线。
  escaped = escaped.replace(/^(\s*)(#{1,6})(?=\s|$)/, '$1\\$2')
  escaped = escaped.replace(/^(\s*)([-+])(?=\s|$)/, '$1\\$2')
  escaped = escaped.replace(/^(\s*)(\d+)([.)])(?=\s)/, '$1$2\\$3')
  escaped = escaped.replace(/^(\s*)(=+|-+)\s*$/, '$1\\$2')
  return escaped
}

/** 旧版 .doc 纯文本转 HTML 正文片段：每行一个段落，空行忽略。 */
export function plainTextToHtml(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .filter((line) => line.trim().length > 0)
  return lines.map((line) => `<p>${escapeHtmlText(line)}</p>`).join('')
}

/** 旧版 .doc 纯文本转 Markdown：每个非空行作为独立段落，并转义行首 Markdown 语法。 */
export function plainTextToMarkdown(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .filter((line) => line.trim().length > 0)
  if (lines.length === 0) return ''
  return `${lines.map(escapeMarkdownBlockLine).join('\n\n')}\n`
}