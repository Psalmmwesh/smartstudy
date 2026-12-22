import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { useAdminActions } from '../../../hooks/useAdminActions'
import { useAsyncData } from '../../../hooks/useAsyncData'
import { ensure, unwrap } from '../../../lib/db'
import { fromLocalInput, toLocalInput } from '../../../lib/aiExaminer'
import { supabase } from '../../../lib/supabase'
import type { AiExaminationRow, AiResultsRelease } from '../../../types/database'
import Modal from '../../Modal'
import { Alert, Button, ErrorPanel, SelectField, Skeleton, TextAreaField, TextField, Toggle } from '../../ui'

type Props = {
  unitId: string
  bankId: string
  exam: AiExaminationRow | null
  onClose: () => void
  onSaved: () => void
}

const round = (n: number) => Math.round(n * 100) / 100

/** Creates or edits a DRAFT exam and picks its questions. Publishing happens from the exam list. */
export default function ExamEditor({ unitId, bankId, exam, onClose, onSaved }: Props) {
  const { user } = useAuth()
  const actions = useAdminActions()

  const pool = useAsyncData(async () => {
    const [questions, chosen] = await Promise.all([
      supabase.from('ai_questions').select('*').eq('bank_id', bankId).eq('status', 'APPROVED').order('position').then(unwrap),
      exam ? supabase.from('ai_examination_questions').select('question_id').eq('exam_id', exam.id).then(unwrap) : Promise.resolve([]),
    ])
    return { questions, chosen: chosen.map((row) => row.question_id) }
  }, [bankId, exam?.id])

  const [title, setTitle] = useState(exam?.title ?? '')
  const [instructions, setInstructions] = useState(exam?.instructions ?? '')
  const [duration, setDuration] = useState(exam ? String(exam.duration_minutes) : '60')
  const [opensAt, setOpensAt] = useState(toLocalInput(exam?.opens_at ?? null))
  const [closesAt, setClosesAt] = useState(toLocalInput(exam?.closes_at ?? null))
  const [maxAttempts, setMaxAttempts] = useState(exam ? String(exam.max_attempts) : '1')
  const [release, setRelease] = useState<AiResultsRelease>(exam?.results_release ?? 'IMMEDIATE')
  const [shuffle, setShuffle] = useState(exam?.shuffle_questions ?? false)
  const [selected, setSelected] = useState<Set<string> | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (pool.data && selected === null) setSelected(new Set(pool.data.chosen))
  }, [pool.data, selected])

  const questions = pool.data?.questions ?? []
  const parentIds = new Set(questions.map((q) => q.parent_question_id).filter((id): id is string => id !== null))
  // Stems that only introduce sub-questions are shown to students with their parts, not scored on their own.
  const leaves = questions.filter((q) => !parentIds.has(q.id))
  const stemById = new Map(questions.map((q) => [q.id, q]))
  const chosen = selected ?? new Set<string>()
  const total = round(leaves.filter((q) => chosen.has(q.id)).reduce((sum, q) => sum + q.marks, 0))

  function toggle(id: string) {
    const next = new Set(chosen)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    const found: Record<string, string> = {}
    const minutes = Number(duration)
    const attempts = Number(maxAttempts)
    if (!title.trim()) found.title = 'Enter a title.'
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 360) found.duration = 'Enter 5 to 360 minutes.'
    if (!Number.isInteger(attempts) || attempts < 1 || attempts > 10) found.attempts = 'Enter 1 to 10 attempts.'
    const opens = fromLocalInput(opensAt)
    const closes = fromLocalInput(closesAt)
    if (opens && closes && new Date(closes) <= new Date(opens)) found.closes = 'The closing time must be after the opening time.'
    setErrors(found)
    if (Object.keys(found).length > 0) return

    const fields = {
      title: title.trim(),
      instructions: instructions.trim() || null,
      duration_minutes: minutes,
      max_attempts: attempts,
      opens_at: opens,
      closes_at: closes,
      results_release: release,
      shuffle_questions: shuffle,
    }

    const savedId = await actions.run(
      async () => {
        let examId = exam?.id ?? ''
        if (exam) {
          ensure(await supabase.from('ai_examinations').update(fields).eq('id', exam.id))
        } else {
          const result = await supabase
            .from('ai_examinations')
            .insert({ ...fields, unit_id: unitId, bank_id: bankId, created_by: user?.id ?? null })
            .select('id')
            .single()
          if (result.error) throw new Error(result.error.message)
          examId = result.data.id
        }

        const before = new Set(pool.data?.chosen ?? [])
        const removed = [...before].filter((id) => !chosen.has(id))
        const added = leaves.filter((q) => chosen.has(q.id) && !before.has(q.id))
        if (removed.length > 0) {
          ensure(await supabase.from('ai_examination_questions').delete().eq('exam_id', examId).in('question_id', removed))
        }
        if (added.length > 0) {
          const inserted = await supabase.from('ai_examination_questions').insert(
            added.map((q) => ({ unit_id: unitId, exam_id: examId, question_id: q.id, position: q.position, marks: q.marks })),
          )
          if (inserted.error) throw new Error(inserted.error.message)
        }
        return examId
      },
      (id) => ({
        action: exam ? 'ai_exam_edited' : 'ai_exam_created',
        entityType: 'ai_examination',
        entityId: id,
        details: { unit_id: unitId, bank_id: bankId, questions: chosen.size },
      }),
    )
    if (savedId) onSaved()
  }

  return (
    <Modal title={exam ? 'Edit exam' : 'New timed exam'} onClose={onClose} size="xl">
      <form onSubmit={save} className="space-y-5" noValidate>
        <TextField label="Title" value={title} maxLength={200} error={errors.title} onChange={(e) => setTitle(e.target.value)} />
        <TextAreaField label="Instructions for students" value={instructions} maxLength={4000} onChange={(e) => setInstructions(e.target.value)} />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Time allowed (minutes)" inputMode="numeric" value={duration} error={errors.duration} onChange={(e) => setDuration(e.target.value)} />
          <TextField label="Opens" type="datetime-local" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} hint="Leave empty to open when published." />
          <TextField label="Closes" type="datetime-local" value={closesAt} error={errors.closes} onChange={(e) => setClosesAt(e.target.value)} hint="Required to publish. No one can start after this." />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Attempts allowed" inputMode="numeric" value={maxAttempts} error={errors.attempts} onChange={(e) => setMaxAttempts(e.target.value)} />
          <SelectField label="Show results" value={release} onChange={(e) => setRelease(e.target.value as AiResultsRelease)}>
            <option value="IMMEDIATE">As soon as marking finishes</option>
            <option value="AFTER_CLOSE">After the exam closes</option>
            <option value="MANUAL">When I release them</option>
          </SelectField>
        </div>
        <Toggle label="Shuffle question order" checked={shuffle} onChange={setShuffle} />

        <fieldset className="rounded-2xl border border-line p-5">
          <legend className="px-2 text-sm font-semibold">Questions ({total} marks)</legend>
          {pool.loading || selected === null ? (
            <Skeleton className="h-24 w-full" />
          ) : pool.error ? (
            <ErrorPanel message={pool.error} onRetry={pool.reload} />
          ) : leaves.length === 0 ? (
            <p className="text-sm text-muted">Approve some questions first. Only approved questions can go in an exam.</p>
          ) : (
            <>
              <div className="mb-3 flex gap-3">
                <Button variant="secondary" onClick={() => setSelected(new Set(leaves.map((q) => q.id)))}>
                  Select all
                </Button>
                <Button variant="ghost" onClick={() => setSelected(new Set())}>
                  Clear
                </Button>
              </div>
              <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {leaves.map((q) => {
                  const stem = q.parent_question_id ? stemById.get(q.parent_question_id) : undefined
                  return (
                    <li key={q.id}>
                      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-sm hover:bg-raised">
                        <input type="checkbox" className="mt-1" checked={chosen.has(q.id)} onChange={() => toggle(q.id)} />
                        <span className="min-w-0">
                          <span className="font-semibold">{q.label ?? 'Question'}</span> {'\u00b7'} {q.marks} marks
                          {stem && <span className="block text-muted">Part of {stem.label ?? 'a question'}: {stem.question_text.slice(0, 80)}</span>}
                          <span className="block">{q.question_text.slice(0, 160)}</span>
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </fieldset>

        {actions.error && <Alert tone="error">{actions.error}</Alert>}
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={actions.busy} disabled={selected === null}>
            Save draft
          </Button>
        </div>
      </form>
    </Modal>
  )
}
