import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { unwrap } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import { Alert } from '../ui'

type University = { id: string; name: string }
type Course = { id: string; university_id: string; code: string; name: string }

const selectClass = 'mt-1 w-full rounded-xl border border-line bg-navy p-3 disabled:opacity-60'

/** Jump from the catalogue straight into one isolated university, course, year and semester module. */
export default function AdminModuleLauncher() {
  const [universities, setUniversities] = useState<University[]>([])
  const [courses, setCourses] = useState<Course[]>([])
  const [loadError, setLoadError] = useState(false)
  const [universityId, setUniversityId] = useState('')
  const [courseId, setCourseId] = useState('')
  const [year, setYear] = useState('1')
  const [semester, setSemester] = useState('1')

  useEffect(() => {
    let live = true
    Promise.all([
      supabase.from('universities').select('id, name').order('name').then(unwrap),
      supabase.from('courses').select('id, university_id, code, name').order('code').then(unwrap),
    ])
      .then(([universityRows, courseRows]) => {
        if (!live) return
        setUniversities(universityRows)
        setCourses(courseRows)
      })
      .catch(() => {
        if (live) setLoadError(true)
      })
    return () => {
      live = false
    }
  }, [])

  const available = courses.filter((course) => course.university_id === universityId)
  const ready = Boolean(universityId && courseId && available.some((course) => course.id === courseId))
  const target = `/admin/units?${new URLSearchParams({ university: universityId, course: courseId, year, semester })}`

  return (
    <section aria-labelledby="module-launcher-heading" className="my-6 rounded-2xl border border-line bg-charcoal p-5">
      <h2 id="module-launcher-heading" className="font-display text-xl font-bold">
        Open a unit module
      </h2>
      <p className="mt-1 text-sm text-muted">
        Choose the full hierarchy to manage the units and episodes of one year and semester.
      </p>

      {loadError && (
        <Alert tone="error" className="mt-3">
          The universities and courses could not be loaded. Refresh the page to try again.
        </Alert>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-sm">
          University
          <select
            className={selectClass}
            value={universityId}
            onChange={(event) => {
              setUniversityId(event.target.value)
              setCourseId('')
            }}
          >
            <option value="">Select university</option>
            {universities.map((university) => (
              <option key={university.id} value={university.id}>
                {university.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Course
          <select className={selectClass} value={courseId} disabled={!universityId} onChange={(event) => setCourseId(event.target.value)}>
            <option value="">Select course</option>
            {available.map((course) => (
              <option key={course.id} value={course.id}>
                {course.code} {'\u2013'} {course.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Year
          <select className={selectClass} value={year} onChange={(event) => setYear(event.target.value)}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                Year {n}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Semester
          <select className={selectClass} value={semester} onChange={(event) => setSemester(event.target.value)}>
            {[1, 2].map((n) => (
              <option key={n} value={n}>
                Semester {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      {ready ? (
        <Link to={target} className="mt-4 inline-flex rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white">
          Open this module in the unit builder
        </Link>
      ) : (
        <p className="mt-3 text-sm text-muted">Select a university and one of its courses to continue.</p>
      )}
    </section>
  )
}
