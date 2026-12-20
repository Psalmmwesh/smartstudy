import { useState, type FormEvent } from 'react'
import { useAdminActions } from '../../hooks/useAdminActions'
import { ensure } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import type { UnitRow } from '../../types/database'
import { Alert, Button, SelectField, TextAreaField, TextField, Toggle } from '../ui'
import ImageUploadField, { deleteThumbnail } from './ImageUploadField'

export type UnitFormValue = Pick<
  UnitRow,
  'id' | 'course_id' | 'code' | 'title' | 'description' | 'year_of_study' | 'semester' | 'position' | 'is_published' | 'thumbnail_path'
>

export type CourseOption = { id: string; code: string; name: string }

type Props = {
  courses: CourseOption[]
  /** The unit being edited, or null to create a new one. */
  unit: UnitFormValue | null
  defaultCourseId?: string
  onSaved: (unitId: string) => void
  onCancel: () => void
}

const YEARS = [1, 2, 3, 4, 5, 6]
const SEMESTERS = [1, 2, 3, 4]

export default function UnitForm({ courses, unit, defaultCourseId = '', onSaved, onCancel }: Props) {
  const actions = useAdminActions()
  const [courseId, setCourseId] = useState(unit?.course_id ?? defaultCourseId)
  const [code, setCode] = useState(unit?.code ?? '')
  const [title, setTitle] = useState(unit?.title ?? '')
  const [description, setDescription] = useState(unit?.description ?? '')
  const [year, setYear] = useState(unit?.year_of_study ? String(unit.year_of_study) : '')
  const [semester, setSemester] = useState(unit?.semester ? String(unit.semester) : '')
  const [position, setPosition] = useState(String(unit?.position ?? 0))
  const [published, setPublished] = useState(unit?.is_published ?? false)
  const [thumbnail, setThumbnail] = useState<string | null>(unit?.thumbnail_path ?? null)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const originalThumbnail = unit?.thumbnail_path ?? null

  async function cancel() {
    // An image uploaded during this edit but never saved would be left behind.
    if (thumbnail && thumbnail !== originalThumbnail) await deleteThumbnail(thumbnail)
    onCancel()
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const found: Record<string, string> = {}
    if (!courseId) found.course = 'Choose the course this unit belongs to.'
    if (!code.trim()) found.code = 'Enter the unit code, for example SPE 2301.'
    if (!title.trim()) found.title = 'Enter the unit title.'
    const order = Number(position)
    if (!Number.isInteger(order) || order < 0) found.position = 'Enter a whole number, 0 or higher.'
    setErrors(found)
    if (Object.keys(found).length > 0) return

    const values = {
      course_id: courseId,
      code: code.trim(),
      title: title.trim(),
      description: description.trim() || null,
      year_of_study: year ? Number(year) : null,
      semester: semester ? Number(semester) : null,
      position: order,
      is_published: published,
      thumbnail_path: thumbnail,
    }

    const id = await actions.run(
      async () => {
        if (unit) {
          ensure(await supabase.from('units').update(values).eq('id', unit.id))
          return unit.id
        }
        const result = await supabase.from('units').insert(values).select('id').single()
        ensure(result)
        return result.data!.id
      },
      (savedId) => ({
        action: unit ? 'Updated unit' : 'Created unit',
        entityType: 'unit',
        entityId: savedId,
        details: { label: `${values.code} ${values.title}`, published },
      }),
    )
    if (!id) return

    if (originalThumbnail && originalThumbnail !== thumbnail) await deleteThumbnail(originalThumbnail)
    onSaved(id)
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
      {actions.error && <Alert tone="error">{actions.error}</Alert>}

      <SelectField label="Course" value={courseId} error={errors.course} onChange={(event) => setCourseId(event.target.value)}>
        <option value="">Choose a course</option>
        {courses.map((course) => (
          <option key={course.id} value={course.id}>
            {course.code} {'\u2013'} {course.name}
          </option>
        ))}
      </SelectField>

      <div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
        <TextField label="Unit code" placeholder="SPE 2301" value={code} error={errors.code} onChange={(event) => setCode(event.target.value)} />
        <TextField label="Title" placeholder="Software Quality Assurance" value={title} error={errors.title} onChange={(event) => setTitle(event.target.value)} />
      </div>

      <TextAreaField label="Description (optional)" value={description} onChange={(event) => setDescription(event.target.value)} />

      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField label="Year of study" value={year} onChange={(event) => setYear(event.target.value)}>
          <option value="">Any</option>
          {YEARS.map((value) => (
            <option key={value} value={value}>Year {value}</option>
          ))}
        </SelectField>
        <SelectField label="Semester" value={semester} onChange={(event) => setSemester(event.target.value)}>
          <option value="">Any</option>
          {SEMESTERS.map((value) => (
            <option key={value} value={value}>Semester {value}</option>
          ))}
        </SelectField>
        <TextField label="List order" inputMode="numeric" value={position} error={errors.position} onChange={(event) => setPosition(event.target.value)} />
      </div>

      <ImageUploadField label="Unit thumbnail" folder="units" value={thumbnail} onChange={setThumbnail} disabled={actions.busy} />

      <Toggle label="Published" description="Students only see published units." checked={published} onChange={setPublished} />

      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <Button variant="ghost" onClick={() => void cancel()}>
          Cancel
        </Button>
        <Button type="submit" loading={actions.busy}>
          {unit ? 'Save unit' : 'Create unit'}
        </Button>
      </div>
    </form>
  )
}
