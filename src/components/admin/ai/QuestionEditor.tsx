import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { useAdminActions } from '../../../hooks/useAdminActions'
import { ensure } from '../../../lib/db'
import { DIFFICULTY_LABELS, QUESTION_TYPE_LABELS } from '../../../lib/aiExaminer'
import { supabase } from '../../../lib/supabase'
import type { AiDifficulty, AiQuestionRow, AiQuestionType, AiRubricPoint } from '../../../types/database'
import Modal from '../../Modal'
import { Alert, Button, SelectField, Spinner, TextAreaField, TextField } from '../../ui'

type Props = {
  unitId: string
  bankId: string
  question: AiQuestionRow | null
  /** Stems the new question can sit under. */
  stems: AiQuestionRow[]
  nextPosition: number
  onClose: () => void
  onSaved: () => void
}

type RubricRow = { point: string; marks: string }

const round = (n: number) => Math.round(n * 100) / 100

export default function QuestionEditor({ unitId, bankId, question, stems, nextPosition, onClose, onSaved }: Props) {
  const { user } = useAuth()
  const actions = useAdminActions()

  const [label, setLabel] = useState(question?.label ?? '')
  const [text, setText] = useState(question?.question_text ?? '')
  const [marks, setMarks] = useState(question ? String(question.marks) : '5')
  const [topic, setTopic] = useState(question?.topic ?? '')
  const [difficulty, setDifficulty] = useState<AiDifficulty>(question?.difficulty ?? 'MEDIUM')
  const [type, setType] = useState<AiQuestionType>(question?.question_type ?? 'SHORT_ANSWER')
  const [parentId, setParentId] = useState(question?.parent_question_id ?? '')
  const [modelAnswer, setModelAnswer] = useState('')
  const [notes, setNotes] = useState('')
  const [rubric, setRubric] = useState<RubricRow[]>([])
  const [keySource, setKeySource] = useState<'EXTRACTED' | 'AI_GENERATED' | 'MANUAL'>('MANUAL')
  const [hadKey, setHadKey] = useState(false)
  const [loadingKey, setLoadingKey] = useState(Boolean(question))
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!question) return
    const life = { alive: true }
    async function loadKey(id: string) {
      try {
        const { data: key, error } = await supabase
          .from('ai_question_answer_keys')
          .select('*')
          .eq('question_id', id)
          .maybeSingle()
        if (error) throw new Error(error.message)
        if (!key) return
        if (!life.alive) return
        setHadKey(true)
        setKeySource(key.source)
        setModelAnswer(key.model_answer ?? '')
        setNotes(key.marking_notes ?? '')
        setRubric(key.marking_rubric.map((row) => ({ point: row.point, marks: String(row.marks) })))
      } catch {
        /* the guide stays empty; saving it again recreates it */
      } finally {
        if (life.alive) setLoadingKey(false)
      }
    }
    void loadKey(question.id)
    return () => {
      life.alive = false
    }
  }, [question])

  const numericMarks = Number(marks)
  const rubricTotal = round(rubric.reduce((sum, row) => sum + (Number(row.marks) || 0), 0))
  const rubricMismatch = rubric.length > 0 && Number.isFinite(numericMarks) && rubricTotal !== round(numericMarks)

  async function save(event: FormEvent) {
    event.preventDefault()
    const found: Record<string, string> = {}
    if (!text.trim()) found.text = 'Enter the question text.'
    if (!Number.isFinite(numericMarks) || numericMarks < 0 || numericMarks > 100) found.marks = 'Enter marks from 0 to 100.'
    if (rubric.some((row) => !row.point.trim())) found.rubric = 'Every marking point needs some text.'
    if (rubric.some((row) => !Number.isFinite(Number(row.marks)) || Number(row.marks) < 0)) {
      found.rubric = 'Marking point marks must be 0 or more.'
    }
    setErrors(found)
    if (Object.keys(found).length > 0) return

    const rubricRows: AiRubricPoint[] = rubric.map((row) => ({ point: row.point.trim(), marks: round(Number(row.marks)) }))
    const hasKey = modelAnswer.trim() !== '' || rubricRows.length > 0

    const saved = await actions.run(
      async () => {
        const fields = {
          label: label.trim() || null,
          question_text: text.trim(),
          marks: round(numericMarks),
          topic: topic.trim() || null,
          difficulty,
          question_type: type,
        }
        let id = question?.id ?? ''
        if (question) {
          // An edited question goes back to review so the changes are checked before students see it.
          ensure(
            await supabase
              .from('ai_questions')
              .update({ ...fields, parent_question_id: parentId || null, status: 'DRAFT' })
              .eq('id', question.id),
          )
        } else {
          const result = await supabase
            .from('ai_questions')
            .insert({
              ...fields,
              unit_id: unitId,
              bank_id: bankId,
              parent_question_id: parentId || null,
              source: 'MANUAL',
              created_by: user?.id ?? null,
              position: nextPosition,
            })
            .select('id')
            .single()
          if (result.error) throw new Error(result.error.message)
          id = result.data.id
        }

        if (hasKey) {
          ensure(
            await supabase.from('ai_question_answer_keys').upsert(
              {
                question_id: id,
                unit_id: unitId,
                model_answer: modelAnswer.trim() || null,
                marking_rubric: rubricRows,
                marking_notes: notes.trim() || null,
                source: hadKey ? keySource : 'MANUAL',
              },
              { onConflict: 'question_id' },
            ),
          )
        } else if (hadKey) {
          ensure(await supabase.from('ai_question_answer_keys').delete().eq('question_id', id))
        }
        return id
      },
      (id) => ({
        action: question ? 'ai_question_edited' : 'ai_question_created',
        entityType: 'ai_question',
        entityId: id,
        details: { unit_id: unitId, bank_id: bankId },
      }),
    )
    if (saved) onSaved()
  }

  return (
    <Modal title={question ? 'Edit question' : 'Add a question'} onClose={onClose} size="xl">
      <form onSubmit={save} className="space-y-5" noValidate>
        {question?.status === 'APPROVED' && (
          <Alert tone="info">Saving changes sends this question back to review. Approve it again when you are happy with it.</Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
          <TextField label="Number" value={label} maxLength={20} placeholder="2(a)" onChange={(e) => setLabel(e.target.value)} />
          <SelectField label="Part of" value={parentId} onChange={(e) => setParentId(e.target.value)}>
            <option value="">A question on its own</option>
            {stems
              .filter((stem) => stem.id !== question?.id)
              .map((stem) => (
                <option key={stem.id} value={stem.id}>
                  Sub-question of {stem.label ?? 'question'}: {stem.question_text.slice(0, 50)}
                </option>
              ))}
          </SelectField>
        </div>
        <TextAreaField
          label="Question"
          value={text}
          maxLength={8000}
          error={errors.text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-4">
          <TextField label="Marks" inputMode="decimal" value={marks} error={errors.marks} onChange={(e) => setMarks(e.target.value)} />
          <TextField label="Topic" value={topic} maxLength={200} onChange={(e) => setTopic(e.target.value)} className="sm:col-span-1" />
          <SelectField label="Difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value as AiDifficulty)}>
            {(Object.keys(DIFFICULTY_LABELS) as AiDifficulty[]).map((key) => (
              <option key={key} value={key}>
                {DIFFICULTY_LABELS[key]}
              </option>
            ))}
          </SelectField>
          <SelectField label="Type" value={type} onChange={(e) => setType(e.target.value as AiQuestionType)}>
            {(Object.keys(QUESTION_TYPE_LABELS) as AiQuestionType[]).map((key) => (
              <option key={key} value={key}>
                {QUESTION_TYPE_LABELS[key]}
              </option>
            ))}
          </SelectField>
        </div>

        <fieldset className="space-y-4 rounded-2xl border border-line p-5">
          <legend className="px-2 text-sm font-semibold">Marking guide (students never see this)</legend>
          {loadingKey ? (
            <div className="flex items-center gap-2 text-sm text-muted">
              <Spinner className="size-4" /> Loading the marking guide
            </div>
          ) : (
            <>
              <TextAreaField label="Model answer" value={modelAnswer} maxLength={20000} onChange={(e) => setModelAnswer(e.target.value)} />
              <div>
                <p className="mb-2 text-sm font-medium">Marking points</p>
                <div className="space-y-2">
                  {rubric.map((row, index) => (
                    <div key={index} className="flex gap-2">
                      <input
                        aria-label={`Marking point ${index + 1}`}
                        value={row.point}
                        maxLength={500}
                        onChange={(e) => setRubric(rubric.map((r, i) => (i === index ? { ...r, point: e.target.value } : r)))}
                        className="min-w-0 flex-1 rounded-xl border border-line bg-navy px-3 py-2 text-sm focus:border-electric focus:outline-none"
                      />
                      <input
                        aria-label={`Marks for point ${index + 1}`}
                        value={row.marks}
                        inputMode="decimal"
                        onChange={(e) => setRubric(rubric.map((r, i) => (i === index ? { ...r, marks: e.target.value } : r)))}
                        className="w-20 rounded-xl border border-line bg-navy px-3 py-2 text-sm focus:border-electric focus:outline-none"
                      />
                      <Button variant="ghost" onClick={() => setRubric(rubric.filter((_, i) => i !== index))} aria-label={`Remove point ${index + 1}`}>
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>
                {errors.rubric && <p className="mt-2 text-sm text-danger">{errors.rubric}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <Button variant="secondary" onClick={() => setRubric([...rubric, { point: '', marks: '1' }])}>
                    Add marking point
                  </Button>
                  {rubric.length > 0 && <span className="text-sm text-muted">Points add up to {rubricTotal} marks</span>}
                </div>
                {rubricMismatch && (
                  <Alert tone="info" className="mt-3">
                    The marking points add up to {rubricTotal}, but the question is worth {round(numericMarks)}. Check them before approving.
                  </Alert>
                )}
              </div>
              <TextAreaField label="Notes on partial credit" value={notes} maxLength={4000} onChange={(e) => setNotes(e.target.value)} />
            </>
          )}
        </fieldset>

        {actions.error && <Alert tone="error">{actions.error}</Alert>}
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={actions.busy} disabled={loadingKey}>
            Save question
          </Button>
        </div>
      </form>
    </Modal>
  )
}
