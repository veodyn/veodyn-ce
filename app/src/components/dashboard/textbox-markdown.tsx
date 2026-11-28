import { parseTextbox, type TextboxNode } from '@/lib/dashboard-markdown'
import type { RichInline } from '@/lib/richtext'

function Inline({ node }: { node: RichInline }) {
  switch (node.type) {
    case 'bold':
      return <strong>{node.value}</strong>
    case 'italic':
      return <em>{node.value}</em>
    case 'link':
      return (
        <a href={node.href} className="underline underline-offset-2" target="_blank" rel="noreferrer">
          {node.text}
        </a>
      )
    case 'ref':
      return <>{node.token}</>
    case 'text':
      return <>{node.value}</>
  }
}

function Inlines({ nodes }: { nodes: RichInline[] }) {
  return (
    <>
      {nodes.map((node, index) => (
        <Inline key={index} node={node} />
      ))}
    </>
  )
}

function Block({ node }: { node: TextboxNode }) {
  switch (node.type) {
    case 'heading': {
      const Tag = (['h1', 'h2', 'h3'] as const)[node.level - 1]
      return (
        <Tag className="font-display font-medium tracking-tight">
          <Inlines nodes={node.children} />
        </Tag>
      )
    }
    case 'list':
      return (
        <ul className="list-disc space-y-1 pl-5">
          {node.items.map((item, index) => (
            <li key={index}>
              <Inlines nodes={item} />
            </li>
          ))}
        </ul>
      )
    case 'paragraph':
      return (
        <p>
          <Inlines nodes={node.children} />
        </p>
      )
  }
}

export function TextboxMarkdown({ text, className }: { text: string; className?: string }) {
  const nodes = parseTextbox(text)

  return (
    <div
      data-testid="textbox-markdown"
      className={
        className ??
        'space-y-2 text-sm leading-relaxed text-foreground [&_h1]:text-lg [&_h2]:text-base [&_h3]:text-sm'
      }
    >
      {nodes.map((node, index) => (
        <Block key={index} node={node} />
      ))}
    </div>
  )
}
