import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { useAsyncData } from '../../../hooks/useAsyncData'
import { ATTEMPT_STATUS_LABELS, isMarkingStatus, percentOf, requestMarking } from '../../../lib/aiExam'
import { EXAM_STATUS_LABELS, ensureOk, useQuietAction } from '../../../lib/aiExaminer'
import { unwrap } from '../../../lib/db'
import { supabase } from '../../../lib/supabase'
import type { AiAttemptStatus, AiRubricPoint } from '../../../types/database'
import { Alert, Badge, Button, ConfirmButton, EmptyState, ErrorPanel, SelectField, Skeleton, TextAreaField, TextField } from '../../ui'

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const STATUS_TONE: Record<AiAttemptStatus, 'neutral' | 'success' | 'info' | 'warning'> = {
  IN_PROGRESS: 'info',
  SUBMITTED: 'neutral',
  MARKING: 'info',
  MARKED: 'success',
  REVIEWED: 'success',
  MARKING_FAILED: 'warning',
}

type ReviewCardProps = {
  item: {
    resultId: string
    student: string
    label: string
    questionText: string
    answer: string
    max: number
    aiScore: number
    confidence: number | null
    feedback: string
    missing: string[]
    injection: boolean
    rubric: AiRubricPoint[]
    modelAnswer: string | null
  }
  reviewerId: string
  unitId: string
  onDone: () => void
}

function ReviewCard({ item, reviewerId, unitId, onDone }: ReviewCardProps) {
  const [score, setScore] = useState(String(item.aiScore))
  const [reason, setReason] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const action = useQuietAction()

  async function submit(newScore: number, why: string) {
    const done = await action.run(async () => {
      ensureOk(
        await supabase.from('ai_review_overrides').insert({
          unit_id: unitId,
          result_id: item.resultId,
          reviewer_id: reviewerId,
          new_score: newScore,
          reason: why,
        }),
      )
      return true
    })
    if (done) onDone()
  }

  function save() {
    const value = Number(score)
    if (!Number.isFinite(value) || value < 0 || value > item.max) return setFormError(`Enter a score from 0 to ${item.max}.`)
    if (reason.trim().length < 3) return setFormError('Write a short reason for the score.')
    setFormError(null)
    void submit(Math.round(value * 100) / 100, reason.trim())
  }

  return (
    <li className="rounded-2xl border border-line bg-charcoal p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{item.student}</span>
        <span className="text-sm text-muted">{item.label}</span>
        <Badge tone="info">AI score {item.aiScore} / {item.max}</Badge>
        {item.confidence !== null && <Badge>Confidence {Math.round(item.confidence * 100)}%</Badge>}
        {item.injection && <Badge tone="warning">Possible instructions in the answer</Badge>}
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm">{item.questionText}</p>
      <h4 className="mt-4 text-sm font-semibold">Student answer</h4>
      <p className="mt-1 max-h-60 overflow-y-auto whitespace-pre-wrap rounded-xl bg-navy p-3 text-sm">{item.answer || 'No answer given.'}</p>
      <h4 className="mt-4 text-sm font-semibold">AI feedback</h4>
      <p className="mt-1 whitespace-pre-wrap text-sm">{item.feedback}</p>
      {item.missing.length > 0 && <p className="mt-1 text-sm text-muted">Missing: {item.missing.join(', ')}</p>}
      <details className="mt-3 rounded-xl border border-line p-3">
        <summary className="cursor-pointer text-sm font-semibold">Marking guide used</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          {item.rubric.map((r, i) => <li key={i}>{r.point} ({r.marks})</li>)}
        </ul>
        {item.modelAnswer && <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{item.modelAnswer}</p>}
      </details>

      <div className="mt-4 grid gap-4 sm:grid-cols-[8rem_1fr]">
        <TextField label={`Score (max ${item.max})`} inputMode="decimal" value={score} onChange={(e) => setScore(e.target.value)} />
        <TextAreaField label="Reason" value={reason} maxLength={2000} onChange={(e) => setReason(e.target.value)} />
      </div>
      {(formError || action.error) && <Alert tone="error" className="mt-3">{formError ?? action.error}</Alert>}
      <div className="mt-3 flex flex-wrap gap-3">
        <Button loading={action.busy} onClick={save}>Save score</Button>
        <Button variant="secondary" disabled={action.busy} onClick={() => void submit(item.aiScore, 'Confirmed the AI score after review.')}>
          Accept AI score
        </Button>
      </div>
    </li>
  )
}

