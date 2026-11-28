export type RichInline =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'link'; text: string; href: string }
  | { type: 'ref'; token: string }

export type RichNode =
  | { type: 'paragraph'; children: RichInline[] }
  | { type: 'list'; items: RichInline[][] }

const REF_CANDIDATE = /\{\{[^{}\r\n]*\}\}/g
const VALID_REF =
  /^\{\{(?:query:\d+\s*·\s*column:\s*[^{}\r\n]*[^\s{}\r\n]|kpi:[^\s{}]+)\}\}$/

function isValidRefToken(token: string): boolean {
  return VALID_REF.test(token)
}

export function extractRefTokens(src: string): string[] {
  return Array.from(src.matchAll(REF_CANDIDATE), (match) => match[0]).filter(isValidRefToken)
}

export const UNRESOLVED_REF_PLACEHOLDER = 'pending'

export interface ResolvedRef {
  value: string
  resolved: boolean
}

export function resolveRef(token: string, refs: Record<string, string>): ResolvedRef {
  const value = refs[token]
  return value == null || value === ''
    ? { value: UNRESOLVED_REF_PLACEHOLDER, resolved: false }
    : { value, resolved: true }
}

export function resolveRefToken(token: string, refs: Record<string, string>): string {
  return resolveRef(token, refs).value
}

function appendText(nodes: RichInline[], value: string): void {
  if (value === '') return

  const previous = nodes.at(-1)
  if (previous?.type === 'text') {
    previous.value += value
    return
  }

  nodes.push({ type: 'text', value })
}

function isPlainMarkValue(value: string): boolean {
  return value !== '' && !/[\[\]{}*\r\n]/.test(value)
}

function isSafeLink(href: string): boolean {
  if (/\s|[<>"']/.test(href)) return false

  try {
    const url = new URL(href)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function markerScanner(segment: string): (needle: string, from: number) => number {
  const found = new Map<string, number>()
  return (needle, from) => {
    const cached = found.get(needle)
    if (cached !== undefined && (cached === -1 || cached >= from)) return cached
    const next = segment.indexOf(needle, from)
    found.set(needle, next)
    return next
  }
}

export function parseInlineText(segment: string): RichInline[] {
  return parseInline(segment)
}

function parseInline(segment: string): RichInline[] {
  const nodes: RichInline[] = []
  const find = markerScanner(segment)
  let cursor = 0

  while (cursor < segment.length) {
    if (segment.startsWith('{{', cursor)) {
      const close = find('}}', cursor + 2)
      if (close === -1) {
        appendText(nodes, segment.slice(cursor))
        break
      }

      const token = segment.slice(cursor, close + 2)
      if (isValidRefToken(token)) {
        nodes.push({ type: 'ref', token })
      } else {
        appendText(nodes, token)
      }
      cursor = close + 2
      continue
    }

    if (segment[cursor] === '[') {
      const labelEnd = find('](', cursor + 1)
      if (labelEnd === -1) {
        appendText(nodes, '[')
        cursor += 1
        continue
      }

      const hrefEnd = find(')', labelEnd + 2)
      if (hrefEnd === -1) {
        appendText(nodes, segment.slice(cursor))
        break
      }

      const candidate = segment.slice(cursor, hrefEnd + 1)
      const text = segment.slice(cursor + 1, labelEnd)
      const href = segment.slice(labelEnd + 2, hrefEnd)
      if (isPlainMarkValue(text) && isSafeLink(href)) {
        nodes.push({ type: 'link', text, href })
      } else {
        appendText(nodes, candidate)
      }
      cursor = hrefEnd + 1
      continue
    }

    if (segment.startsWith('**', cursor)) {
      const close = find('**', cursor + 2)
      if (close === -1) {
        appendText(nodes, segment.slice(cursor))
        break
      }

      const value = segment.slice(cursor + 2, close)
      if (!isPlainMarkValue(value)) {
        appendText(nodes, segment.slice(cursor))
        break
      }

      nodes.push({ type: 'bold', value })
      cursor = close + 2
      continue
    }

    if (segment[cursor] === '*') {
      const close = find('*', cursor + 1)
      if (close === -1) {
        appendText(nodes, segment.slice(cursor))
        break
      }

      const value = segment.slice(cursor + 1, close)
      const closingOverlapsBold = segment[close + 1] === '*'
      if (closingOverlapsBold || !isPlainMarkValue(value)) {
        appendText(nodes, segment.slice(cursor))
        break
      }

      nodes.push({ type: 'italic', value })
      cursor = close + 1
      continue
    }

    const nextRef = find('{{', cursor + 1)
    const nextLink = find('[', cursor + 1)
    const nextMark = find('*', cursor + 1)
    const candidates = [nextRef, nextLink, nextMark].filter((index) => index !== -1)
    const nextSyntax = candidates.length === 0 ? segment.length : Math.min(...candidates)
    appendText(nodes, segment.slice(cursor, nextSyntax))
    cursor = nextSyntax
  }

  return nodes
}

export function parseRichText(src: string): RichNode[] {
  return src.split(/\n\s*\n/).map((block) => {
    const lines = block.split('\n')
    const isList = lines.length > 0 && lines.every((line) => line.trimStart().startsWith('- '))

    if (isList) {
      return {
        type: 'list',
        items: lines.map((line) => parseInline(line.trimStart().slice(2))),
      }
    }

    return {
      type: 'paragraph',
      children: parseInline(block.replace(/\n/g, ' ')),
    }
  })
}
