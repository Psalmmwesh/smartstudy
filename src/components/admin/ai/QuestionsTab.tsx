import { useState } from 'react'
import { useAdminActions } from '../../../hooks/useAdminActions'
import { useAsyncData } from '../../../hooks/useAsyncData'
import { ensure, unwrap } from '../../../lib/db'
import {
  DIFFICULTY_LABELS,
  QUESTION_STATUS_LABELS,
  SOURCE_LABELS,
  ensureOk,
  useQuietAction,
} from '../../../lib/aiExaminer'
import { supabase } from '../../../lib/supabase'
import type { AiQuestionRow, AiQuestionStatus } from '../../../types/database'
import { Alert, Badge, Button, ConfirmButton, EmptyState, ErrorPanel, SelectField, Skeleton } from '../../ui'
import QuestionEditor from './QuestionEditor'

const STATUS_TONE = { DRAFT: 'warning', APPROVED: 'success', REJECTED: 'neutral' } as const

type Row = { question: AiQuestionRow; depth: number }

/** Parents first, each followed by its sub-questions. */
function arrange(questions: AiQuestionRow[]): Row[] {
  const byParent = new Map<string | null, AiQuestionRow[]>()
  for (const q of questions) {
    const list = byParent.get(q.parent_question_id) ?? []
    list.push(q)
    byParent.set(q.parent_question_id, list)
  }
  const ids = new Set(questions.map((q) => q.id))
  const rows: Row[] = []
  const roots = questions.filter((q) => q.parent_question_id === null || !ids.has(q.parent_question_id))
  for (const root of roots) {
    rows.push({ question: root, depth: 0 })
    for (const child of byParent.get(root.id) ?? []) rows.push({ question: child, depth: 1 })
  }
  return rows
}

export default function QuestionsTab({ unitId, bankId, version }: { unitId: string; bankId: string; version: number }) {
  const { data, error, loading, reload } = useAsyncData(
    async () =>
      unwrap(
        await supabase.from('ai_questions').select('*').eq('bank_id', bankId).order('position').order('created_at'),
      ),
    [bankId, version],
  )
  const review = useQuietAction()
  const actions = useAdminActions()
  const [filter, setFilter] = useState<'' | AiQuestionStatus>('')
  const [editing, setEditing] = useState<AiQuestionRow | 'new' | null>(null)

  const all = data ?? []
  const childParents = new Set(all.map((q) => q.parent_question_id).filter((id): id is string => id !== null))
  const rows = arrange(all).filter(({ question }) => !filter || question.status === filter)
  const counts = {
    DRAFT: all.filter((q) => q.status === 'DRAFT').length,
    APPROVED: all.filter((q) => q.status === 'APPROVED').length,
    REJECTED: all.filter((q) => q.status === 'REJECTED').length,
  }
  const nextPosition = (all.reduce((max, q) => Math.max(max, q.position), 0) || 0) + 10

  async function setStatus(question: AiQuestionRow, status: AiQuestionStatus) {
    const done = await review.run(async () => {
      ensureOk(await supabase.from('ai_questions').update({ status }).eq('id', question.id))
      return true
    })
    if (done) reload()
  }

  async function remove(question: AiQuestionRow) {
    const done = await actions.run(
      async () => {
        ensure(await supabase.from('ai_questions').delete().eq('id', question.id))
        return question.id
      },
      (id) => ({ action: 'ai_question_deleted', entityType: 'ai_question', entityId: id, details: { unit_id: unitId, bank_id: bankId } }),
    )
    if (done) reload()
  }

  if (loading) return <Skeleton className="h-48 w-full" />
  if (error) return <ErrorPanel message={error} onRetry={reload} />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge tone="warning">{counts.DRAFT} to review</Badge>
          <Badge tone="success">{counts.APPROVED} approved</Badge>
          <Badge>{counts.REJECTED} rejected</Badge>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <SelectField label="Show" value={filter} onChange={(e) => setFilter(e.target.value as '' | AiQuestionStatus)}>
            <option value="">All questions</option>
            <option value="DRAFT">Needs review</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </SelectField>
          <Button onClick={() => setEditing('new')}>Add a question</Button>
        </div>
      </div>

      {(review.error || actions.error) && <Alert tone="error">{review.error ?? actions.error}</Alert>}

      {rows.length === 0 ? (
        <EmptyState title={all.length === 0 ? 'No questions in this bank yet' : 'No questions match this filter'}>
          {all.length === 0 && 'Extract questions from a past paper, generate practice questions, or add one by hand.'}
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {rows.map(({ question, depth }) => {
            const isStem = childParents.has(question.id)
            return (
              <li
                key={question.id}
                className={`rounded-2xl border border-line bg-charcoal p-4 ${depth > 0 ? 'ml-6 sm:ml-10' : ''}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-lg font-bold">{question.label ?? 'Question'}</span>
                  <Badge tone={STATUS_TONE[question.status]}>{QUESTION_STATUS_LABELS[question.status]}</Badge>
                  <Badge>{SOURCE_LABELS[question.source]}</Badge>
                  <Badge>{DIFFICULTY_LABELS[question.difficulty]}</Badge>
                  {isStem ? <Badge tone="info">Introduces sub-questions</Badge> : <Badge tone="info">{question.marks} marks</Badge>}
                  {question.topic && <span className="text-sm text-muted">{question.topic}</span>}
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{question.question_text}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => setEditing(question)}>
                    Edit
                  </Button>
                  {question.status !== 'APPROVED' && (
                    <Button loading={review.busy} onClick={() => setStatus(question, 'APPROVED')}>
                      Approve
                    </Button>
                  )}
                  {question.status !== 'REJECTED' && (
                    <Button variant="ghost" disabled={review.busy} onClick={() => setStatus(question, 'REJECTED')}>
                      Reject
                    </Button>
                  )}
                  <ConfirmButton loading={actions.busy} onConfirm={() => remove(question)}>
                    Delete
                  </ConfirmButton>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {editing && (
        <QuestionEditor
          unitId={unitId}
          bankId={bankId}
          question={editing === 'new' ? null : editing}
          stems={all.filter((q) => q.parent_question_id === null)}
          nextPosition={nextPosition}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
          }}
        />
      )}
    </div>
  )
}
