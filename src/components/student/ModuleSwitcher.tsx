import { useActiveModule, moduleIsComplete } from '../../context/ModuleContext'

const selectClass = 'min-w-0 rounded-xl border border-line bg-charcoal px-3 py-2.5 text-sm text-ink focus:border-electric focus:outline-none'

export default function ModuleSwitcher() {
  const module = useActiveModule()
  const complete = moduleIsComplete(module.selection)
  const label = complete && module.university && module.course
    ? `${module.university.name} • ${module.course.name} • Year ${module.selection.year} — Semester ${module.selection.semester}`
    : 'Choose your study module'

  return (
    <section className="mb-6 rounded-2xl border border-line bg-charcoal p-4 sm:p-5" aria-label="Active study module">
      <div className="mb-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">Active module</p>
        <h2 className="mt-1 font-display text-lg font-bold leading-snug">{label}</h2>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-xs font-medium text-muted">
          1. University
          <select className={`${selectClass} mt-1 w-full`} value={module.selection.universityId} onChange={(e) => module.setUniversity(e.target.value)}>
            <option value="">Select university</option>
            {module.universities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-muted">
          2. Course
          <select className={`${selectClass} mt-1 w-full`} value={module.selection.courseId} disabled={!module.selection.universityId} onChange={(e) => module.setCourse(e.target.value)}>
            <option value="">Select course</option>
            {module.courses.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-muted">
          3. Year of study
          <select className={`${selectClass} mt-1 w-full`} value={module.selection.year} disabled={!module.selection.courseId} onChange={(e) => module.setYear(Number(e.target.value))}>
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>Year {n}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-muted">
          4. Semester
          <select className={`${selectClass} mt-1 w-full`} value={module.selection.semester} disabled={!module.selection.courseId} onChange={(e) => module.setSemester(Number(e.target.value))}>
            {[1, 2].map((n) => <option key={n} value={n}>Semester {n}</option>)}
          </select>
        </label>
      </div>
      {!complete && <p className="mt-3 text-sm text-amber-300">Select a university and course to load a module. If these are missing, complete your profile first.</p>}
    </section>
  )
}
