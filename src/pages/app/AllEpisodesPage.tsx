import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { formatMinutes, unitLabel } from '../../lib/format'
import { progressMap } from '../../lib/progress'
import { loadEnrolledLearning } from '../../lib/studentData'
import EpisodeStatusBadge from '../../components/student/EpisodeStatusBadge'
import { buttonStyles, EmptyState, ErrorPanel, PageHeader, Skeleton } from '../../components/ui'

type Filter = 'all' | 'new' | 'progress' | 'done'

const filters: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'Not started' },
  { id: 'progress', label: 'In progress' },
  { id: 'done', label: 'Completed' },
]

export default function AllEpisodesPage() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const { data, error, loading, reload } = useAsyncData(() => loadEnrolledLearning(userId), [userId])
  const [filter, setFilter] = useState<Filter>('all')

  const groups = useMemo(() => {
    if (!data) return []
    const byEpisode = progressMap(data.progress)

    return data.units
      .map((unit) => ({
        unit,
        episodes: data.episodes
          .filter((episode) => episode.unit_id === unit.id)
          .filter((episode) => {
            const status = byEpisode.get(episode.id)?.status
            if (filter === 'new') return !status
            if (filter === 'progress') return status === 'IN_PROGRESS'
            if (filter === 'done') return status === 'COMPLETED'
            return true
          })
          .map((episode) => ({ episode, progress: byEpisode.get(episode.id) })),
      }))
      .filter((group) => group.episodes.length > 0)
  }, [data, filter])

  return (
    <div>
      <PageHeader
        title="All episodes"
        description="Every published episode in the units you are enrolled in, grouped by unit."
      />

      {error && <ErrorPanel message={error} onRetry={reload} />}

      {loading && !data && (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      )}

      {data && data.units.length === 0 && (
        <EmptyState
          title="No episodes yet"
          action={
            <Link to="/app/units" className={buttonStyles.primary}>
              Browse units
            </Link>
          }
        >
          Enrol in a unit and its episodes will be listed here.
        </EmptyState>
      )}

      {data && data.units.length > 0 && (
        <>
          <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filter episodes by status">
            {filters.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={filter === option.id}
                onClick={() => setFilter(option.id)}
                className={`rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  filter === option.id
                    ? 'border-electric bg-electric/10 text-ink'
                    : 'border-line text-muted hover:text-ink'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {groups.length === 0 ? (
            <EmptyState title="No episodes in this view">Choose another status to see more episodes.</EmptyState>
          ) : (
            <div className="space-y-8">
              {groups.map(({ unit, episodes }) => (
                <section key={unit.id} aria-labelledby={`unit-${unit.id}`}>
                  <h2 id={`unit-${unit.id}`} className="font-display text-xl font-bold tracking-tight">
                    <Link to={`/app/units/${unit.id}`} className="hover:underline">
                      {unitLabel(unit.code, unit.title)}
                    </Link>
                  </h2>
                  <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-charcoal">
                    {episodes.map(({ episode, progress }) => (
                      <li key={episode.id}>
                        <Link
                          to={`/app/units/${unit.id}/learn/${episode.id}`}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-raised/60"
                        >
                          <p className="min-w-0 font-semibold">
                            <span className="mr-2 text-muted">{episode.position}.</span>
                            {episode.title}
                          </p>
                          <div className="flex items-center gap-3">
                            <EpisodeStatusBadge progress={progress} />
                            {episode.duration_seconds ? (
                              <span className="text-sm text-muted">{formatMinutes(episode.duration_seconds)}</span>
                            ) : null}
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
