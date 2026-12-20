import { useMemo } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { useActiveModule, moduleIsComplete } from '../../context/ModuleContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useUnitEnrolments } from '../../hooks/useUnitEnrolments'
import { progressMap, summarize } from '../../lib/progress'
import { loadEnrolledLearning } from '../../lib/studentData'
import EnrolButton from '../../components/student/EnrolButton'
import UnitCard from '../../components/student/UnitCard'
import ModuleSwitcher from '../../components/student/ModuleSwitcher'
import { Alert, buttonStyles, EmptyState, ErrorPanel, PageHeader, Skeleton } from '../../components/ui'

export default function MyUnitsPage() {
  const { user } = useAuth()
  const module = useActiveModule()
  const complete = moduleIsComplete(module.selection)
  const userId = user?.id ?? ''
  const { data, error, loading, reload } = useAsyncData(() => loadEnrolledLearning(userId), [userId])
  const enrolments = useUnitEnrolments()

  const cards = useMemo(() => {
    if (!data || !complete) return []
    const byEpisode = progressMap(data.progress)
    return data.units
      .filter((unit) => unit.course_id === module.selection.courseId && unit.year_of_study === module.selection.year && unit.semester === module.selection.semester)
      .filter((unit) => enrolments.loading || enrolments.enrolledIds.has(unit.id))
      .map((unit) => {
        const ids = data.episodes.filter((episode) => episode.unit_id === unit.id).map((episode) => episode.id)
        return { unit, summary: summarize(ids, byEpisode), started: ids.some((id) => byEpisode.has(id)), hasEpisodes: ids.length > 0, episodeCount: ids.length }
      })
  }, [data, complete, module.selection, enrolments.enrolledIds, enrolments.loading])

  return <div>
    <PageHeader title="My units" description="Your enrolled units, separated by the active university, course, year and semester." actions={<Link to="/app/units" className={buttonStyles.secondary}>Browse units</Link>} />
    <ModuleSwitcher />
    {enrolments.actionError && <Alert tone="error" className="mb-4">{enrolments.actionError}</Alert>}
    {error && <ErrorPanel message={error} onRetry={reload} />}
    {loading && !data && <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[0,1,2].map((n) => <Skeleton key={n} className="h-60" />)}</div>}
    {!complete && <EmptyState title="Select your module">Choose a university and course above to view your enrolled units.</EmptyState>}
    {complete && data && cards.length === 0 && <EmptyState title="No enrolled units in this module" action={<Link to="/app/units" className={buttonStyles.primary}>Browse this module</Link>}>Enrol in units from this exact module and they will appear here.</EmptyState>}
    {cards.length > 0 && <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{cards.map(({unit,summary,started,hasEpisodes,episodeCount}) => <li key={unit.id}>
      <UnitCard enrolled unit={unit} progress={summary} footer={<>
        <span className="mr-auto text-xs text-muted">{episodeCount} {episodeCount === 1 ? 'episode' : 'episodes'}</span>
        {hasEpisodes ? <Link to={`/app/units/${unit.id}/learn`} className={buttonStyles.primary}>{started ? 'Continue' : 'Start learning'}</Link> : <span className="text-sm text-muted">No episodes yet</span>}
        <EnrolButton enrolled pending={enrolments.isPending(unit.id)} onEnrol={() => void enrolments.enrol(unit.id)} onUnenrol={() => void enrolments.unenrol(unit.id)} />
      </>} />
    </li>)}</ul>}
  </div>
}
