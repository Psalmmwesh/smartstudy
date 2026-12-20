import { useId, useRef } from 'react'
import NoteContent from './NoteContent'

type Props = {
  value: string
  onChange: (next: string) => void
  error?: string
}

type Action = { label: string; title: string; apply: (selected: string) => { text: string; select?: [number, number] } }

const ACTIONS: Action[] = [
  { label: 'B', title: 'Bold', apply: (s) => ({ text: `**${s || 'bold text'}**` }) },
  { label: 'I', title: 'Italic', apply: (s) => ({ text: `*${s || 'italic text'}*` }) },
  { label: 'H', title: 'Heading', apply: (s) => ({ text: `# ${s || 'Heading'}` }) },
  { label: '\u2022', title: 'Bullet list', apply: (s) => ({ text: (s || 'Item').split('\n').map((line) => `- ${line}`).join('\n') }) },
  { label: '</>', title: 'Code', apply: (s) => ({ text: `\`${s || 'code'}\`` }) },
]

/** A textarea with a small formatting toolbar and a live preview. */
export default function NoteEditor({ value, onChange, error }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const id = useId()

  function apply(action: Action) {
    const area = ref.current
    if (!area) return
    const start = area.selectionStart
    const end = area.selectionEnd
    const result = action.apply(value.slice(start, end))
    const next = value.slice(0, start) + result.text + value.slice(end)
    onChange(next)

    window.requestAnimationFrame(() => {
      area.focus()
      area.setSelectionRange(start, start + result.text.length)
    })
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        Note
      </label>
      <div
        className={`overflow-hidden rounded-xl border bg-navy ${error ? 'border-danger' : 'border-line focus-within:border-electric'}`}
      >
        <div className="flex flex-wrap gap-1 border-b border-line bg-charcoal p-1.5" role="toolbar" aria-label="Formatting">
          {ACTIONS.map((action) => (
            <button
              key={action.title}
              type="button"
              title={action.title}
              aria-label={action.title}
              onClick={() => apply(action)}
              className="min-w-9 rounded-md px-2 py-1 text-sm font-semibold text-muted hover:bg-raised hover:text-ink"
            >
              {action.label}
            </button>
          ))}
        </div>
        <textarea
          id={id}
          ref={ref}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          rows={8}
          aria-invalid={error ? true : undefined}
          className="block min-h-44 w-full resize-y bg-transparent px-4 py-3 text-sm leading-relaxed text-ink placeholder:text-muted/70 focus:outline-none"
          placeholder="Write your note. Use the buttons above for bold, headings and lists."
        />
      </div>
      {error && <p className="mt-1.5 text-sm text-danger">{error}</p>}

      {value.trim() && (
        <div className="mt-3 rounded-xl border border-line bg-navy p-4">
          <p className="mb-2 text-xs font-semibold text-muted">Preview</p>
          <NoteContent text={value} />
        </div>
      )}
    </div>
  )
}
