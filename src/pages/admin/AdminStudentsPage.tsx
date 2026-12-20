import { useState } from 'react'
import { useAdminActions } from '../../hooks/useAdminActions'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { ensure, unwrap } from '../../lib/db'
import { formatDate, initials, timeAgo, unitLabel } from '../../lib/format'
import { progressMap, summarize } from '../../lib/progress'
import { supabase } from '../../lib/supabase'
import Modal from '../../components/Modal'
import { Alert, Badge, Button, EmptyState, ErrorPanel, PageHeader, ProgressBar, SelectField, Skeleton, TextField } from '../../components/ui'

async function loadStudents() {
  return unwrap(
    await supabase
      .from('profiles')
      .select('id, full_name, username, email, avatar_url, year_of_study, semester, is_suspended, created_at, universities(name, short_name), courses(code, name)')
      .eq('role', 'STUDENT')
      .order('created_at', { ascending: false })
      .limit(1000),
  )
}

type Student = Awaited<ReturnType<typeof loadStudents>>[number]

async function loadStudentDetail(userId: string) {
  const enrolments = unwrap(
    await supabase
      .from('unit_enrolments')
      .select('unit_id, enrolled_at, units(id, code, title)')
      .eq('user_id', userId)
      .order('enrolled_at', { ascending: false }),
  )
  const unitIds = enrolments.map((row) => row.unit_id)

  const [episodes, progress] = await Promise.all([
    unitIds.length === 0
      ? Promise.resolve([])
      : supabase.from('episodes').select('id, unit_id').in('unit_id', unitIds).eq('is_published', true).then(unwrap),
    supabase
      .from('learning_progress')
      .select('episode_id, status, progress_percent, last_position_seconds, completed_at, updated_at')
      .eq('user_id', userId)
      .then(unwrap),
  ])
  return { enrolments, episodes, progress }
}

