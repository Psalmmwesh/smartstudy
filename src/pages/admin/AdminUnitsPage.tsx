import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAdminActions } from '../../hooks/useAdminActions'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { ensure, unwrap } from '../../lib/db'
import { thumbnailUrl } from '../../lib/storage'
import { supabase } from '../../lib/supabase'
import Modal from '../../components/Modal'
import { Icon } from '../../components/student/icons'
import UnitForm from '../../components/admin/UnitForm'
import { deleteThumbnail } from '../../components/admin/ImageUploadField'
import { Alert, Badge, Button, ConfirmButton, EmptyState, ErrorPanel, PageHeader, SelectField, Skeleton, TextField } from '../../components/ui'

async function loadUnits() {
  const [courses, units] = await Promise.all([
    supabase.from('courses').select('id, code, name').order('code').then(unwrap),
    supabase
      .from('units')
      .select('id, course_id, code, title, description, year_of_study, semester, position, is_published, thumbnail_path, episodes(count)')
      .order('code')
      .then(unwrap),
  ])
  return { courses, units }
}

export default function AdminUnitsPage() {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useAsyncData(loadUnits, [])
  const actions = useAdminActions()

  const [query, setQuery] = useState('')
  const [courseId, setCourseId] = useState('')
  const [creating, setCreating] = useState(false)
  const search = useDebouncedValue(query.trim().toLowerCase(), 200)

  const courseName = useMemo(() => new Map((data?.courses ?? []).map((course) => [course.id, course.code])), [data])

  const visible = (data?.units ?? []).filter((unit) => {
    if (courseId && unit.course_id !== courseId) return false
    if (!search) return true
    return `${unit.code} ${unit.title}`.toLowerCase().includes(search)
  })

  async function togglePublished(unit: NonNullable<typeof data>['units'][number]) {
    const next = !unit.is_published
    const done = await actions.run(
      async () => ensure(await supabase.from('units').update({ is_published: next }).eq('id', unit.id)),
      () => ({
        action: next ? 'Published unit' : 'Unpublished unit',
        entityType: 'unit',
        entityId: unit.id,
        details: { label: `${unit.code} ${unit.title}` },
      }),
    )
    if (done !== null) reload()
  }

  async function remove(unit: NonNullable<typeof data>['units'][number]) {
    const done = await actions.run(
      async () => ensure(await supabase.from('units').delete().eq('id', unit.id)),
      () => ({
        action: 'Deleted unit',
        entityType: 'unit',
        entityId: unit.id,
        details: { label: `${unit.code} ${unit.title}` },
      }),
    )
    if (done !== null) {
      await deleteThumbnail(unit.thumbnail_path)
      reload()
    }
  }

  return (
    <div>
      <PageHeader
        title="Units and episodes"
        description="Create units, then open one to add episodes and videos. Students only see published units and episodes."
        actions={
          <Button onClick={() => setCreating(true)} disabled={(data?.courses.length ?? 0) === 0}>
            <Icon name="plus" className="size-4" />
            New unit
          </Button>
        }
      />

      {actions.error && (
        <Alert tone="error" className="mb-4">
          {actions.error}
        </Alert>
      )}

      {error ? (
        <ErrorPanel message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : data && data.courses.length === 0 ? (
        <EmptyState
          title="Add a course first"
          action={
            <Link to="/admin/catalog" className="rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white">
              Go to universities and courses
            </Link>
          }
        >
          Every unit belongs to a course.
        </EmptyState>
      ) : (
        <>
          <div className="mb-6 grid gap-4 rounded-2xl border border-line bg-charcoal p-5 sm:grid-cols-2">
            <TextField label="Search units" type="search" placeholder="Code or title" value={query} onChange={(event) => setQuery(event.target.value)} />
            <SelectField label="Course" value={courseId} onChange={(event) => setCourseId(event.target.value)}>
              <option value="">All courses</option>
              {data?.courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code} {'\u2013'} {course.name}
                </option>
              ))}
            </SelectField>
          </div>

          {visible.length === 0 ? (
            <EmptyState title={(data?.units.length ?? 0) === 0 ? 'No units yet' : 'No units match'}>
              {(data?.units.length ?? 0) === 0 ? 'Create the first unit to start adding episodes.' : 'Try a different search or course.'}
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {visible.map((unit) => {
                const image = thumbnailUrl(unit.thumbnail_path)
                const episodeCount = unit.episodes[0]?.count ?? 0
                return (
                  <li key={unit.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-charcoal p-4">
                    {image ? (
                      <img src={image} alt="" className="h-16 w-28 rounded-lg object-cover" />
                    ) : (
                      <div className="grid h-16 w-28 place-items-center rounded-lg bg-navy text-xs text-muted">No image</div>
                    )}
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="font-display text-lg font-bold leading-snug tracking-tight">
                        <Link to={`/admin/units/${unit.id}`} className="hover:underline">
                          {unit.code} {'\u2013'} {unit.title}
                        </Link>
                      </p>
                      <p className="text-sm text-muted">
                        {courseName.get(unit.course_id)}. {episodeCount} {episodeCount === 1 ? 'episode' : 'episodes'}
                      </p>
                    </div>
                    <Badge tone={unit.is_published ? 'success' : 'neutral'}>{unit.is_published ? 'Published' : 'Draft'}</Badge>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" className="!px-3 !py-1.5" disabled={actions.busy} onClick={() => void togglePublished(unit)}>
                        {unit.is_published ? 'Unpublish' : 'Publish'}
                      </Button>
                      <Link
                        to={`/admin/units/${unit.id}`}
                        className="inline-flex items-center gap-2 rounded-xl border border-line bg-charcoal px-3 py-1.5 text-sm font-semibold hover:bg-raised"
                      >
                        <Icon name="edit" className="size-4" />
                        Manage
                      </Link>
                      <ConfirmButton disabled={actions.busy} confirmLabel="Delete unit and its episodes" onConfirm={() => void remove(unit)}>
                        Delete
                      </ConfirmButton>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {creating && data && (
        <Modal title="New unit" onClose={() => setCreating(false)}>
          <div className="p-5">
            <UnitForm
              courses={data.courses}
              unit={null}
              defaultCourseId={courseId}
              onCancel={() => setCreating(false)}
              onSaved={(id) => navigate(`/admin/units/${id}`)}
            />
          </div>
        </Modal>
      )}
    </div>
  )
}
