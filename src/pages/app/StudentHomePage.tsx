import { Link } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { useActiveModule, moduleIsComplete } from '../../context/ModuleContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { loadEnrolledLearning } from '../../lib/studentData'
import { progressMap, summarize } from '../../lib/progress'
import ModuleSwitcher from '../../components/student/ModuleSwitcher'
import { buttonStyles, EmptyState, ErrorPanel, ProgressBar, Skeleton } from '../../components/ui'

export default function StudentHomePage() {
  const {user,profile}=useAuth()
  const module=useActiveModule()
  const complete=moduleIsComplete(module.selection)
  const {data,error,loading,reload}=useAsyncData(()=>loadEnrolledLearning(user?.id??''),[user?.id??''])
  const units=(data?.units??[]).filter(u=>u.course_id===module.selection.courseId&&u.year_of_study===module.selection.year&&u.semester===module.selection.semester)
  const episodeRows=(data?.episodes??[]).filter(e=>units.some(u=>u.id===e.unit_id))
  const progress=progressMap(data?.progress??[])
  const summary=summarize(episodeRows.map(e=>e.id),progress)
  const first=profile?.full_name?.split(' ')[0]??profile?.username??'there'
  return <div className="space-y-8">
    <div><h1 className="font-display text-3xl font-bold">Welcome back, {first}.</h1><p className="mt-2 text-muted">Your learning overview for the selected module.</p></div>
    <ModuleSwitcher/>
    {error&&<ErrorPanel message={error} onRetry={reload}/>}
    {loading&&!data&&<div className="grid gap-4 sm:grid-cols-3"><Skeleton className="h-28"/><Skeleton className="h-28"/><Skeleton className="h-28"/></div>}
    {!complete&&<EmptyState title="Choose your study module">Select your registered university and course to see your dashboard.</EmptyState>}
    {complete&&data&&<>
      <section className="grid gap-4 sm:grid-cols-3">
        {[{label:'Units in module',value:units.length},{label:'Published episodes',value:episodeRows.length},{label:'Completed episodes',value:episodeRows.filter(e=>progress.get(e.id)?.status==='COMPLETED').length}].map(k=><div key={k.label} className="rounded-2xl border border-line bg-charcoal p-5"><p className="text-sm text-muted">{k.label}</p><p className="mt-2 font-display text-3xl font-bold">{k.value}</p></div>)}
      </section>
      <section className="rounded-2xl border border-line bg-charcoal p-5"><div className="flex items-center justify-between"><h2 className="font-display text-xl font-bold">Module progress</h2><span className="text-sm font-semibold">{summary.percent}%</span></div><ProgressBar value={summary.percent} label="Module progress" className="mt-3"/><p className="mt-2 text-sm text-muted">{summary.completed} of {summary.total} episodes completed.</p></section>
      {units.length===0?<EmptyState title="No units in this module">Published units will appear when they are added.</EmptyState>:<section><div className="mb-3 flex items-center justify-between"><h2 className="font-display text-xl font-bold">Your module units</h2><Link to="/app/units" className={buttonStyles.secondary}>Browse module</Link></div><ul className="space-y-3">{units.map(u=><li key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-charcoal p-4"><div><p className="font-semibold">{u.code} — {u.title}</p><p className="text-xs text-muted">{episodeRows.filter(e=>e.unit_id===u.id).length} episodes</p></div><Link to={`/app/units/${u.id}`} className="text-sm font-semibold text-electric">Open unit</Link></li>)}</ul></section>}
    </>}
  </div>
}
