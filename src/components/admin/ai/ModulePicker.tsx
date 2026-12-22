import { useAsyncData } from '../../../hooks/useAsyncData'
import { unwrap } from '../../../lib/db'
import { unitLabel } from '../../../lib/format'
import { supabase } from '../../../lib/supabase'
import { SelectField } from '../../ui'

export type ModulePick = {
  universityId: string
  courseId: string
  year: number
  semester: number
  unitId: string
}

export const emptyPick: ModulePick = { universityId: '', courseId: '', year: 1, semester: 1, unitId: '' }

const YEARS = [1, 2, 3, 4]
const SEMESTERS = [1, 2]

/** University -> Course -> Year -> Semester -> Unit. Choosing a higher level clears the levels below it. */
export default function ModulePicker({ value, onChange }: { value: ModulePick; onChange: (next: ModulePick) => void }) {
  const universities = useAsyncData(
    async () => unwrap(await supabase.from('universities').select('id, name, short_name').order('name')),
    [],
  )
  const courses = useAsyncData(
    async () =>
      value.universityId
        ? supabase.from('courses').select('id, code, name').eq('university_id', value.universityId).order('code').then(unwrap)
        : [],
    [value.universityId],
  )
  const units = useAsyncData(
    async () =>
      value.courseId
        ? supabase
            .from('units')
            .select('id, code, title')
            .eq('course_id', value.courseId)
            .eq('year_of_study', value.year)
            .eq('semester', value.semester)
            .order('position')
            .order('code')
            .then(unwrap)
        : [],
    [value.courseId, value.year, value.semester],
  )

  const loadError = universities.error ?? courses.error ?? units.error

  return (
    <div className="rounded-2xl border border-line bg-charcoal p-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <SelectField
          label="University"
          value={value.universityId}
          onChange={(event) => onChange({ ...emptyPick, universityId: event.target.value })}
        >
          <option value="">Choose a university</option>
          {(universities.data ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.short_name ?? item.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Course"
          value={value.courseId}
          disabled={!value.universityId}
          onChange={(event) => onChange({ ...emptyPick, universityId: value.universityId, courseId: event.target.value })}
        >
          <option value="">Choose a course</option>
          {(courses.data ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.code} {'\u2013'} {item.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Year of study"
          value={value.year}
          disabled={!value.courseId}
          onChange={(event) => onChange({ ...value, year: Number(event.target.value), unitId: '' })}
        >
          {YEARS.map((year) => (
            <option key={year} value={year}>
              Year {year}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Semester"
          value={value.semester}
          disabled={!value.courseId}
          onChange={(event) => onChange({ ...value, semester: Number(event.target.value), unitId: '' })}
        >
          {SEMESTERS.map((semester) => (
            <option key={semester} value={semester}>
              Semester {semester}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Unit"
          value={value.unitId}
          disabled={!value.courseId}
          onChange={(event) => onChange({ ...value, unitId: event.target.value })}
          hint={value.courseId && !units.loading && (units.data ?? []).length === 0 ? 'No units in this semester yet.' : undefined}
        >
          <option value="">Choose a unit</option>
          {(units.data ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {unitLabel(item.code, item.title)}
            </option>
          ))}
        </SelectField>
      </div>
      {loadError && <p className="mt-3 text-sm text-danger">{loadError}</p>}
    </div>
  )
}
