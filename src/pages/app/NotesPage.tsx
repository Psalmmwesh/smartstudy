import { useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { ensure, unwrap } from '../../lib/db'
import { formatClock, parseClock, timeAgo, unitLabel } from '../../lib/format'
import { loadEnrolledLearning } from '../../lib/studentData'
import { supabase } from '../../lib/supabase'
import Modal from '../../components/Modal'
import { Icon } from '../../components/student/icons'
import NoteContent from '../../components/student/NoteContent'
import NoteEditor from '../../components/student/NoteEditor'
import {
  Alert,
  Button,
  ConfirmButton,
  EmptyState,
  ErrorPanel,
  PageHeader,
  SelectField,
  Skeleton,
  TextField,
} from '../../components/ui'

async function loadNotes(userId: string) {
  const [notes, learning] = await Promise.all([
    supabase
      .from('personal_notes')
      .select(
        'id, unit_id, episode_id, title, content, video_timestamp_seconds, updated_at, units(code, title), episodes(id, title, unit_id, position)',
      )
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .then(unwrap),
    loadEnrolledLearning(userId),
  ])
  return { notes, learning }
}

type Loaded = Awaited<ReturnType<typeof loadNotes>>
type NoteItem = Loaded['notes'][number]

type Draft = {
  id: string | null
  title: string
  unitId: string
  episodeId: string
  timestamp: string
  content: string
}

const EMPTY_DRAFT: Draft = { id: null, title: '', unitId: '', episodeId: '', timestamp: '', content: '' }

export default function NotesPage() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const [params, setParams] = useSearchParams()

  const { data, error, loading, reload } = useAsyncData(() => loadNotes(userId), [userId])

  const [query, setQuery] = useState('')
  const [unitFilter, setUnitFilter] = useState('')
  const search = useDebouncedValue(query.trim().toLowerCase(), 200)

  // A link such as /app/notes?new=1&unit=...&episode=...&t=95 opens the editor already filled in.
  const [draft, setDraft] = useState<Draft | null>(() => {
    if (params.get('new') !== '1') return null
    const seconds = Number(params.get('t'))
    return {
      ...EMPTY_DRAFT,
      unitId: params.get('unit') ?? '',
      episodeId: params.get('episode') ?? '',
      timestamp: Number.isFinite(seconds) && seconds > 0 ? formatClock(seconds) : '',
    }
  })
  const [errors, setErrors] = useState<Partial<Record<'unit' | 'content' | 'timestamp', string>>>({})
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)

  const unitChoices = useMemo(() => {
    const map = new Map<string, { id: string; code: string; title: string }>()
    for (const unit of data?.learning.units ?? []) map.set(unit.id, unit)
    for (const note of data?.notes ?? []) {
      if (note.unit_id && note.units && !map.has(note.unit_id)) map.set(note.unit_id, { id: note.unit_id, ...note.units })
    }
    return [...map.values()].sort((a, b) => a.code.localeCompare(b.code))
  }, [data])

  const episodeChoices = useMemo(() => {
    if (!draft?.unitId) return []
    const list = (data?.learning.episodes ?? [])
      .filter((episode) => episode.unit_id === draft.unitId)
      .map((episode) => ({ id: episode.id, title: episode.title, position: episode.position }))
    const current = data?.notes.find((note) => note.id === draft.id)?.episodes
    if (current && current.unit_id === draft.unitId && !list.some((item) => item.id === current.id)) {
      list.push({ id: current.id, title: current.title, position: current.position })
    }
    return list.sort((a, b) => a.position - b.position)
  }, [data, draft?.unitId, draft?.id])

  const visible = useMemo(() => {
    return (data?.notes ?? []).filter((note) => {
      if (unitFilter && note.unit_id !== unitFilter && note.episodes?.unit_id !== unitFilter) return false
      if (!search) return true
      return [note.title ?? '', note.content, note.units?.code ?? '', note.episodes?.title ?? '']
        .join(' ')
        .toLowerCase()
        .includes(search)
    })
  }, [data, unitFilter, search])

  function openNew() {
    setErrors({})
    setFormError(null)
    setDraft({ ...EMPTY_DRAFT, unitId: unitFilter })
  }

  function openEdit(note: NoteItem) {
    setErrors({})
    setFormError(null)
    setDraft({
      id: note.id,
      title: note.title ?? '',
      unitId: note.unit_id ?? note.episodes?.unit_id ?? '',
      episodeId: note.episode_id ?? '',
      timestamp: note.video_timestamp_seconds !== null ? formatClock(note.video_timestamp_seconds) : '',
      content: note.content,
    })
  }

  function closeEditor() {
    setDraft(null)
    if (params.has('new')) setParams({}, { replace: true })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft) return

    const nextErrors: typeof errors = {}
    if (!draft.unitId) nextErrors.unit = 'Choose the unit this note belongs to.'
    if (!draft.content.trim()) nextErrors.content = 'Write something in your note.'

    let seconds: number | null = null
    if (draft.timestamp.trim()) {
      seconds = parseClock(draft.timestamp)
      if (!draft.episodeId) nextErrors.timestamp = 'Pick an episode to attach a video time.'
      else if (seconds === null) nextErrors.timestamp = 'Use a time like 12:30 or 1:05:00.'
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSaving(true)
    setFormError(null)
    try {
      const values = {
        unit_id: draft.unitId,
        episode_id: draft.episodeId || null,
        title: draft.title.trim() || null,
        content: draft.content.trim(),
        video_timestamp_seconds: draft.episodeId ? seconds : null,
      }
      if (draft.id) {
        ensure(await supabase.from('personal_notes').update(values).eq('id', draft.id).eq('user_id', userId))
      } else {
        ensure(await supabase.from('personal_notes').insert({ ...values, user_id: userId }))
      }
      closeEditor()
      reload()
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Could not save the note.')
    }
    setSaving(false)
  }

  async function remove(id: string) {
    setDeletingId(id)
    setPageError(null)
    try {
      ensure(await supabase.from('personal_notes').delete().eq('id', id).eq('user_id', userId))
      reload()
    } catch (cause) {
      setPageError(cause instanceof Error ? cause.message : 'Could not delete the note.')
    }
    setDeletingId(null)
  }

  return (
    <div>
      <PageHeader
        title="My notes"
        description="Write notes for a unit or a single episode. Add a video time to jump back to the exact moment."
        actions={
          <Button onClick={openNew}>
            <Icon name="plus" className="size-4" />
            New note
          </Button>
        }
      />

      {error ? (
        <ErrorPanel message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : data && data.notes.length === 0 ? (
        <EmptyState
          title="No notes yet"
          action={
            <Button onClick={openNew}>
              <Icon name="plus" className="size-4" />
              Write your first note
            </Button>
          }
        >
          Notes you write while studying are saved here, and only you can see them.
        </EmptyState>
      ) : (
        <>
          <div className="mb-6 grid gap-4 rounded-2xl border border-line bg-charcoal p-5 sm:grid-cols-2">
            <TextField
              label="Search notes"
              type="search"
              placeholder="Title or words in the note"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <SelectField label="Unit" value={unitFilter} onChange={(event) => setUnitFilter(event.target.value)}>
              <option value="">All units</option>
              {unitChoices.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unitLabel(unit.code, unit.title)}
                </option>
              ))}
            </SelectField>
          </div>

          {pageError && (
            <Alert tone="error" className="mb-4">
              {pageError}
            </Alert>
          )}

          {visible.length === 0 ? (
            <EmptyState title="No notes match">Try a different search word or unit.</EmptyState>
          ) : (
            <ul className="grid gap-4 lg:grid-cols-2">
              {visible.map((note) => {
                const unitId = note.unit_id ?? note.episodes?.unit_id ?? null
                const timestamp = note.video_timestamp_seconds
                return (
                  <li key={note.id} className="flex flex-col rounded-2xl border border-line bg-charcoal p-5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      {note.units && (
                        <span className="rounded-md bg-navy px-2 py-0.5 font-semibold text-electric">
                          {note.units.code}
                        </span>
                      )}
                      {note.episodes && <span>Episode {note.episodes.position}: {note.episodes.title}</span>}
                    </div>

                    <h3 className="mt-2 font-display text-lg font-bold leading-snug tracking-tight">
                      {note.title ?? 'Untitled note'}
                    </h3>

                    <div className="mt-3 max-h-60 overflow-y-auto">
                      <NoteContent text={note.content} />
                    </div>

                    {note.episode_id && unitId && (
                      <Link
                        to={`/app/units/${unitId}/learn/${note.episode_id}${timestamp !== null ? `?t=${timestamp}` : ''}`}
                        className="mt-4 inline-flex w-fit items-center gap-2 rounded-lg border border-electric/40 bg-electric/10 px-3 py-1.5 text-sm font-semibold text-electric hover:bg-electric/20"
                      >
                        <Icon name={timestamp !== null ? 'clock' : 'play'} className="size-4" />
                        {timestamp !== null ? `Watch from ${formatClock(timestamp)}` : 'Open episode'}
                      </Link>
                    )}

                    <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
                      <span className="mr-auto text-xs text-muted">Edited {timeAgo(note.updated_at)}</span>
                      <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => openEdit(note)}>
                        <Icon name="edit" className="size-4" />
                        Edit
                      </Button>
                      <ConfirmButton loading={deletingId === note.id} onConfirm={() => void remove(note.id)}>
                        Delete
                      </ConfirmButton>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {draft && (
        <Modal title={draft.id ? 'Edit note' : 'New note'} onClose={closeEditor}>
          <form onSubmit={(event) => void save(event)} noValidate className="space-y-4 p-5">
            {formError && <Alert tone="error">{formError}</Alert>}

            <TextField
              label="Title (optional)"
              value={draft.title}
              maxLength={120}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Unit"
                value={draft.unitId}
                error={errors.unit}
                onChange={(event) => setDraft({ ...draft, unitId: event.target.value, episodeId: '', timestamp: '' })}
              >
                <option value="">Choose a unit</option>
                {unitChoices.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unitLabel(unit.code, unit.title)}
                  </option>
                ))}
              </SelectField>

              <SelectField
                label="Episode (optional)"
                value={draft.episodeId}
                disabled={!draft.unitId}
                onChange={(event) =>
                  setDraft({ ...draft, episodeId: event.target.value, timestamp: event.target.value ? draft.timestamp : '' })
                }
              >
                <option value="">Whole unit</option>
                {episodeChoices.map((episode) => (
                  <option key={episode.id} value={episode.id}>
                    {episode.position}. {episode.title}
                  </option>
                ))}
              </SelectField>
            </div>

            <TextField
              label="Video time (optional)"
              placeholder="12:30"
              inputMode="numeric"
              value={draft.timestamp}
              disabled={!draft.episodeId}
              error={errors.timestamp}
              hint={draft.episodeId ? 'The note will link to this moment in the episode.' : 'Choose an episode to add a video time.'}
              onChange={(event) => setDraft({ ...draft, timestamp: event.target.value })}
            />

            <NoteEditor
              value={draft.content}
              error={errors.content}
              onChange={(content) => setDraft({ ...draft, content })}
            />

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={closeEditor}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Save note
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