export default function AdminStudentsPage() {
  const { data, error, loading, reload, setData } = useAsyncData(loadStudents, [])
  const actions = useAdminActions()

  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'suspended'>('all')
  const [selected, setSelected] = useState<Student | null>(null)
  const search = useDebouncedValue(query.trim().toLowerCase(), 200)

  const visible = (data ?? []).filter((student) => {
    if (status === 'active' && student.is_suspended) return false
    if (status === 'suspended' && !student.is_suspended) return false
    if (!search) return true
    return `${student.full_name ?? ''} ${student.username ?? ''} ${student.email ?? ''}`.toLowerCase().includes(search)
  })

  async function setSuspended(student: Student, suspended: boolean) {
    const done = await actions.run(
      async () => {
        const result = await supabase
          .from('profiles')
          .update({ is_suspended: suspended })
          .eq('id', student.id)
          .select('id, is_suspended')
          .maybeSingle()
        ensure(result)
        if (!result.data) throw new Error('The account was not changed. You may not have permission.')
      },
      () => ({
        action: suspended ? 'Suspended student' : 'Reactivated student',
        entityType: 'student',
        entityId: student.id,
        details: { label: student.full_name ?? student.email ?? student.id },
      }),
    )
    if (done !== null) {
      setData((current) => (current ?? []).map((row) => (row.id === student.id ? { ...row, is_suspended: suspended } : row)))
      setSelected((current) => (current && current.id === student.id ? { ...current, is_suspended: suspended } : current))
    }
  }

  return (
    <div>
      <PageHeader title="Students" description="Search accounts, see what each student is enrolled in, and suspend or reactivate access." />

      {error ? (
        <ErrorPanel message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : (
        <>
          <div className="mb-6 grid gap-4 rounded-2xl border border-line bg-charcoal p-5 sm:grid-cols-2">
            <TextField label="Search students" type="search" placeholder="Name, username or email" value={query} onChange={(event) => setQuery(event.target.value)} />
            <SelectField label="Status" value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
              <option value="all">All students</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </SelectField>
          </div>

          {actions.error && !selected && (
            <Alert tone="error" className="mb-4">
              {actions.error}
            </Alert>
          )}

          <p className="mb-3 text-sm text-muted" role="status" aria-live="polite">
            {visible.length} of {data?.length ?? 0} {data?.length === 1 ? 'student' : 'students'}
          </p>

          {visible.length === 0 ? (
            <EmptyState title={(data?.length ?? 0) === 0 ? 'No students yet' : 'No students match'}>
              {(data?.length ?? 0) === 0 ? 'Students appear here after they register.' : 'Try a different search or status.'}
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {visible.map((student) => (
                <li key={student.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-charcoal p-4">
                  {student.avatar_url ? (
                    <img src={student.avatar_url} alt="" className="size-11 rounded-full object-cover" />
                  ) : (
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">
                      {initials(student.full_name, student.username ?? 'S')}
                    </span>
                  )}
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="truncate font-semibold">{student.full_name ?? 'Unnamed student'}</p>
                    <p className="truncate text-sm text-muted">
                      {student.username ? `@${student.username}. ` : ''}
                      {student.email}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {[student.courses?.code, student.universities?.short_name ?? student.universities?.name, student.year_of_study ? `Year ${student.year_of_study}` : null]
                        .filter(Boolean)
                        .join('. ')}
                    </p>
                  </div>
                  <Badge tone={student.is_suspended ? 'warning' : 'success'}>{student.is_suspended ? 'Suspended' : 'Active'}</Badge>
                  <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => { actions.clearError(); setSelected(student) }}>
                    View details
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {selected && (
        <StudentDetail
          student={selected}
          busy={actions.busy}
          error={actions.error}
          onSetSuspended={(suspended) => void setSuspended(selected, suspended)}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  )
}

function StudentDetail({
  student,
  busy,
  error,
  onSetSuspended,
  onClose,
}: {
  student: Student
  busy: boolean
  error: string | null
  onSetSuspended: (suspended: boolean) => void
  onClose: () => void
}) {
  const detail = useAsyncData(() => loadStudentDetail(student.id), [student.id])
  const [confirming, setConfirming] = useState(false)

  const progress = progressMap(detail.data?.progress ?? [])
  const rows =
    detail.data?.enrolments.map((row) => {
      const ids = detail.data!.episodes.filter((episode) => episode.unit_id === row.unit_id).map((episode) => episode.id)
      return { row, summary: summarize(ids, progress) }
    }) ?? []

  const totalEpisodes = rows.reduce((sum, item) => sum + item.summary.total, 0)
  const totalCompleted = rows.reduce((sum, item) => sum + item.summary.completed, 0)
  const lastActive = (detail.data?.progress ?? []).reduce<string | null>(
    (latest, item) => (latest === null || item.updated_at > latest ? item.updated_at : latest),
    null,
  )

  return (
    <Modal title={student.full_name ?? student.email ?? 'Student'} onClose={onClose}>
      <div className="space-y-6 p-5">
        {error && <Alert tone="error">{error}</Alert>}

        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Email</dt>
            <dd className="break-all font-medium">{student.email}</dd>
          </div>
          <div>
            <dt className="text-muted">Username</dt>
            <dd className="font-medium">{student.username ?? 'Not set'}</dd>
          </div>
          <div>
            <dt className="text-muted">Course</dt>
            <dd className="font-medium">{student.courses ? unitLabel(student.courses.code, student.courses.name) : 'Not set'}</dd>
          </div>
          <div>
            <dt className="text-muted">University</dt>
            <dd className="font-medium">{student.universities?.name ?? 'Not set'}</dd>
          </div>
          <div>
            <dt className="text-muted">Year and semester</dt>
            <dd className="font-medium">
              {student.year_of_study ? `Year ${student.year_of_study}` : 'Not set'}
              {student.semester ? `, semester ${student.semester}` : ''}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Registered</dt>
            <dd className="font-medium">{formatDate(student.created_at)}</dd>
          </div>
        </dl>

        <section aria-labelledby="student-progress">
          <h3 id="student-progress" className="font-display text-lg font-bold tracking-tight">
            Enrolments and completion
          </h3>
          {detail.error ? (
            <div className="mt-3">
              <ErrorPanel message={detail.error} onRetry={detail.reload} />
            </div>
          ) : detail.loading && !detail.data ? (
            <Skeleton className="mt-3 h-24" />
          ) : rows.length === 0 ? (
            <p className="mt-2 text-sm text-muted">This student has not enrolled in any units.</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-muted">
                {totalCompleted} of {totalEpisodes} episodes completed
                {lastActive ? `. Last studied ${timeAgo(lastActive)}` : '. No study activity yet'}
              </p>
              <ul className="mt-4 space-y-4">
                {rows.map(({ row, summary }) => (
                  <li key={row.unit_id}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate font-medium">{row.units ? unitLabel(row.units.code, row.units.title) : 'Unit'}</span>
                      <span className="shrink-0 text-muted">
                        {summary.completed}/{summary.total} &middot; {summary.percent}%
                      </span>
                    </div>
                    <ProgressBar value={summary.percent} label={`Completion in ${row.units?.title ?? 'unit'}`} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section aria-labelledby="student-access" className="rounded-xl border border-line bg-navy p-4">
          <h3 id="student-access" className="font-semibold">
            Account access
          </h3>
          <p className="mt-1 text-sm text-muted">
            {student.is_suspended
              ? 'This account is suspended. The student cannot use SmartStudy until you reactivate it.'
              : 'Suspending blocks this student from the learning app. Their data is kept.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {student.is_suspended ? (
              <Button loading={busy} onClick={() => onSetSuspended(false)}>
                Reactivate account
              </Button>
            ) : confirming ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setConfirming(false)
                    onSetSuspended(true)
                  }}
                  className="rounded-xl bg-danger px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
                >
                  Yes, suspend this student
                </button>
                <Button variant="ghost" onClick={() => setConfirming(false)}>
                  Keep active
                </Button>
              </>
            ) : (
              <Button variant="secondary" onClick={() => setConfirming(true)}>
                Suspend account
              </Button>
            )}
          </div>
        </section>
      </div>
    </Modal>
  )
}
