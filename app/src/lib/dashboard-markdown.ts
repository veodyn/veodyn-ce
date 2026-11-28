import { parseInlineText, parseRichText, type RichInline, type RichNode } from '@/lib/richtext'

export type TextboxNode = RichNode | { type: 'heading'; level: 1 | 2 | 3; children: RichInline[] }

const HEADING = /^(#{1,3})[ \t]+(.*)$/
const HEADING_MISSING_SPACE = /^#{1,6}[^\s#]/m

export function missingHeadingSpace(source: string): boolean {
  return HEADING_MISSING_SPACE.test(source)
}

function inlineOf(text: string): RichInline[] {
  return parseInlineText(text)
}

export function parseTextbox(source: string): TextboxNode[] {
  const nodes: TextboxNode[] = []
  let pending: string[] = []
  const lines = source.replace(/\r\n?/g, '\n').split('\n')

  const flush = () => {
    const block = pending.join('\n').trim()
    pending = []
    if (block !== '') nodes.push(...parseRichText(block))
  }

  for (const line of lines) {
    const heading = HEADING.exec(line)
    if (!heading) {
      pending.push(line)
      continue
    }
    flush()
    nodes.push({
      type: 'heading',
      level: heading[1].length as 1 | 2 | 3,
      children: inlineOf(heading[2]),
    })
  }
  flush()

  return nodes
}