export default function ReviewsTab({ unitId, bankId }: { unitId: string; bankId: string }) {
  const { user } = useAuth()
  const exams = useAsyncData(
    async () =>
      unwrap(
        await supabase.from('ai_examinations').select('*').eq('bank_id', bankId).neq('status', 'DRAFT').order('created_at', { ascending: false }),
      ),
    [bankId],
  )
  const [examId, setExamId] = useState('')
  const exam = (exams.data ?? []).find((e) => e.id === examId) ?? (exams.data ?? [])[0] ?? null

  const detail = useAsyncData(async () => {
    if (!exam) return null
    const attempts = unwrap(await supabase.from('ai_exam_attempts').select('*').eq('exam_id', exam.id).order('started_at', { ascending: false }))
    const attemptIds = attempts.map((a) => a.id)
    const userIds = [...new Set(attempts.map((a) => a.user_id))]
    const profiles = userIds.length > 0 ? unwrap(await supabase.from('profiles').select('id, full_name, email').in('id', userIds)) : []
    const results = attemptIds.length > 0
      ? unwrap(await supabase.from('ai_marking_results').select('*').in('attempt_id', attemptIds).eq('review_status', 'NEEDS_REVIEW'))
      : []
    const answerIds = results.map((r) => r.attempt_answer_id)
    const questionIds = [...new Set(results.map((r) => r.question_id))]
    const [answers, questions, audit] = await Promise.all([
      answerIds.length > 0 ? supabase.from('ai_attempt_answers').select('id, answer_text').in('id', answerIds).then(unwrap) : [],
      questionIds.length > 0 ? supabase.from('ai_questions').select('id, label, question_text').in('id', questionIds).then(unwrap) : [],
      results.length > 0 ? supabase.from('ai_marking_audit').select('*').in('result_id', results.map((r) => r.id)).then(unwrap) : [],
    ])
    return { attempts, profiles, results, answers, questions, audit }
  }, [exam?.id])

  const marker = useQuietAction()
  const release = useQuietAction()
  const [notice, setNotice] = useState<string | null>(null)
  const [busyId, setBusyId] = useState('')

  const attempts = detail.data?.attempts ?? []
  const anyMarking = attempts.some((a) => isMarkingStatus(a.status))
  const { reload: reloadDetail } = detail
  useEffect(() => {
    if (!anyMarking) return
    const timer = window.setInterval(reloadDetail, 4000)
    return () => window.clearInterval(timer)
  }, [anyMarking, reloadDetail])

  const names = useMemo(
    () => new Map((detail.data?.profiles ?? []).map((p) => [p.id, p.full_name || p.email || 'Student'])),
    [detail.data?.profiles],
  )

  const queue = useMemo(() => {
    const d = detail.data
    if (!d) return []
    const answerById = new Map(d.answers.map((a) => [a.id, a.answer_text]))
    const questionById = new Map(d.questions.map((q) => [q.id, q]))
    const auditById = new Map(d.audit.map((a) => [a.result_id, a]))
    const attemptById = new Map(d.attempts.map((a) => [a.id, a]))
    return d.results.map((r) => {
      const q = questionById.get(r.question_id)
      const a = auditById.get(r.id)
      const attempt = attemptById.get(r.attempt_id)
      return {
        resultId: r.id,
        student: attempt ? names.get(attempt.user_id) ?? 'Student' : 'Student',
        label: q?.label ? `Question ${q.label}` : 'Question',
        questionText: q?.question_text ?? '',
        answer: answerById.get(r.attempt_answer_id) ?? '',
        max: Number(r.max_score),
        aiScore: Number(r.ai_score),
        confidence: r.confidence,
        feedback: r.feedback ?? '',
        missing: r.missing_points,
        injection: a?.injection_flagged ?? false,
        rubric: (Array.isArray(a?.rubric_snapshot) ? a?.rubric_snapshot : []) as AiRubricPoint[],
        modelAnswer: a?.model_answer_snapshot ?? null,
      }
    })
  }, [detail.data, names])

  async function mark(attemptId: string) {
    setBusyId(attemptId)
    const done = await marker.run(async () => {
      await requestMarking(attemptId)
      return true
    })
    setBusyId('')
    if (done) reloadDetail()
  }

  async function releaseResults() {
    if (!exam) return
    const count = await release.run(async () => {
      const { data, error } = await supabase.rpc('release_exam_results', { p_exam_id: exam.id })
      if (error) throw new Error(error.message)
      return data
    })
    if (count !== null) {
      setNotice(count === 0 ? 'No marked results were waiting to be released.' : `Released results for ${count} ${count === 1 ? 'attempt' : 'attempts'}.`)
      reloadDetail()
    }
  }

  if (exams.loading && !exams.data) return <Skeleton className="h-48 w-full" />
  if (exams.error) return <ErrorPanel message={exams.error} onRetry={exams.reload} />
  if (!exam) return <EmptyState title="No published exams yet">Attempts and reviews appear here once an exam is published.</EmptyState>

  const waiting = attempts.filter((a) => (a.status === 'MARKED' || a.status === 'REVIEWED') && a.results_released_at === null).length

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SelectField label="Exam" value={exam.id} onChange={(e) => { setExamId(e.target.value); setNotice(null) }}>
          {(exams.data ?? []).map((e) => (
            <option key={e.id} value={e.id}>{e.title} ({EXAM_STATUS_LABELS[e.status]})</option>
          ))}
        </SelectField>
        <ConfirmButton confirmLabel="Confirm release" loading={release.busy} onConfirm={() => void releaseResults()} disabled={waiting === 0}>
          {waiting === 0 ? 'No results to release' : `Release results (${waiting})`}
        </ConfirmButton>
      </div>
      {(notice || release.error || marker.error) && <Alert tone={notice ? 'info' : 'error'}>{notice ?? release.error ?? marker.error}</Alert>}
      {detail.error && <ErrorPanel message={detail.error} onRetry={reloadDetail} />}

      <section aria-label="Answers to review" className="space-y-4">
        <h2 className="font-display text-xl font-bold">Answers to review ({queue.length})</h2>
        {detail.loading && !detail.data ? (
          <Skeleton className="h-32 w-full" />
        ) : queue.length === 0 ? (
          <EmptyState title="Nothing needs review">Answers the AI is unsure about, or that look like they contain instructions, are listed here.</EmptyState>
        ) : (
          <ul className="space-y-4">
            {queue.map((item) => (
              <ReviewCard key={item.resultId} item={item} reviewerId={user?.id ?? ''} unitId={unitId} onDone={reloadDetail} />
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Attempts" className="space-y-3">
        <h2 className="font-display text-xl font-bold">Attempts ({attempts.length})</h2>
        {attempts.length === 0 ? (
          <EmptyState title="No attempts yet">Students who start this exam appear here.</EmptyState>
        ) : (
          <ul className="space-y-2">
            {attempts.map((a) => {
              const overdue = a.status === 'IN_PROGRESS' && Date.now() > new Date(a.deadline_at).getTime() + 15_000
              const canMark = a.status === 'SUBMITTED' || a.status === 'MARKING_FAILED' || overdue
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-charcoal p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{names.get(a.user_id) ?? 'Student'}</p>
                    <p className="text-sm text-muted">Attempt {a.attempt_no} {'\u00b7'} started {when(a.started_at)}{a.submitted_overdue ? ' \u00b7 submitted late' : ''}</p>
                  </div>
                  <Badge tone={STATUS_TONE[a.status]}>{overdue ? 'Time is up' : ATTEMPT_STATUS_LABELS[a.status]}</Badge>
                  {a.score !== null && <Badge tone="info">{a.score}/{a.total_marks} ({percentOf(a.score, a.total_marks)}%)</Badge>}
                  {(a.status === 'MARKED' || a.status === 'REVIEWED') && <Badge tone={a.results_released_at ? 'success' : 'neutral'}>{a.results_released_at ? 'Released' : 'Not released'}</Badge>}
                  {canMark && (
                    <Button variant="secondary" loading={busyId === a.id && marker.busy} onClick={() => void mark(a.id)}>
                      {a.status === 'MARKING_FAILED' ? 'Retry marking' : 'Mark now'}
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
