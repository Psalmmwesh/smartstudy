import { useCallback, useMemo, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useUnitEnrolments } from '../../hooks/useUnitEnrolments'
import { unwrap, unwrapMaybe } from '../../lib/db'
import { formatMinutes, unitLabel } from '../../lib/format'
import { PROGRESS_COLUMNS, progressMap, summarize, type ProgressRow } from '../../lib/progress'
import { supabase } from '../../lib/supabase'
import EpisodePanel, { type LearningEpisode } from '../../components/student/EpisodePanel'
import { Icon } from '../../components/student/icons'
import { Badge, Button, buttonStyles, EmptyState, ErrorPanel, ProgressBar, Skeleton } from '../../components/ui'

async function loadLearning(unitId: string, userId: string) {
  const [unit, episodes] = await Promise.all([
    supabase
      .from('units')
      .select('id, code, title, courses!units_course_id_fkey(name)')
      .eq('id', unitId)
      .eq('is_published', true)
      .maybeSingle()
      .then(unwrapMaybe),
    supabase
      .from('episodes')
      .select(
        'id, title, description, position, duration_seconds, video_resources(id, title, source_type, youtube_video_id, external_url, storage_path, position)',
      )
      .eq('unit_id', unitId)
      .eq('is_published', true)
      .order('position')
      .order('position', { referencedTable: 'video_resources' })
      .then(unwrap),
  ])

  const progress =
    episodes.length === 0
      ? []
      : unwrap(
          await supabase
            .from('learning_progress')
            .select(PROGRESS_COLUMNS)
            .eq('user_id', userId)
            .in(
              'episode_id',
              episodes.map((episode) => episode.id),
            ),
        )

  return { unit, episodes: episodes satisfies LearningEpisode[], progress }
}

