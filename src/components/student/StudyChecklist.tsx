import { useState, type FormEvent } from 'react'
import { useAuth } from '../../context/AuthContext'
import { ensure } from '../../lib/db'
import { formatDate, unitLabel } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import type { StudyChecklistRow } from '../../types/database'
import Modal from '../Modal'
import { Alert, Badge, Button, ConfirmButton, EmptyState, SelectField, TextField } from '../ui'
import { Icon } from './icons'

export type ChecklistItem = Pick<
  StudyChecklistRow,
  'id' | 'unit_id' | 'title' | 'description' | 'due_date' | 'is_completed' | 'completed_at'
>

type UnitOption = { id: string; code: string; title: string }

type Props = {
  items: ChecklistItem[]
  units: UnitOption[]
  /** Called with the new list after any change so the page can refresh its numbers. */
  onChange: (items: ChecklistItem[]) => void
}

type Draft = { id: string | null; title: string; unitId: string; dueDate: string }
type Filter = 'open' | 'done' | 'all'

const COLUMNS = 'id, unit_id, title, description, due_date, is_completed, completed_at'

function todayIso(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function sortItems(items: ChecklistItem[]): ChecklistItem[] {
  return [...items].sort((a, b) => {
    if (a.is_completed !== b.is_completed) return a.is_completed ? 1 : -1
    if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date)
    if (a.due_date) return -1
    if (b.due_date) return 1
    return a.title.localeCompare(b.title)
  })
}

export default function StudyChecklist({ items, units, onChange }: Props) {
  const { user } = useAuth()
  const userId = user?.id ?? ''

  const [filter, setFilter] = useState<Filter>('open')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [titleError, setTitleError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const unitById = new Map(units.map((unit) => [unit.id, unit]))
  const today = todayIso()

  const shown = sortItems(items).filter((item) => {
    if (filter === 'open') return !item.is_completed
    if (filter === 'done') return item.is_completed
    return true
  })

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft) return
    const title = draft.title.trim()
    if (!title) {
      setTitleError('Describe the task.')
      return
    }
    setTitleError(undefined)
    setSaving(true)
    setError(null)

    const values = { title, unit_id: draft.unitId || null, due_date: draft.dueDate || null }
    try {
      if (draft.id) {
        const result = await supabase
          .from('study_checklists')
          .update(values)
          .eq('id', draft.id)
          .eq('user_id', userId)
          .select(COLUMNS)
          .maybeSingle()
        ensure(result)
        if (result.data) onChange(items.map((item) => (item.id === draft.id ? result.data! : item)))
      } else {
        const result = await supabase
          .from('study_checklists')
          .insert({ ...values, user_id: userId })
          .select(COLUMNS)
          .single()
        ensure(result)
        if (result.data) onChange([...items, result.data])
      }
      setDraft(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the task.')
    }
    setSaving(false)
  }

  async function toggle(item: ChecklistItem) {
    setBusyId(item.id)
    setError(null)
    const done = !item.is_completed
    try {
      const result = await supabase
        .from('study_checklists')
        .update({ is_completed: done, completed_at: done ? new Date().toISOString() : null })
        .eq('id', item.id)
        .eq('user_id', userId)
        .select(COLUMNS)
        .maybeSingle()
      ensure(result)
      if (result.data) onChange(items.map((entry) => (entry.id === item.id ? result.data! : entry)))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update the task.')
    }
    setBusyId(null)
  }

  async function remove(item: ChecklistItem) {
    setBusyId(item.id)
    setError(null)
    try {
      ensure(await supabase.from('study_checklists').delete().eq('id', item.id).eq('user_id', userId))
      onChange(items.filter((entry) => entry.id !== item.id))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete the task.')
    }
    setBusyId(null)
  }

  const filters: { id: Filter; label: string }[] = [
    { id: 'open', label: 'To do' },
    { id: 'done', label: 'Done' },
    { id: 'all', label: 'All' },
  ]

  return (
    <section aria-labelledby="checklist-heading" className="rounded-2xl border border-line bg-charcoal p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="checklist-heading" className="font-display text-xl font-bold tracking-tight">
          Study checklist
        </h2>
        <Button onClick={() => setDraft({ id: null, title: '', unitId: '', dueDate: '' })}>
          <Icon name="plus" className="size-4" />
          Add task
        </Button>
      </div>

      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Task filter">
        {filters.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={filter === entry.id}
            onClick={() => setFilter(entry.id)}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
              filter === entry.id ? 'border-electric bg-electric/10 text-ink' : 'border-line text-muted hover:text-ink'
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {error && (
        <Alert tone="error" className="mt-4">
          {error}
        </Alert>
      )}

      <div className="mt-4">
        {shown.length === 0 ? (
          <EmptyState title={items.length === 0 ? 'No tasks yet' : 'Nothing here'}>
            {items.length === 0
              ? 'Add the things you plan to study, like "Revise chapter 3" or "Finish past paper 2022".'
              : 'Switch the filter to see your other tasks.'}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {shown.map((item) => {
              const unit = item.unit_id ? unitById.get(item.unit_id) : undefined
              const overdue = !item.is_completed && item.due_date !== null && item.due_date < today
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                  <input
                    type="checkbox"
                    checked={item.is_completed}
                    disabled={busyId === item.id}
                    onChange={() => void toggle(item)}
                    aria-label={`Mark "${item.title}" as ${item.is_completed ? 'not done' : 'done'}`}
                    className="size-5 shrink-0 accent-[var(--color-electric)]"
                  />
                  <div className="min-w-0 flex-1 basis-48">
                    <p className={item.is_completed ? 'text-muted line-through' : 'font-medium'}>{item.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      {unit && <Badge tone="info">{unit.code}</Badge>}
                      {item.due_date && (
                        <span className={overdue ? 'font-semibold text-danger' : ''}>
                          {overdue ? 'Overdue: ' : 'Due '}
                          {formatDate(item.due_date)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      className="!px-3 !py-1.5"
                      onClick={() =>
                        setDraft({
                          id: item.id,
                          title: item.title,
                          unitId: item.unit_id ?? '',
                          dueDate: item.due_date ?? '',
                        })
                      }
                    >
                      <Icon name="edit" className="size-4" />
                      Edit
                    </Button>
                    <ConfirmButton loading={busyId === item.id} onConfirm={() => void remove(item)}>
                      Delete
                    </ConfirmButton>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {draft && (
        <Modal title={draft.id ? 'Edit task' : 'Add task'} onClose={() => setDraft(null)}>
          <form onSubmit={(event) => void save(event)} noValidate className="space-y-4 p-5">
            <TextField
              label="Task"
              value={draft.title}
              maxLength={160}
              error={titleError}
              autoFocus
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            />
            <SelectField
              label="Unit (optional)"
              value={draft.unitId}
              onChange={(event) => setDraft({ ...draft, unitId: event.target.value })}
            >
              <option value="">Not linked to a unit</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unitLabel(unit.code, unit.title)}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Due date (optional)"
              type="date"
              value={draft.dueDate}
              onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })}
            />
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Save task
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}
