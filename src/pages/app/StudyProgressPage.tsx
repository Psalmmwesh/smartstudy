import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { unwrap } from '../../lib/db'
import { formatClock, timeAgo, unitLabel } from '../../lib/format'
import { progressMap, summarize } from '../../lib/progress'
import { loadEnrolledLearning } from '../../lib/studentData'
import { supabase } from '../../lib/supabase'
import StudyChecklist, { type ChecklistItem } from '../../components/student/StudyChecklist'
import { Badge, buttonStyles, EmptyState, ErrorPanel, PageHeader, ProgressBar, Skeleton } from '../../components/ui'

async function loadPage(userId: string) {
  const [learning, checklist, history] = await Promise.all([
    loadEnrolledLearning(userId),
    supabase
      .from('study_checklists')
      .select('id, unit_id, title, description, due_date, is_completed, completed_at')
      .eq('user_id', userId)
      .then(unwrap),
    supabase
      .from('learning_progress')
      .select(
        'episode_id, status, progress_percent, last_position_seconds, updated_at, episodes(id, title, position, unit_id, units(code, title))',
      )
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(10)
      .then(unwrap),
  ])
  return { learning, checklist: checklist satisfies ChecklistItem[], history }
}

export default function StudyProgressPage() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const { data, error, loading, reload } = useAsyncData(() => loadPage(userId), [userId])
  const [checklist, setChecklist] = useState<ChecklistItem[] | null>(null)

  // Local edits replace the loaded list; a reload resets back to the server copy.
  const items = checklist ?? data?.checklist ?? []

  const perUnit = useMemo(() => {
    if (!data) return []
    const progress = progressMap(data.learning.progress)
    return data.learning.units.map((unit) => {
      const ids = data.learning.episodes.filter((episode) => episode.unit_id === unit.id).map((episode) => episode.id)
      return { unit, summary: summarize(ids, progress) }
    })
  }, [data])

  const totals = useMemo(() => {
    const total = perUnit.reduce((sum, row) => sum + row.summary.total, 0)
    const completed = perUnit.reduce((sum, row) => sum + row.summary.completed, 0)
    return { total, completed, percent: total === 0 ? 0 : Math.round((completed / total) * 100) }
  }, [perUnit])

  if (error) return <ErrorPanel message={error} onRetry={reload} />

  if (loading && !data) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-32" />
        <Skeleton className="h-64" />
      </div>
    )
  }

  if (!data) return null

  const doneTasks = items.filter((item) => item.is_completed).length

  return (
    <div>
      <PageHeader title="Study progress" description="Your completion in each unit, what you studied recently, and the tasks you set yourself." />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-charcoal p-5">
          <p className="text-sm text-muted">Overall completion</p>
          <p className="mt-1 font-display text-3xl font-bold">{totals.percent}%</p>
          <ProgressBar className="mt-3" value={totals.percent} label="Overall completion" />
        </div>
        <div className="rounded-2xl border border-line bg-charcoal p-5">
          <p className="text-sm text-muted">Episodes completed</p>
          <p className="mt-1 font-display text-3xl font-bold">
            {totals.completed}
            <span className="text-lg font-medium text-muted"> of {totals.total}</span>
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-charcoal p-5">
          <p className="text-sm text-muted">Tasks done</p>
          <p className="mt-1 font-display text-3xl font-bold">
            {doneTasks}
            <span className="text-lg font-medium text-muted"> of {items.length}</span>
          </p>
        </div>
      </div>

      <div className="mt-8 grid gap-8 xl:grid-cols-2">
        <section aria-labelledby="units-heading" className="rounded-2xl border border-line bg-charcoal p-6">
          <h2 id="units-heading" className="font-display text-xl font-bold tracking-tight">
            Progress by unit
          </h2>
          {perUnit.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No units yet"
                action={
                  <Link to="/app/units" className={buttonStyles.primary}>
                    Browse units
                  </Link>
                }
              >
                Enrol in a unit to track your completion here.
              </EmptyState>
            </div>
          ) : (
            <ul className="mt-4 space-y-5">
              {perUnit.map(({ unit, summary }) => (
                <li key={unit.id}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <Link to={`/app/units/${unit.id}/learn`} className="min-w-0 truncate text-sm font-semibold hover:underline">
                      {unitLabel(unit.code, unit.title)}
                    </Link>
                    <span className="shrink-0 text-sm text-muted">
                      {summary.completed}/{summary.total} &middot; {summary.percent}%
                    </span>
                  </div>
                  <ProgressBar value={summary.percent} label={`Progress in ${unit.title}`} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="history-heading" className="rounded-2xl border border-line bg-charcoal p-6">
          <h2 id="history-heading" className="font-display text-xl font-bold tracking-tight">
            Recent study history
          </h2>
          {data.history.length === 0 ? (
            <div className="mt-4">
              <EmptyState title="Nothing watched yet">Episodes you watch will show up here.</EmptyState>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {data.history.map((row) => {
                const episode = row.episodes
                return (
                  <li key={row.episode_id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1 basis-48">
                      {episode ? (
                        <Link
                          to={`/app/units/${episode.unit_id}/learn/${episode.id}`}
                          className="block truncate text-sm font-semibold hover:underline"
                        >
                          {episode.title}
                        </Link>
                      ) : (
                        <p className="text-sm font-semibold">Episode no longer available</p>
                      )}
                      <p className="text-xs text-muted">
                        {episode?.units?.code ? `${episode.units.code}. ` : ''}
                        {timeAgo(row.updated_at)}
                        {row.status === 'IN_PROGRESS' && row.last_position_seconds > 0
                          ? `. Stopped at ${formatClock(row.last_position_seconds)}`
                          : ''}
                      </p>
                    </div>
                    {row.status === 'COMPLETED' ? (
                      <Badge tone="success">Completed</Badge>
                    ) : (
                      <Badge tone="info">{row.progress_percent}%</Badge>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-8">
        <StudyChecklist items={items} units={data.learning.units} onChange={setChecklist} />
      </div>
    </div>
  )
}
