import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { useActiveModule, moduleIsComplete } from '../../context/ModuleContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { formatMinutes, unitLabel } from '../../lib/format'
import { progressMap } from '../../lib/progress'
import { loadEnrolledLearning } from '../../lib/studentData'
import ModuleSwitcher from '../../components/student/ModuleSwitcher'
import EpisodeStatusBadge from '../../components/student/EpisodeStatusBadge'
import { EmptyState, ErrorPanel, PageHeader, Skeleton } from '../../components/ui'

type Filter = 'all' | 'new' | 'progress' | 'completed'

export default function AllEpisodesPage() {
  const { user } = useAuth()
  const module = useActiveModule()
  const complete = moduleIsComplete(module.selection)
  const userId = user?.id ?? ''
  const { data, error, loading, reload } = useAsyncData(() => loadEnrolledLearning(userId), [userId])
  const [filter, setFilter] = useState<Filter>('all')

  const rows = useMemo(() => {
    if (!data || !complete) return []
    const unitMap = new Map(data.units.filter((u) => u.course_id === module.selection.courseId && u.year_of_study === module.selection.year && u.semester === module.selection.semester).map((u) => [u.id, u]))
    const progress = progressMap(data.progress)
    return data.episodes.filter((ep) => unitMap.has(ep.unit_id)).map((episode) => {
      const unit = unitMap.get(episode.unit_id)!
      const status = progress.get(episode.id)
      return { episode, unit, status }
    }).filter(({status}) => filter === 'all' || (filter === 'new' && !status) || (filter === 'progress' && status?.status === 'IN_PROGRESS') || (filter === 'completed' && status?.status === 'COMPLETED'))
  }, [data, complete, module.selection, filter])

  return <div>
    <PageHeader title="All episodes" description="Published episodes from units in your active module only." />
    <ModuleSwitcher />
    <div className="mb-5 flex flex-wrap gap-2">{(['all','new','progress','completed'] as Filter[]).map((value) => <button key={value} type="button" onClick={() => setFilter(value)} className={`rounded-full border px-4 py-2 text-sm ${filter===value?'border-electric bg-electric/10 text-ink':'border-line text-muted'}`}>{value==='all'?'All':value==='new'?'Not started':value==='progress'?'In progress':'Completed'}</button>)}</div>
    {error && <ErrorPanel message={error} onRetry={reload} />}
    {loading && !data && <div className="space-y-3"><Skeleton className="h-20"/><Skeleton className="h-20"/></div>}
    {!complete && <EmptyState title="Select your module">Choose a university and course to view its episodes.</EmptyState>}
    {complete && rows.length===0 && <EmptyState title="No episodes in this module">Published episodes from this module will appear here.</EmptyState>}
    {rows.length>0 && <ul className="space-y-3">{rows.map(({episode,unit,status})=><li key={episode.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-charcoal p-4">
      <div className="min-w-0 flex-1"><p className="font-semibold">{episode.title}</p><p className="mt-1 text-sm text-muted">{unitLabel(unit.code,unit.title)} · {formatMinutes(episode.duration_seconds)}</p></div>
      <EpisodeStatusBadge status={status?.status ?? 'NOT_STARTED'} />
      <Link to={`/app/units/${unit.id}/learn/${episode.id}`} className="rounded-xl border border-line px-4 py-2 text-sm font-semibold hover:bg-raised">Open episode</Link>
    </li>)}</ul>}
  </div>
}
