import type { ReactNode } from 'react'

/** **bold**, *italic* and `code` inside one line of text. */
function renderInline(text: string): ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)/g
  return text.split(pattern).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={index}>{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={index} className="rounded bg-navy px-1.5 py-0.5 font-mono text-[0.9em] text-electric">
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={index}>{part.slice(1, -1)}</em>
    }
    return part
  })
}

type Block =
  | { type: 'heading'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'paragraph'; lines: string[] }

function parseBlocks(source: string): Block[] {
  const blocks: Block[] = []
  for (const line of source.replace(/\r\n/g, '\n').split('\n')) {
    const trimmed = line.trim()
    const last = blocks[blocks.length - 1]

    if (trimmed === '') {
      blocks.push({ type: 'paragraph', lines: [] })
    } else if (/^#{1,3}\s+/.test(trimmed)) {
      blocks.push({ type: 'heading', text: trimmed.replace(/^#{1,3}\s+/, '') })
    } else if (/^[-*]\s+/.test(trimmed)) {
      const item = trimmed.replace(/^[-*]\s+/, '')
      if (last?.type === 'list') last.items.push(item)
      else blocks.push({ type: 'list', items: [item] })
    } else if (last?.type === 'paragraph') {
      last.lines.push(trimmed)
    } else {
      blocks.push({ type: 'paragraph', lines: [trimmed] })
    }
  }
  return blocks.filter((block) => block.type !== 'paragraph' || block.lines.length > 0)
}

/** Shows a note's simple formatting as real elements. Nothing is injected as raw HTML. */
export default function NoteContent({ text }: { text: string }) {
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {parseBlocks(text).map((block, index) => {
        if (block.type === 'heading') {
          return (
            <h4 key={index} className="pt-1 font-display text-base font-bold tracking-tight">
              {renderInline(block.text)}
            </h4>
          )
        }
        if (block.type === 'list') {
          return (
            <ul key={index} className="list-disc space-y-1 pl-5">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item)}</li>
              ))}
            </ul>
          )
        }
        return (
          <p key={index}>
            {block.lines.map((line, lineIndex) => (
              <span key={lineIndex}>
                {lineIndex > 0 && <br />}
                {renderInline(line)}
              </span>
            ))}
          </p>
        )
      })}
    </div>
  )
}
