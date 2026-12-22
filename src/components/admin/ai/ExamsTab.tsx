import { useState } from 'react'
import { useAdminActions } from '../../../hooks/useAdminActions'
import { useAsyncData } from '../../../hooks/useAsyncData'
import { ensure, unwrap } from '../../../lib/db'
import { EXAM_STATUS_LABELS, ensureOk, useQuietAction } from '../../../lib/aiExaminer'
import { supabase } from '../../../lib/supabase'
import type { AiExaminationRow } from '../../../types/database'
import { Alert, Badge, Button, ConfirmButton, EmptyState, ErrorPanel, Skeleton } from '../../ui'
import ExamEditor from './ExamEditor'

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

const TONE = { DRAFT: 'warning', PUBLISHED: 'success', CLOSED: 'neutral' } as const

export default function ExamsTab({ unitId, bankId }: { unitId: string; bankId: string }) {
  const { data, error, loading, reload } = useAsyncData(
    async () => unwrap(await supabase.from('ai_examinations').select('*').eq('bank_id', bankId).order('created_at', { ascending: false })),
    [bankId],
  )
  const status = useQuietAction()
  const actions = useAdminActions()
  const [editing, setEditing] = useState<AiExaminationRow | 'new' | null>(null)

  async function setExamStatus(exam: AiExaminationRow, next: 'PUBLISHED' | 'CLOSED') {
    const done = await status.run(async () => {
      ensureOk(await supabase.from('ai_examinations').update({ status: next }).eq('id', exam.id))
      return true
    })
    if (done) reload()
  }

  async function remove(exam: AiExaminationRow) {
    const done = await actions.run(
      async () => {
        ensure(await supabase.from('ai_examinations').delete().eq('id', exam.id))
        return exam.id
      },
      (id) => ({ action: 'ai_exam_deleted', entityType: 'ai_examination', entityId: id, details: { unit_id: unitId, title: exam.title } }),
    )
    if (done) reload()
  }

  if (loading) return <Skeleton className="h-48 w-full" />
  if (error) return <ErrorPanel message={error} onRetry={reload} />
  const exams = data ?? []

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing('new')}>New timed exam</Button>
      </div>
      {(status.error || actions.error) && <Alert tone="error">{status.error ?? actions.error}</Alert>}

      {exams.length === 0 ? (
        <EmptyState title="No exams yet">Build a timed practice exam from your approved questions.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {exams.map((exam) => (
            <li key={exam.id} className="rounded-2xl border border-line bg-charcoal p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-lg font-bold">{exam.title}</span>
                <Badge tone={TONE[exam.status]}>{EXAM_STATUS_LABELS[exam.status]}</Badge>
                <Badge tone="info">{exam.duration_minutes} min</Badge>
                {exam.status !== 'DRAFT' && <Badge tone="info">{exam.total_marks} marks</Badge>}
                <Badge>{exam.max_attempts === 1 ? '1 attempt' : `${exam.max_attempts} attempts`}</Badge>
              </div>
              <p className="mt-2 text-sm text-muted">
                {exam.opens_at ? `Opens ${when(exam.opens_at)}. ` : ''}
                {exam.closes_at ? `Closes ${when(exam.closes_at)}.` : 'No closing time set yet.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {exam.status === 'DRAFT' && (
                  <>
                    <Button variant="secondary" onClick={() => setEditing(exam)}>
                      Edit
                    </Button>
                    <Button loading={status.busy} onClick={() => setExamStatus(exam, 'PUBLISHED')}>
                      Publish
                    </Button>
                    <ConfirmButton loading={actions.busy} onConfirm={() => remove(exam)}>
                      Delete
                    </ConfirmButton>
                  </>
                )}
                {exam.status === 'PUBLISHED' && (
                  <ConfirmButton confirmLabel="Confirm close" loading={status.busy} onConfirm={() => setExamStatus(exam, 'CLOSED')}>
                    Close exam
                  </ConfirmButton>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <ExamEditor
          unitId={unitId}
          bankId={bankId}
          exam={editing === 'new' ? null : editing}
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
