import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import Modal from '../../components/Modal'
import { Alert, Button, ErrorPanel, Skeleton } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { formatClock, requestMarking, seededShuffle, useServerClockOffset } from '../../lib/aiExam'
import { unwrap } from '../../lib/db'
import { supabase } from '../../lib/supabase'

type SaveState = 'saved' | 'saving' | 'error'
const AUTOSAVE_MS = 1200

export default function AiExamPlayerPage() {
  const { attemptId = '' } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const offset = useServerClockOffset()

  // Questions and answers come from tables the student may read only because they own this attempt.
  // Marking guides are never requested here.
  const { data, error, loading, reload } = useAsyncData(async () => {
    const attempts = unwrap(
      await supabase.from('ai_exam_attempts').select('*').eq('id', attemptId).eq('user_id', user?.id ?? '').limit(1),
    )
    const attempt = attempts[0]
    if (!attempt) return null
    const [exam, examQuestions, saved] = await Promise.all([
      supabase.from('ai_examinations').select('*').eq('id', attempt.exam_id).single().then((r) => {
        if (r.error) throw new Error(r.error.message)
        return r.data
      }),
      supabase.from('ai_examination_questions').select('question_id, position').eq('exam_id', attempt.exam_id).order('position').then(unwrap),
      supabase.from('ai_attempt_answers').select('question_id, answer_text').eq('attempt_id', attempt.id).then(unwrap),
    ])
    const ids = examQuestions.map((row) => row.question_id)
    const questions = unwrap(await supabase.from('ai_questions').select('*').in('id', ids))
    const parentIds = [...new Set(questions.map((q) => q.parent_question_id).filter((id): id is string => id !== null))]
    const stems = parentIds.length > 0 ? unwrap(await supabase.from('ai_questions').select('id, label, question_text').in('id', parentIds)) : []
    return { attempt, exam, examQuestions, questions, stems, saved }
  }, [attemptId, user?.id])

  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [index, setIndex] = useState(0)
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [confirming, setConfirming] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [finishError, setFinishError] = useState<string | null>(null)

  const dirty = useRef<Map<string, string>>(new Map())
  const timers = useRef<Map<string, number>>(new Map())
  const chain = useRef<Promise<void>>(Promise.resolve())
  const autoSubmitted = useRef(false)
  const loadedFor = useRef('')

  useEffect(() => {
    if (!data || loadedFor.current === data.attempt.id) return
    loadedFor.current = data.attempt.id
    setAnswers(Object.fromEntries(data.saved.map((row) => [row.question_id, row.answer_text])))
  }, [data])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const ordered = useMemo(() => {
    if (!data) return []
    const byId = new Map(data.questions.map((q) => [q.id, q]))
    const list = data.examQuestions.map((row) => byId.get(row.question_id)).filter((q): q is NonNullable<typeof q> => Boolean(q))
    return data.exam.shuffle_questions ? seededShuffle(list, data.attempt.id) : list
  }, [data])
  const stemById = useMemo(() => new Map((data?.stems ?? []).map((s) => [s.id, s])), [data?.stems])

  const deadline = data ? new Date(data.attempt.deadline_at).getTime() : 0
  const remaining = offset === null || !data ? null : Math.floor((deadline - (now + offset)) / 1000)

  const saveOne = useCallback(
    (questionId: string) => {
      const text = dirty.current.get(questionId)
      if (text === undefined) return chain.current
      dirty.current.delete(questionId)
      setSaveState('saving')
      chain.current = chain.current.then(async () => {
        const { error: rpcError } = await supabase.rpc('save_attempt_answer', {
          p_attempt_id: attemptId,
          p_question_id: questionId,
          p_answer: text,
        })
        if (rpcError) {
          dirty.current.set(questionId, text)
          setSaveState('error')
          setSaveError(rpcError.message)
        } else if (dirty.current.size === 0) {
          setSaveState('saved')
          setSaveError(null)
        }
      })
      return chain.current
    },
    [attemptId],
  )

  const flushAll = useCallback(async () => {
    for (const [id, timer] of timers.current) {
      window.clearTimeout(timer)
      timers.current.delete(id)
    }
    for (const id of [...dirty.current.keys()]) void saveOne(id)
    await chain.current
  }, [saveOne])

  const finish = useCallback(async () => {
    if (!data || finishing) return
    setFinishing(true)
    setFinishError(null)
    await flushAll()
    const { error: submitError } = await supabase.rpc('submit_exam_attempt', { p_attempt_id: data.attempt.id })
    if (submitError) {
      setFinishing(false)
      setFinishError(submitError.message)
      return
    }
    try {
      await requestMarking(data.attempt.id)
    } catch {
      /* the results page can start marking again */
    }
    navigate(`/app/ai-examiner/results/${data.attempt.id}`, { replace: true })
  }, [data, finishing, flushAll, navigate])

  // Time is up: save what is on screen and hand in automatically.
  useEffect(() => {
    if (remaining !== null && remaining <= 0 && data?.attempt.status === 'IN_PROGRESS' && !autoSubmitted.current) {
      autoSubmitted.current = true
      setConfirming(false)
      void finish()
    }
  }, [remaining, data, finish])

  // Warn before leaving with changes that are not saved yet.
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (dirty.current.size > 0) {
        event.preventDefault()
      }
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [])

  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), [])

  function change(questionId: string, text: string) {
    setAnswers((prev) => ({ ...prev, [questionId]: text }))
    dirty.current.set(questionId, text)
    setSaveState('saving')
    const existing = timers.current.get(questionId)
    if (existing) window.clearTimeout(existing)
    timers.current.set(questionId, window.setTimeout(() => {
      timers.current.delete(questionId)
      void saveOne(questionId)
    }, AUTOSAVE_MS))
  }

  function goTo(next: number) {
    void flushAll()
    setIndex(Math.min(Math.max(next, 0), ordered.length - 1))
  }

  if (loading && !data) return <Skeleton className="h-96 w-full" />
  if (error) return <ErrorPanel message={error} onRetry={reload} />
  if (!data) return <ErrorPanel message="This attempt was not found." />
  if (data.attempt.status !== 'IN_PROGRESS') return <Navigate to={`/app/ai-examiner/results/${data.attempt.id}`} replace />
  if (remaining !== null && remaining <= -20 && !finishing) return <Navigate to={`/app/ai-examiner/results/${data.attempt.id}`} replace />

  const question = ordered[index]
  const stem = question?.parent_question_id ? stemById.get(question.parent_question_id) : undefined
  const answered = ordered.filter((q) => (answers[q.id] ?? '').trim() !== '').length
  const low = remaining !== null && remaining <= 300
  const saveText = saveState === 'saving' ? 'Saving' : saveState === 'error' ? 'Not saved' : 'All changes saved'

  return (
    <div className="mx-auto max-w-4xl">
      <div className="sticky top-0 z-10 -mx-4 mb-6 border-b border-line bg-navy/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-lg font-bold">{data.exam.title}</h1>
            <p className="text-sm text-muted">
              {answered} of {ordered.length} answered {'\u00b7'} <span aria-live="polite">{saveText}</span>
            </p>
          </div>
          <div
            role="timer"
            aria-label="Time remaining"
            className={`rounded-xl border px-4 py-2 font-display text-2xl font-bold tabular-nums ${
              low ? 'border-danger text-danger' : 'border-line text-ink'
            }`}
          >
            {remaining === null ? '--:--' : formatClock(remaining)}
          </div>
        </div>
        <nav aria-label="Questions" className="mt-3 flex flex-wrap gap-2">
          {ordered.map((q, position) => {
            const has = (answers[q.id] ?? '').trim() !== ''
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => goTo(position)}
                aria-current={position === index ? 'step' : undefined}
                aria-label={`Question ${position + 1}${has ? ', answered' : ', not answered'}`}
                className={`size-9 rounded-full border text-sm font-semibold transition-colors ${
                  position === index
                    ? 'border-electric bg-electric text-white'
                    : has
                      ? 'border-success/50 bg-success/10 text-success'
                      : 'border-line text-muted hover:bg-raised'
                }`}
              >
                {position + 1}
              </button>
            )
          })}
        </nav>
      </div>

      {saveState === 'error' && (
        <Alert tone="error" className="mb-4">
          {saveError ?? 'Your answer could not be saved.'} Keep this page open. It will try again when you change an answer or move on.
        </Alert>
      )}

      {question && (
        <section className="rounded-2xl border border-line bg-charcoal p-5 sm:p-6" aria-labelledby="question-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="question-heading" className="font-display text-xl font-bold">
              Question {index + 1} of {ordered.length}
              {question.label ? <span className="ml-2 text-muted">({question.label})</span> : null}
            </h2>
            <span className="text-sm font-medium text-muted">{question.marks} {question.marks === 1 ? 'mark' : 'marks'}</span>
          </div>
          {stem && <p className="mt-4 whitespace-pre-wrap rounded-xl bg-navy p-4 text-sm text-muted">{stem.question_text}</p>}
          <p className="mt-4 whitespace-pre-wrap leading-relaxed">{question.question_text}</p>
          <label htmlFor="answer" className="mt-6 block text-sm font-medium">
            Your answer
          </label>
          <textarea
            id="answer"
            value={answers[question.id] ?? ''}
            maxLength={20000}
            rows={12}
            onChange={(event) => change(question.id, event.target.value)}
            onBlur={() => void flushAll()}
            className="mt-2 w-full rounded-xl border border-line bg-navy px-4 py-3 text-base leading-relaxed focus:border-electric focus:outline-none"
          />
        </section>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-3">
          <Button variant="secondary" disabled={index === 0} onClick={() => goTo(index - 1)}>
            Previous
          </Button>
          <Button variant="secondary" disabled={index >= ordered.length - 1} onClick={() => goTo(index + 1)}>
            Next
          </Button>
        </div>
        <Button onClick={() => { void flushAll(); setConfirming(true) }}>Submit exam</Button>
      </div>

      {confirming && (
        <Modal
          title="Submit your exam?"
          onClose={() => !finishing && setConfirming(false)}
          actions={
            <>
              <Button variant="secondary" disabled={finishing} onClick={() => setConfirming(false)}>
                Keep working
              </Button>
              <Button loading={finishing} onClick={() => void finish()}>
                Submit now
              </Button>
            </>
          }
        >
          <p className="text-sm">
            {answered === ordered.length
              ? 'You have answered every question.'
              : `You have not answered ${ordered.length - answered} ${ordered.length - answered === 1 ? 'question' : 'questions'}.`}{' '}
            You cannot change your answers after you submit.
          </p>
          {finishError && <Alert tone="error" className="mt-3">{finishError}</Alert>}
        </Modal>
      )}
      {finishing && !confirming && <Alert tone="info" className="mt-4">Submitting your answers</Alert>}
    </div>
  )
}
