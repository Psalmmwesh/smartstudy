import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import ModuleSwitcher from '../../components/student/ModuleSwitcher'
import { Alert, Badge, Button, buttonStyles, EmptyState, ErrorPanel, PageHeader, Skeleton } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { moduleIsComplete, useActiveModule } from '../../context/ModuleContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useUnitEnrolments } from '../../hooks/useUnitEnrolments'
import { useQuietAction } from '../../lib/aiExaminer'
import { ATTEMPT_STATUS_LABELS, letterGrade, percentOf } from '../../lib/aiExam'
import { unwrap } from '../../lib/db'
import { unitLabel } from '../../lib/format'
import { supabase } from '../../lib/supabase'

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export default function AiExaminerHubPage() {
  const { user } = useAuth()
  const module = useActiveModule()
  const complete = moduleIsComplete(module.selection)
  const { universityId, courseId, year, semester } = module.selection
  const enrolments = useUnitEnrolments()
  const navigate = useNavigate()
  const starter = useQuietAction()
  const [startingId, setStartingId] = useState('')

  // Exams are filtered in the query by the active module; the database still enforces enrolment on start.
  const { data, error, loading, reload } = useAsyncData(async () => {
    if (!complete || !user) return { exams: [], units: [], attempts: [] }
    const exams = unwrap(
      await supabase
        .from('ai_examinations')
        .select('*')
        .eq('university_id', universityId)
        .eq('course_id', courseId)
        .eq('year_of_study', year)
        .eq('semester', semester)
        .in('status', ['PUBLISHED', 'CLOSED'])
        .order('closes_at', { ascending: true }),
    )
    if (exams.length === 0) return { exams, units: [], attempts: [] }
    const unitIds = [...new Set(exams.map((exam) => exam.unit_id))]
    const [units, attempts] = await Promise.all([
      supabase.from('units').select('id, code, title').in('id', unitIds).then(unwrap),
      supabase
        .from('ai_exam_attempts')
        .select('*')
        .eq('user_id', user.id)
        .in('exam_id', exams.map((exam) => exam.id))
        .order('started_at', { ascending: false })
        .then(unwrap),
    ])
    return { exams, units, attempts }
  }, [complete, universityId, courseId, year, semester, user?.id])

  const unitById = useMemo(() => new Map((data?.units ?? []).map((unit) => [unit.id, unit])), [data?.units])
  const examById = useMemo(() => new Map((data?.exams ?? []).map((exam) => [exam.id, exam])), [data?.exams])
  const now = Date.now()

  const enrolledReady = !enrolments.loading
  const published = (data?.exams ?? []).filter((exam) => exam.status === 'PUBLISHED')
  const available = published.filter((exam) => !enrolledReady || enrolments.enrolledIds.has(exam.unit_id))
  const hiddenCount = enrolledReady ? published.length - available.length : 0
  const attempts = data?.attempts ?? []

  async function start(examId: string) {
    setStartingId(examId)
    const attemptId = await starter.run(async () => {
      const { data: id, error: rpcError } = await supabase.rpc('start_exam_attempt', { p_exam_id: examId })
      if (rpcError) throw new Error(rpcError.message)
      return id
    })
    setStartingId('')
    if (attemptId) navigate(`/app/ai-examiner/attempt/${attemptId}`)
    else reload()
  }

  return (
    <div>
      <PageHeader
        title="AI Examiner"
        description="Timed practice exams for the units you are enrolled in. Your answers are marked against your lecturers' marking guides, with feedback and revision tips."
      />
      <ModuleSwitcher />

      {starter.error && <Alert tone="error" className="mb-4">{starter.error}</Alert>}
      {error && <ErrorPanel message={error} onRetry={reload} />}
      {!complete && <EmptyState title="Select your module">Choose a university and course above to see the exams for that module.</EmptyState>}
      {complete && loading && !data && <Skeleton className="h-48 w-full" />}

      {complete && data && (
        <div className="space-y-10">
          <section aria-labelledby="available-exams" className="space-y-4">
            <h2 id="available-exams" className="font-display text-xl font-bold">Available exams</h2>
            {available.length === 0 ? (
              <EmptyState
                title="No exams open in this module"
                action={<Link to="/app/units" className={buttonStyles.secondary}>Browse units</Link>}
              >
                When a lecturer publishes a practice exam for one of your enrolled units, it appears here.
              </EmptyState>
            ) : (
              <ul className="grid gap-4 lg:grid-cols-2">
                {available.map((exam) => {
                  const unit = unitById.get(exam.unit_id)
                  const mine = attempts.filter((attempt) => attempt.exam_id === exam.id)
                  const running = mine.find((attempt) => attempt.status === 'IN_PROGRESS' && new Date(attempt.deadline_at).getTime() > now)
                  const remaining = Math.max(0, exam.max_attempts - mine.length)
                  const notOpen = exam.opens_at !== null && new Date(exam.opens_at).getTime() > now
                  const closed = exam.closes_at !== null && new Date(exam.closes_at).getTime() <= now
                  return (
                    <li key={exam.id} className="rounded-2xl border border-line bg-charcoal p-5">
                      <p className="text-sm text-muted">{unit ? unitLabel(unit.code, unit.title) : 'Unit'}</p>
                      <h3 className="mt-1 font-display text-lg font-bold">{exam.title}</h3>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Badge tone="info">{exam.duration_minutes} minutes</Badge>
                        <Badge tone="info">{exam.total_marks} marks</Badge>
                        <Badge>{remaining === 1 ? '1 attempt left' : `${remaining} attempts left`}</Badge>
                      </div>
                      <p className="mt-3 text-sm text-muted">
                        {notOpen && exam.opens_at ? `Opens ${when(exam.opens_at)}. ` : ''}
                        {exam.closes_at ? `Closes ${when(exam.closes_at)}.` : ''}
                      </p>
                      {exam.instructions && <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm">{exam.instructions}</p>}
                      <div className="mt-4">
                        {running ? (
                          <Link to={`/app/ai-examiner/attempt/${running.id}`} className={buttonStyles.primary}>
                            Resume exam
                          </Link>
                        ) : (
                          <Button
                            loading={startingId === exam.id && starter.busy}
                            disabled={notOpen || closed || remaining === 0 || starter.busy}
                            onClick={() => start(exam.id)}
                          >
                            {closed ? 'Closed' : notOpen ? 'Not open yet' : remaining === 0 ? 'No attempts left' : 'Start exam'}
                          </Button>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
            {hiddenCount > 0 && (
              <Alert tone="info">
                {hiddenCount === 1 ? '1 more exam is' : `${hiddenCount} more exams are`} in units you have not enrolled in.{' '}
                <Link to="/app/units" className="underline">Enrol in the unit</Link> to take it.
              </Alert>
            )}
          </section>

          <section aria-labelledby="attempt-history" className="space-y-4">
            <h2 id="attempt-history" className="font-display text-xl font-bold">Your attempts</h2>
            {attempts.length === 0 ? (
              <EmptyState title="No attempts yet">Your finished exams and results will be listed here.</EmptyState>
            ) : (
              <ul className="space-y-3">
                {attempts.map((attempt) => {
                  const exam = examById.get(attempt.exam_id)
                  const unit = exam ? unitById.get(exam.unit_id) : undefined
                  const expired = attempt.status === 'IN_PROGRESS' && new Date(attempt.deadline_at).getTime() <= now
                  const live = attempt.status === 'IN_PROGRESS' && !expired
                  const percent = percentOf(attempt.score, attempt.total_marks)
                  const released = attempt.results_released_at !== null && (attempt.status === 'MARKED' || attempt.status === 'REVIEWED')
                  return (
                    <li key={attempt.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-charcoal p-4">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{exam?.title ?? 'Exam'}</p>
                        <p className="text-sm text-muted">
                          {unit ? `${unit.code} \u00b7 ` : ''}Attempt {attempt.attempt_no} {'\u00b7'} {when(attempt.started_at)}
                        </p>
                      </div>
                      {released && attempt.score !== null ? (
                        <Badge tone={percent >= 40 ? 'success' : 'warning'}>
                          {attempt.score}/{attempt.total_marks} {'\u00b7'} {percent}% {'\u00b7'} {letterGrade(percent).letter}
                        </Badge>
                      ) : (
                        <Badge tone="neutral">{expired ? 'Time is up' : ATTEMPT_STATUS_LABELS[attempt.status]}</Badge>
                      )}
                      <Link
                        to={live ? `/app/ai-examiner/attempt/${attempt.id}` : `/app/ai-examiner/results/${attempt.id}`}
                        className={buttonStyles.secondary}
                      >
                        {live ? 'Resume' : 'View results'}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
