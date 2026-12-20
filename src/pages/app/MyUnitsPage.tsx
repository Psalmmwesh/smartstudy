import { useMemo } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useUnitEnrolments } from '../../hooks/useUnitEnrolments'
import { progressMap, summarize } from '../../lib/progress'
import { loadEnrolledLearning } from '../../lib/studentData'
import EnrolButton from '../../components/student/EnrolButton'
import UnitCard from '../../components/student/UnitCard'
import { Alert, buttonStyles, EmptyState, ErrorPanel, PageHeader, Skeleton } from '../../components/ui'

export default function MyUnitsPage() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const { data, error, loading, reload } = useAsyncData(() => loadEnrolledLearning(userId), [userId])
  const enrolments = useUnitEnrolments()

  const cards = useMemo(() => {
    if (!data) return []
    const byEpisode = progressMap(data.progress)
    return data.units
      .filter((unit) => enrolments.loading || enrolments.enrolledIds.has(unit.id))
      .map((unit) => {
        const ids = data.episodes.filter((episode) => episode.unit_id === unit.id).map((episode) => episode.id)
        const started = ids.some((id) => byEpisode.has(id))
        return { unit, summary: summarize(ids, byEpisode), started, hasEpisodes: ids.length > 0 }
      })
  }, [data, enrolments.enrolledIds, enrolments.loading])

  return (
    <div>
      <PageHeader
        title="My units"
        description="The units you are enrolled in, with your progress in each one."
        actions={
          <Link to="/app/units" className={buttonStyles.secondary}>
            Browse more units
          </Link>
        }
      />

      {enrolments.actionError && (
        <Alert tone="error" className="mb-4">
          {enrolments.actionError}
        </Alert>
      )}

      {error && <ErrorPanel message={error} onRetry={reload} />}

      {loading && !data && (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-60" />
          ))}
        </div>
      )}

      {data && cards.length === 0 && (
        <EmptyState
          title="You are not enrolled in any units"
          action={
            <Link to="/app/units" className={buttonStyles.primary}>
              Browse units
            </Link>
          }
        >
          Enrol in a unit and it will show up here, with a shortcut to continue where you stopped.
        </EmptyState>
      )}

      {cards.length > 0 && (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map(({ unit, summary, started, hasEpisodes }) => (
            <li key={unit.id}>
              <UnitCard
                enrolled
                unit={unit}
                progress={summary}
                footer={
                  <>
                    {hasEpisodes ? (
                      <Link to={`/app/units/${unit.id}/learn`} className={buttonStyles.primary}>
                        {started ? 'Continue' : 'Start learning'}
                      </Link>
                    ) : (
                      <span className="text-sm text-muted">No episodes yet</span>
                    )}
                    <EnrolButton
                      enrolled
                      pending={enrolments.isPending(unit.id)}
                      onEnrol={() => void enrolments.enrol(unit.id)}
                      onUnenrol={() => void enrolments.unenrol(unit.id)}
                    />
                  </>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