export default function UnitLearningPage() {
  const { unitId = '', episodeId } = useParams()
  const [searchParams] = useSearchParams()
  const startParam = Number(searchParams.get('t'))
  const startAt = Number.isFinite(startParam) && startParam > 0 ? Math.floor(startParam) : null
  const { user } = useAuth()
  const userId = user?.id ?? ''

  const { data, error, loading, reload } = useAsyncData(() => loadLearning(unitId, userId), [unitId, userId])
  const enrolments = useUnitEnrolments()
  const enrolled = enrolments.enrolledIds.has(unitId)

  // Rows saved while this page is open overlay what was loaded, so the list updates without refetching.
  const [saved, setSaved] = useState<Map<string, ProgressRow>>(new Map())
  const handleSaved = useCallback((row: ProgressRow) => {
    setSaved((current) => new Map(current).set(row.episode_id, row))
  }, [])

  const progress = useMemo(() => {
    const merged = progressMap(data?.progress ?? [])
    for (const [id, row] of saved) merged.set(id, row)
    return merged
  }, [data, saved])

  if (error) return <ErrorPanel message={error} onRetry={reload} />

  if ((loading && !data) || enrolments.loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-16" />
        <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <Skeleton className="aspect-video" />
          <Skeleton className="h-96" />
        </div>
      </div>
    )
  }

  if (!data) return null

  if (!data.unit) {
    return (
      <EmptyState
        title="Unit not found"
        action={
          <Link to="/app/units" className={buttonStyles.primary}>
            Browse units
          </Link>
        }
      >
        This unit does not exist or is not published.
      </EmptyState>
    )
  }

  const { unit, episodes } = data

  if (!enrolled) {
    return (
      <EmptyState
        title={`Enrol to start ${unit.code}`}
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <Button loading={enrolments.isPending(unit.id)} onClick={() => void enrolments.enrol(unit.id)}>
              Enrol in this unit
            </Button>
            <Link to={`/app/units/${unit.id}`} className={buttonStyles.secondary}>
              View unit details
            </Link>
          </div>
        }
      >
        {enrolments.actionError ?? 'You need to be enrolled in a unit to watch its episodes and save your progress.'}
      </EmptyState>
    )
  }

  if (episodes.length === 0) {
    return (
      <EmptyState
        title="No episodes yet"
        action={
          <Link to="/app/my-units" className={buttonStyles.primary}>
            Back to my units
          </Link>
        }
      >
        Episodes for {unitLabel(unit.code, unit.title)} will appear here once they are published.
      </EmptyState>
    )
  }

  // /learn without an episode id: open the first unfinished episode.
  if (!episodeId) {
    const target = episodes.find((episode) => progress.get(episode.id)?.status !== 'COMPLETED') ?? episodes[0]
    return <Navigate to={`/app/units/${unit.id}/learn/${target.id}`} replace />
  }

  const index = episodes.findIndex((episode) => episode.id === episodeId)
  if (index === -1) {
    return (
      <EmptyState
        title="Episode not found"
        action={
          <Link to={`/app/units/${unit.id}`} className={buttonStyles.primary}>
            Back to the unit
          </Link>
        }
      >
        This episode does not exist or has not been published.
      </EmptyState>
    )
  }

  const current = episodes[index]
  const summary = summarize(
    episodes.map((episode) => episode.id),
    progress,
  )

  return (
    <div>
      <nav aria-label="Breadcrumb" className="mb-4 text-sm">
        <Link to="/app/my-units" className="text-electric hover:underline">
          My units
        </Link>
        <span className="mx-2 text-muted">/</span>
        <Link to={`/app/units/${unit.id}`} className="text-electric hover:underline">
          {unit.code}
        </Link>
      </nav>

      <h1 className="font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
        {unitLabel(unit.code, unit.title)}
      </h1>
      {unit.courses?.name && <p className="mt-1 text-muted">{unit.courses.name}</p>}

      <div className="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <EpisodePanel
          key={current.id}
          userId={userId}
          unitId={unit.id}
          episode={current}
          progress={progress.get(current.id)}
          previousId={episodes[index - 1]?.id ?? null}
          nextId={episodes[index + 1]?.id ?? null}
          onSaved={handleSaved}
          startAt={startAt}
        />

        <aside
          aria-label="Episodes in this unit"
          className="h-fit rounded-2xl border border-line bg-charcoal xl:sticky xl:top-24 xl:max-h-[calc(100vh-8rem)] xl:overflow-y-auto"
        >
          <div className="border-b border-line p-5">
            <h2 className="font-display text-lg font-bold tracking-tight">Episodes</h2>
            <div className="mb-1.5 mt-3 flex justify-between text-sm text-muted">
              <span>
                {summary.completed} of {summary.total} completed
              </span>
              <span>{summary.percent}%</span>
            </div>
            <ProgressBar value={summary.percent} label="Unit progress" />
          </div>

          <ol>
            {episodes.map((episode) => {
              const row = progress.get(episode.id)
              const isCurrent = episode.id === current.id
              return (
                <li key={episode.id}>
                  <Link
                    to={`/app/units/${unit.id}/learn/${episode.id}`}
                    aria-current={isCurrent ? 'page' : undefined}
                    className={`flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-raised/60 ${
                      isCurrent ? 'bg-raised shadow-[inset_3px_0_0_var(--color-electric)]' : ''
                    }`}
                  >
                    <span
                      className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                        row?.status === 'COMPLETED' ? 'bg-success/15 text-success' : 'bg-navy text-muted'
                      }`}
                    >
                      {row?.status === 'COMPLETED' ? <Icon name="check" className="size-3.5" /> : episode.position}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${isCurrent ? 'font-semibold' : 'font-medium'}`}>
                        {episode.title}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                        {episode.duration_seconds ? <span>{formatMinutes(episode.duration_seconds)}</span> : null}
                        {row?.status === 'COMPLETED' && <Badge tone="success">Completed</Badge>}
                        {row?.status === 'IN_PROGRESS' && <Badge tone="info">{row.progress_percent}%</Badge>}
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ol>
        </aside>
      </div>
    </div>
  )
}
