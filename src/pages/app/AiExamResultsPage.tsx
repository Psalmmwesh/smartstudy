import { useEffect, useMemo, useRef } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { Alert, Badge, Button, buttonStyles, ErrorPanel, Skeleton } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useQuietAction } from '../../lib/aiExaminer'
import { isMarkingStatus, letterGrade, percentOf, requestMarking } from '../../lib/aiExam'
import { unwrap } from '../../lib/db'
import { signedDocumentUrl } from '../../lib/storage'
import { supabase } from '../../lib/supabase'

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

function HistoryChart({ points }: { points: { label: string; percent: number; current: boolean }[] }) {
  const width = 560
  const height = 180
  const pad = 28
  if (points.length < 2) return <p className="text-sm text-muted">Take this exam again to see how your score changes.</p>
  const x = (i: number) => pad + (i * (width - pad * 2)) / (points.length - 1)
  const y = (p: number) => height - pad - (Math.min(100, Math.max(0, p)) / 100) * (height - pad * 2)
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(p.percent)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Scores over your attempts: ${points.map((p) => `${p.percent}%`).join(', ')}`} className="w-full max-w-xl">
      {[0, 50, 100].map((tick) => (
        <g key={tick}>
          <line x1={pad} x2={width - pad} y1={y(tick)} y2={y(tick)} stroke="currentColor" className="text-line" strokeWidth="1" />
          <text x={4} y={y(tick) + 4} fontSize="11" fill="currentColor" className="text-muted">{tick}%</text>
        </g>
      ))}
      <path d={line} fill="none" stroke="currentColor" className="text-electric" strokeWidth="2.5" strokeLinejoin="round" />
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(p.percent)} r={p.current ? 6 : 4} fill="currentColor" className={p.current ? 'text-electric' : 'text-muted'} />
          <text x={x(i)} y={height - 8} fontSize="11" textAnchor="middle" fill="currentColor" className="text-muted">{p.label}</text>
        </g>
      ))}
    </svg>
  )
}

export default function AiExamResultsPage() {
  const { attemptId = '' } = useParams()
  const { user } = useAuth()
  const marker = useQuietAction()
  const opener = useQuietAction()
  const requested = useRef(false)

  const { data, error, loading, reload } = useAsyncData(async () => {
    const attempt = unwrap(
      await supabase.from('ai_exam_attempts').select('*').eq('id', attemptId).eq('user_id', user?.id ?? '').limit(1),
    )[0]
    if (!attempt) return null
    const [exam, unit] = await Promise.all([
      supabase.from('ai_examinations').select('*').eq('id', attempt.exam_id).single().then((r) => {
        if (r.error) throw new Error(r.error.message)
        return r.data
      }),
      supabase.from('units').select('id, code, title').eq('id', attempt.unit_id).single().then((r) => {
        if (r.error) throw new Error(r.error.message)
        return r.data
      }),
    ])
    const released = attempt.results_released_at !== null && (attempt.status === 'MARKED' || attempt.status === 'REVIEWED')
    if (!released) return { attempt, exam, unit, detail: null }

    const [results, examQuestions, answers, recs, history] = await Promise.all([
      supabase.from('ai_marking_results').select('*').eq('attempt_id', attempt.id).then(unwrap),
      supabase.from('ai_examination_questions').select('question_id, position').eq('exam_id', attempt.exam_id).order('position').then(unwrap),
      supabase.from('ai_attempt_answers').select('id, question_id, answer_text').eq('attempt_id', attempt.id).then(unwrap),
      supabase.from('ai_revision_recommendations').select('*').eq('attempt_id', attempt.id).order('priority').then(unwrap),
      supabase
        .from('ai_exam_attempts')
        .select('id, attempt_no, started_at, score, total_marks, status, results_released_at')
        .eq('user_id', user?.id ?? '')
        .eq('unit_id', attempt.unit_id)
        .not('results_released_at', 'is', null)
        .order('started_at')
        .then(unwrap),
    ])
    const questionIds = examQuestions.map((row) => row.question_id)
    const questions = unwrap(await supabase.from('ai_questions').select('*').in('id', questionIds))
    const parentIds = [...new Set(questions.map((q) => q.parent_question_id).filter((id): id is string => id !== null))]
    const stems = parentIds.length > 0 ? unwrap(await supabase.from('ai_questions').select('id, label, question_text, topic').in('id', parentIds)) : []

    // Model answers come from a function that only answers for your own released attempt.
    const review = await supabase.rpc('get_attempt_review', { p_attempt_id: attempt.id })
    const modelAnswers = new Map((review.data ?? []).map((row) => [row.question_id, row.model_answer]))

    const episodeIds = recs.map((r) => r.episode_id).filter((id): id is string => id !== null)
    const documentIds = recs.map((r) => r.document_id).filter((id): id is string => id !== null)
    const [episodes, documents] = await Promise.all([
      episodeIds.length > 0 ? supabase.from('episodes').select('id, title').in('id', episodeIds).eq('is_published', true).then(unwrap) : [],
      documentIds.length > 0
        ? supabase.from('revision_documents').select('id, title, bucket, storage_path, doc_type').in('id', documentIds).eq('is_published', true).then(unwrap)
        : [],
    ])
    return { attempt, exam, unit, detail: { results, examQuestions, answers, recs, history, questions, stems, modelAnswers, episodes, documents } }
  }, [attemptId, user?.id])

  const status = data?.attempt.status
  const marking = status ? isMarkingStatus(status) : false

  // Start marking if the student arrives before it began (for example after closing the tab), then poll.
  useEffect(() => {
    if (!data || requested.current) return
    const { attempt } = data
    const overdue = attempt.status === 'IN_PROGRESS' && Date.now() > new Date(attempt.deadline_at).getTime() + 20_000
    if (attempt.status !== 'SUBMITTED' && !overdue) return
    requested.current = true
    void (async () => {
      if (overdue) await supabase.rpc('submit_exam_attempt', { p_attempt_id: attempt.id })
      try {
        await requestMarking(attempt.id)
      } catch {
        /* the retry button below handles failures */
      }
      reload()
    })()
  }, [data, reload])

  useEffect(() => {
    if (!marking) return
    const timer = window.setInterval(reload, 3500)
    return () => window.clearInterval(timer)
  }, [marking, reload])

  const view = useMemo(() => {
    const detail = data?.detail
    if (!data || !detail) return null
    const resultByQuestion = new Map(detail.results.map((r) => [r.question_id, r]))
    const answerByQuestion = new Map(detail.answers.map((a) => [a.question_id, a.answer_text]))
    const stemById = new Map(detail.stems.map((s) => [s.id, s]))
    const byId = new Map(detail.questions.map((q) => [q.id, q]))
    const rows = detail.examQuestions
      .map((eq) => byId.get(eq.question_id))
      .filter((q): q is NonNullable<typeof q> => Boolean(q))
      .map((question) => {
        const stem = question.parent_question_id ? stemById.get(question.parent_question_id) : undefined
        return {
          question,
          stem,
          result: resultByQuestion.get(question.id),
          answer: answerByQuestion.get(question.id) ?? '',
          modelAnswer: detail.modelAnswers.get(question.id) ?? null,
          topic: question.topic || stem?.topic || (question.label ? `Question ${question.label}` : 'General'),
        }
      })
    const topics = new Map<string, { got: number; max: number }>()
    for (const row of rows) {
      if (!row.result) continue
      const t = topics.get(row.topic) ?? { got: 0, max: 0 }
      t.got += Number(row.result.final_score)
      t.max += Number(row.result.max_score)
      topics.set(row.topic, t)
    }
    const topicList = [...topics.entries()].map(([topic, v]) => ({ topic, percent: v.max > 0 ? Math.round((v.got / v.max) * 100) : 0 }))
    return {
      rows,
      strengths: topicList.filter((t) => t.percent >= 70).sort((a, b) => b.percent - a.percent),
      weaknesses: topicList.filter((t) => t.percent < 50).sort((a, b) => a.percent - b.percent),
      reviewing: detail.results.filter((r) => r.review_status === 'NEEDS_REVIEW').length,
      episodeTitle: new Map(detail.episodes.map((e) => [e.id, e.title])),
      documentById: new Map(detail.documents.map((d) => [d.id, d])),
    }
  }, [data])

  async function openDocument(doc: { bucket: 'revision-docs' | 'past-papers'; storage_path: string }) {
    const url = await opener.run(() => signedDocumentUrl(doc, 120))
    if (url) window.open(url, '_blank', 'noopener,noreferrer')
  }

  if (loading && !data) return <Skeleton className="h-96 w-full" />
  if (error) return <ErrorPanel message={error} onRetry={reload} />
  if (!data) return <ErrorPanel message="This attempt was not found." />
  const { attempt, exam, unit, detail } = data
  if (attempt.status === 'IN_PROGRESS' && Date.now() <= new Date(attempt.deadline_at).getTime() + 20_000) {
    return <Navigate to={`/app/ai-examiner/attempt/${attempt.id}`} replace />
  }

  const percent = percentOf(attempt.score, attempt.total_marks)
  const grade = letterGrade(percent)

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div>
        <Link to="/app/ai-examiner" className="text-sm text-muted underline">Back to AI Examiner</Link>
        <h1 className="mt-2 font-display text-3xl font-bold">{exam.title}</h1>
        <p className="text-muted">{unit.code} {unit.title} {'\u00b7'} Attempt {attempt.attempt_no}{attempt.submitted_at ? ` \u00b7 Submitted ${when(attempt.submitted_at)}` : ''}</p>
      </div>

      {marking && (
        <Alert tone="info">Your answers are being marked. This usually takes a minute or two. This page updates by itself.</Alert>
      )}
      {(status === 'MARKING_FAILED' || marker.error) && (
        <Alert tone="error">
          {marker.error ?? 'Marking did not finish.'}{' '}
          <Button
            variant="secondary"
            loading={marker.busy}
            onClick={async () => {
              const done = await marker.run(async () => { await requestMarking(attempt.id); return true })
              if (done) reload()
            }}
          >
            Try marking again
          </Button>
        </Alert>
      )}
      {!detail && !marking && status !== 'MARKING_FAILED' && (status === 'MARKED' || status === 'REVIEWED') && (
        <Alert tone="info">
          Your exam is marked. {exam.results_release === 'AFTER_CLOSE' ? 'Results are shown after the exam closes.' : 'Your lecturer will release the results.'}
        </Alert>
      )}

      {detail && view && (
        <>
          <section className="grid gap-4 rounded-2xl border border-line bg-charcoal p-6 sm:grid-cols-3" aria-label="Score summary">
            <div>
              <p className="text-sm text-muted">Score</p>
              <p className="font-display text-4xl font-bold">{attempt.score ?? 0}<span className="text-xl text-muted"> / {attempt.total_marks}</span></p>
            </div>
            <div>
              <p className="text-sm text-muted">Percentage</p>
              <p className="font-display text-4xl font-bold">{percent}%</p>
            </div>
            <div>
              <p className="text-sm text-muted">Grade</p>
              <p className="font-display text-4xl font-bold">{grade.letter}<span className="ml-2 text-base font-medium text-muted">{grade.label}</span></p>
            </div>
          </section>
          {view.reviewing > 0 && (
            <Alert tone="info">
              {view.reviewing === 1 ? '1 answer is' : `${view.reviewing} answers are`} with a lecturer for review. Those scores may change.
            </Alert>
          )}

          <section className="grid gap-6 sm:grid-cols-2" aria-label="Strengths and weaknesses">
            <div className="rounded-2xl border border-line bg-charcoal p-5">
              <h2 className="font-display text-lg font-bold">Strengths</h2>
              {view.strengths.length === 0 ? (
                <p className="mt-2 text-sm text-muted">No topic scored 70% or more this time.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm">
                  {view.strengths.map((t) => <li key={t.topic} className="flex justify-between gap-3"><span>{t.topic}</span><Badge tone="success">{t.percent}%</Badge></li>)}
                </ul>
              )}
            </div>
            <div className="rounded-2xl border border-line bg-charcoal p-5">
              <h2 className="font-display text-lg font-bold">Needs work</h2>
              {view.weaknesses.length === 0 ? (
                <p className="mt-2 text-sm text-muted">No topic scored under 50%.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm">
                  {view.weaknesses.map((t) => <li key={t.topic} className="flex justify-between gap-3"><span>{t.topic}</span><Badge tone="warning">{t.percent}%</Badge></li>)}
                </ul>
              )}
            </div>
          </section>

          {detail.recs.length > 0 && (
            <section aria-label="What to revise" className="space-y-3">
              <h2 className="font-display text-xl font-bold">What to revise next</h2>
              {opener.error && <Alert tone="error">{opener.error}</Alert>}
              <ul className="space-y-3">
                {detail.recs.map((rec) => {
                  const episodeTitle = rec.episode_id ? view.episodeTitle.get(rec.episode_id) : undefined
                  const doc = rec.document_id ? view.documentById.get(rec.document_id) : undefined
                  return (
                    <li key={rec.id} className="rounded-2xl border border-line bg-charcoal p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{rec.topic}</span>
                        {rec.priority === 1 && <Badge tone="warning">Start here</Badge>}
                      </div>
                      <p className="mt-1 text-sm">{rec.recommendation}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {rec.episode_id && episodeTitle && (
                          <Link to={`/app/units/${attempt.unit_id}/learn/${rec.episode_id}`} className={buttonStyles.secondary}>
                            Watch: {episodeTitle}
                          </Link>
                        )}
                        {doc && (
                          <Button variant="secondary" loading={opener.busy} onClick={() => void openDocument(doc)}>
                            Read: {doc.title}
                          </Button>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          <section aria-label="Your scores over time" className="space-y-3">
            <h2 className="font-display text-xl font-bold">Your progress in this unit</h2>
            <HistoryChart
              points={detail.history.map((h, i) => ({
                label: `#${i + 1}`,
                percent: percentOf(h.score, h.total_marks),
                current: h.id === attempt.id,
              }))}
            />
          </section>

          <section aria-label="Question by question" className="space-y-4">
            <h2 className="font-display text-xl font-bold">Question by question</h2>
            {view.rows.map(({ question, stem, result, answer, modelAnswer }, i) => (
              <article key={question.id} className="rounded-2xl border border-line bg-charcoal p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-bold">Question {i + 1}{question.label ? ` (${question.label})` : ''}</h3>
                  {result && <Badge tone={Number(result.final_score) >= Number(result.max_score) * 0.5 ? 'success' : 'warning'}>{result.final_score} / {result.max_score}</Badge>}
                  {result?.review_status === 'NEEDS_REVIEW' && <Badge tone="info">With a lecturer</Badge>}
                  {result?.review_status === 'REVIEWED' && <Badge tone="success">Reviewed by a lecturer</Badge>}
                </div>
                {stem && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-navy p-3 text-sm text-muted">{stem.question_text}</p>}
                <p className="mt-3 whitespace-pre-wrap">{question.question_text}</p>
                <h4 className="mt-4 text-sm font-semibold">Your answer</h4>
                <p className="mt-1 whitespace-pre-wrap rounded-xl bg-navy p-3 text-sm">{answer.trim() ? answer : 'No answer given.'}</p>
                {result && (
                  <>
                    <h4 className="mt-4 text-sm font-semibold">Feedback</h4>
                    <p className="mt-1 whitespace-pre-wrap text-sm">{result.feedback}</p>
                    {result.missing_points.length > 0 && (
                      <div className="mt-3">
                        <h4 className="text-sm font-semibold">Concepts to add</h4>
                        <ul className="mt-2 flex flex-wrap gap-2">
                          {result.missing_points.map((m, k) => <li key={k}><Badge tone="warning">{m}</Badge></li>)}
                        </ul>
                      </div>
                    )}
                  </>
                )}
                {modelAnswer && (
                  <details className="mt-4 rounded-xl border border-line p-3">
                    <summary className="cursor-pointer text-sm font-semibold">Model answer</summary>
                    <p className="mt-2 whitespace-pre-wrap text-sm">{modelAnswer}</p>
                  </details>
                )}
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  )
}
