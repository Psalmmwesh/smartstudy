import { Link, useParams } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useUnitEnrolments } from '../../hooks/useUnitEnrolments'
import { unwrap, unwrapMaybe } from '../../lib/db'
import { formatMinutes, unitLabel } from '../../lib/format'
import { PROGRESS_COLUMNS, progressMap, summarize } from '../../lib/progress'
import { thumbnailUrl } from '../../lib/storage'
import { supabase } from '../../lib/supabase'
import EnrolButton from '../../components/student/EnrolButton'
import EpisodeStatusBadge from '../../components/student/EpisodeStatusBadge'
import { Alert, Badge, buttonStyles, EmptyState, ErrorPanel, ProgressBar, Skeleton } from '../../components/ui'

async function loadUnit(unitId: string, userId: string) {
  const [unit, episodes] = await Promise.all([
    supabase
      .from('units')
      .select(
        'id, code, title, description, semester, year_of_study, thumbnail_path, courses!units_course_id_fkey(name, code, universities(name, short_name))',
      )
      .eq('id', unitId)
      .eq('is_published', true)
      .maybeSingle()
      .then(unwrapMaybe),
    supabase
      .from('episodes')
      .select('id, title, description, position, duration_seconds')
      .eq('unit_id', unitId)
      .eq('is_published', true)
      .order('position')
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

  return { unit, episodes, progress }
}

export default function UnitDetailPage() {
  const { unitId = '' } = useParams()
  const { user } = useAuth()
  const userId = user?.id ?? ''

  const { data, error, loading, reload } = useAsyncData(() => loadUnit(unitId, userId), [unitId, userId])
  const enrolments = useUnitEnrolments()
  const enrolled = enrolments.enrolledIds.has(unitId)

  if (error) return <ErrorPanel message={error} onRetry={reload} />

  if (loading && !data) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-40" />
        <Skeleton className="h-64" />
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
  const byEpisode = progressMap(data.progress)
  const summary = summarize(
    episodes.map((episode) => episode.id),
    byEpisode,
  )
  const totalSeconds = episodes.reduce((sum, episode) => sum + (episode.duration_seconds ?? 0), 0)
  const university = unit.courses?.universities?.short_name ?? unit.courses?.universities?.name
  const term = [
    unit.year_of_study ? `Year ${unit.year_of_study}` : null,
    unit.semester ? `Semester ${unit.semester}` : null,
  ].filter(Boolean)

  return (
    <div>
      <nav aria-label="Breadcrumb" className="mb-6 text-sm">
        <Link to="/app/units" className="text-electric hover:underline">
          Browse units
        </Link>
        <span className="mx-2 text-muted">/</span>
        <span className="text-muted">{unit.code}</span>
      </nav>

      <header className="overflow-hidden rounded-3xl border border-line bg-charcoal">
        {thumbnailUrl(unit.thumbnail_path) && (
          <img src={thumbnailUrl(unit.thumbnail_path) ?? ''} alt="" className="aspect-[16/6] w-full object-cover" />
        )}
        <div className="p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-navy px-2.5 py-1 text-sm font-semibold text-electric">{unit.code}</span>
          {enrolled && <Badge tone="success">Enrolled</Badge>}
        </div>

        <h1 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
          {unitLabel(unit.code, unit.title)}
        </h1>

        <p className="mt-3 text-muted">
          {[unit.courses?.name, university, ...term].filter(Boolean).join(', ')}
        </p>

        {unit.description && <p className="mt-5 max-w-3xl whitespace-pre-line leading-relaxed text-muted">{unit.description}</p>}

        {enrolments.actionError && (
          <Alert tone="error" className="mt-5">
            {enrolments.actionError}
          </Alert>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {enrolments.loading ? (
            <span className="text-sm text-muted">Checking enrolment</span>
          ) : (
            <>
              {enrolled && episodes.length > 0 && (
                <Link to={`/app/units/${unit.id}/learn`} className={buttonStyles.primary}>
                  {summary.completed > 0 || data.progress.length > 0 ? 'Continue learning' : 'Start learning'}
                </Link>
              )}
              <EnrolButton
                enrolled={enrolled}
                pending={enrolments.isPending(unit.id)}
                onEnrol={() => void enrolments.enrol(unit.id)}
                onUnenrol={() => void enrolments.unenrol(unit.id)}
              />
            </>
          )}
        </div>
        </div>
      </header>

      <section className="mt-10" aria-labelledby="episodes-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="episodes-heading" className="font-display text-2xl font-bold tracking-tight">
            Episodes
          </h2>
          <p className="text-sm text-muted">
            {episodes.length} {episodes.length === 1 ? 'episode' : 'episodes'}
            {totalSeconds > 0 ? `, ${formatMinutes(totalSeconds)} in total` : ''}
          </p>
        </div>

        {enrolled && episodes.length > 0 && (
          <div className="mt-4 max-w-md">
            <div className="mb-1.5 flex justify-between text-sm text-muted">
              <span>
                {summary.completed} of {summary.total} completed
              </span>
              <span>{summary.percent}%</span>
            </div>
            <ProgressBar value={summary.percent} label="Unit progress" />
          </div>
        )}

        {episodes.length === 0 ? (
          <div className="mt-4">
            <EmptyState title="No episodes yet">Episodes for this unit will appear here once they are published.</EmptyState>
          </div>
        ) : (
          <ol className="mt-4 divide-y divide-line rounded-2xl border border-line bg-charcoal">
            {episodes.map((episode) => (
              <li key={episode.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="font-semibold">
                    <span className="mr-2 text-muted">{episode.position}.</span>
                    {enrolled ? (
                      <Link to={`/app/units/${unit.id}/learn/${episode.id}`} className="hover:underline">
                        {episode.title}
                      </Link>
                    ) : (
                      episode.title
                    )}
                  </p>
                  {episode.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{episode.description}</p>}
                </div>
                <div className="flex items-center gap-3">
                  <EpisodeStatusBadge progress={byEpisode.get(episode.id)} />
                  {episode.duration_seconds ? (
                    <span className="text-sm text-muted">{formatMinutes(episode.duration_seconds)}</span>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        )}

        {!enrolled && episodes.length > 0 && !enrolments.loading && (
          <p className="mt-3 text-sm text-muted">Enrol in this unit to watch its episodes and track your progress.</p>
        )}
      </section>
    </div>
  )
}
