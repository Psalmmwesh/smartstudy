import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useUnitEnrolments } from '../../hooks/useUnitEnrolments'
import { useActiveModule, moduleIsComplete } from '../../context/ModuleContext'
import { unwrap } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import EnrolButton from '../../components/student/EnrolButton'
import UnitCard from '../../components/student/UnitCard'
import ModuleSwitcher from '../../components/student/ModuleSwitcher'
import { Alert, EmptyState, ErrorPanel, PageHeader, Skeleton } from '../../components/ui'

async function loadModuleUnits(courseId: string, year: number, semester: number) {
  return unwrap(await supabase.from('units')
    .select('id,code,title,semester,year_of_study,course_id,thumbnail_path,courses!units_course_id_fkey(id,name,universities(name,short_name))')
    .eq('course_id', courseId).eq('year_of_study', year).eq('semester', semester)
    .eq('is_published', true).order('position').order('code'))
}

export default function BrowseUnitsPage() {
  const module = useActiveModule()
  const complete = moduleIsComplete(module.selection)
  const key = [module.selection.courseId, module.selection.year, module.selection.semester].join(':')
  const { data, error, loading, reload } = useAsyncData(
    () => complete ? loadModuleUnits(module.selection.courseId, module.selection.year, module.selection.semester) : Promise.resolve([]),
    [key, complete],
  )
  const enrolments = useUnitEnrolments()
  // Arrives from global search (?q=...). The text only narrows units that are already in the active module.
  const [params] = useSearchParams()
  const needle = (params.get('q') ?? '').trim().toLowerCase()
  const units = useMemo(
    () => (data ?? []).filter((unit) => !needle || `${unit.code} ${unit.title}`.toLowerCase().includes(needle)),
    [data, needle],
  )

  return <div>
    <PageHeader title="Browse units" description="Explore the units published for one university, course, year and semester module." />
    <ModuleSwitcher />
    {enrolments.actionError && <Alert tone="error" className="mb-4">{enrolments.actionError}</Alert>}
    {error && <ErrorPanel message={error} onRetry={reload} />}
    {loading && !data && <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[0,1,2].map((n) => <Skeleton key={n} className="h-56" />)}</div>}
    {!complete && <EmptyState title="Select your module">Choose a university and course above to view its units.</EmptyState>}
    {complete && data && units.length === 0 && (needle
      ? <EmptyState title="No units match your search">Nothing in this module matches &ldquo;{params.get('q')}&rdquo;. <Link to="/app/units" className="text-electric hover:underline">Show all units in this module</Link>.</EmptyState>
      : <EmptyState title="No units in this module yet">There are no published units for this exact year and semester.</EmptyState>)}
    {complete && units.length > 0 && <>
      <p className="mb-4 text-sm text-muted">{units.length} units in this module</p>
      <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {units.map((unit) => {
          const enrolled = enrolments.enrolledIds.has(unit.id)
          return <li key={unit.id}><UnitCard enrolled={enrolled} unit={{
            id: unit.id, code: unit.code, title: unit.title, semester: unit.semester, year_of_study: unit.year_of_study,
            courseName: unit.courses?.name ?? module.course?.name ?? null, thumbnailPath: unit.thumbnail_path,
            universityName: unit.courses?.universities?.short_name ?? unit.courses?.universities?.name ?? module.university?.name ?? null,
          }} footer={<>
            {enrolments.loading ? <span className="text-sm text-muted">Checking enrolment</span> : <EnrolButton enrolled={enrolled} pending={enrolments.isPending(unit.id)} onEnrol={() => void enrolments.enrol(unit.id)} onUnenrol={() => void enrolments.unenrol(unit.id)} />}
            <Link to={`/app/units/${unit.id}`} className="rounded-xl px-3 py-2 text-sm font-semibold text-electric hover:underline">View details</Link>
          </>} /></li>
        })}
      </ul>
    </>}
  </div>
}
