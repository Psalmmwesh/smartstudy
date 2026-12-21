
import { useState, type FormEvent } from 'react'
import { useAdminActions } from '../../hooks/useAdminActions'
import { useAsyncData } from '../../hooks/useAsyncData'
import { ensure, unwrap } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import Modal from '../../components/Modal'
import AdminModuleLauncher from '../../components/admin/AdminModuleLauncher'
import { Icon } from '../../components/student/icons'
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  ErrorPanel,
  PageHeader,
  SelectField,
  Skeleton,
  TextAreaField,
  TextField,
  Toggle,
} from '../../components/ui'

async function loadCatalog() {
  const [universities, courses] = await Promise.all([
    supabase.from('universities').select('id, name, short_name, country, website, is_active').order('name').then(unwrap),
    supabase
      .from('courses')
      .select('id, university_id, code, name, description, duration_years, is_published')
      .order('code')
      .then(unwrap),
  ])
  return { universities, courses }
}

type Loaded = Awaited<ReturnType<typeof loadCatalog>>
type UniversityItem = Loaded['universities'][number]
type CourseItem = Loaded['courses'][number]

type UniversityDraft = { id: string | null; name: string; shortName: string; country: string; website: string; active: boolean }
type CourseDraft = {
  id: string | null
  universityId: string
  code: string
  name: string
  description: string
  years: string
  published: boolean
}

export default function AdminCatalogPage() {
  const { data, error, loading, reload } = useAsyncData(loadCatalog, [])
  const actions = useAdminActions()

  const [tab, setTab] = useState<'universities' | 'courses'>('universities')
  const [uniDraft, setUniDraft] = useState<UniversityDraft | null>(null)
  const [courseDraft, setCourseDraft] = useState<CourseDraft | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [universityFilter, setUniversityFilter] = useState('')

  function openUniversity(item?: UniversityItem) {
    setFieldErrors({})
    actions.clearError()
    setUniDraft({
      id: item?.id ?? null,
      name: item?.name ?? '',
      shortName: item?.short_name ?? '',
      country: item?.country ?? '',
      website: item?.website ?? '',
      active: item?.is_active ?? true,
    })
  }

  function openCourse(item?: CourseItem) {
    setFieldErrors({})
    actions.clearError()
    setCourseDraft({
      id: item?.id ?? null,
      universityId: item?.university_id ?? universityFilter,
      code: item?.code ?? '',
      name: item?.name ?? '',
      description: item?.description ?? '',
      years: item?.duration_years ? String(item.duration_years) : '',
      published: item?.is_published ?? false,
    })
  }

  async function saveUniversity(event: FormEvent) {
    event.preventDefault()
    if (!uniDraft) return
    const found: Record<string, string> = {}
    if (!uniDraft.name.trim()) found.name = 'Enter the university name.'
    const website = uniDraft.website.trim()
    if (website && !/^https?:\/\//i.test(website)) found.website = 'Start the address with https://'
    setFieldErrors(found)
    if (Object.keys(found).length > 0) return

    const values = {
      name: uniDraft.name.trim(),
      short_name: uniDraft.shortName.trim() || null,
      country: uniDraft.country.trim() || null,
      website: website || null,
      is_active: uniDraft.active,
    }
    const draft = uniDraft
    const saved = await actions.run(
      async () => {
        if (draft.id) {
          ensure(await supabase.from('universities').update(values).eq('id', draft.id))
          return draft.id
        }
        const result = await supabase.from('universities').insert(values).select('id').single()
        ensure(result)
        return result.data!.id
      },
      (id) => ({
        action: draft.id ? 'Updated university' : 'Added university',
        entityType: 'university',
        entityId: id,
        details: { label: values.name },
      }),
    )
    if (saved) {
      setUniDraft(null)
      reload()
    }
  }

  async function saveCourse(event: FormEvent) {
    event.preventDefault()
    if (!courseDraft) return
    const found: Record<string, string> = {}
    if (!courseDraft.universityId) found.universityId = 'Choose a university.'
    if (!courseDraft.code.trim()) found.code = 'Enter the course code.'
    if (!courseDraft.name.trim()) found.name = 'Enter the course name.'
    const years = courseDraft.years ? Number(courseDraft.years) : null
    if (years !== null && (!Number.isInteger(years) || years < 1 || years > 10)) {
      found.years = 'Enter a whole number from 1 to 10.'
    }
    setFieldErrors(found)
    if (Object.keys(found).length > 0) return

    const values = {
      university_id: courseDraft.universityId,
      code: courseDraft.code.trim(),
      name: courseDraft.name.trim(),
      description: courseDraft.description.trim() || null,
      duration_years: years,
      is_published: courseDraft.published,
    }
    const draft = courseDraft
    const saved = await actions.run(
      async () => {
        if (draft.id) {
          ensure(await supabase.from('courses').update(values).eq('id', draft.id))
          return draft.id
        }
        const result = await supabase.from('courses').insert(values).select('id').single()
        ensure(result)
        return result.data!.id
      },
      (id) => ({
        action: draft.id ? 'Updated course' : 'Added course',
        entityType: 'course',
        entityId: id,
        details: { label: `${values.code} ${values.name}` },
      }),
    )
    if (saved) {
      setCourseDraft(null)
      reload()
    }
  }

  async function toggleUniversity(item: UniversityItem) {
    const next = !item.is_active
    const done = await actions.run(
      async () => ensure(await supabase.from('universities').update({ is_active: next }).eq('id', item.id)),
      () => ({
        action: next ? 'Activated university' : 'Deactivated university',
        entityType: 'university',
        entityId: item.id,
        details: { label: item.name },
      }),
    )
    if (done !== null) reload()
  }

  async function toggleCourse(item: CourseItem) {
    const next = !item.is_published
    const done = await actions.run(
      async () => ensure(await supabase.from('courses').update({ is_published: next }).eq('id', item.id)),
      () => ({
        action: next ? 'Published course' : 'Unpublished course',
        entityType: 'course',
        entityId: item.id,
        details: { label: `${item.code} ${item.name}` },
      }),
    )
    if (done !== null) reload()
  }

  const universityName = new Map((data?.universities ?? []).map((item) => [item.id, item.name]))
  const shownCourses = (data?.courses ?? []).filter((item) => !universityFilter || item.university_id === universityFilter)

  return (
    <div>
      <PageHeader
        title="Universities and courses"
        description="Add institutions and programmes, and switch them on or off. Students only see active universities and published courses."
        actions={
          <Button onClick={() => (tab === 'universities' ? openUniversity() : openCourse())}>
            <Icon name="plus" className="size-4" />
            {tab === 'universities' ? 'Add university' : 'Add course'}
          </Button>
        }
      />

      <AdminModuleLauncher />

      <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Catalogue">
        {(['universities', 'courses'] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
              tab === id ? 'border-electric bg-electric/10 text-ink' : 'border-line text-muted hover:text-ink'
            }`}
          >
            {id === 'universities' ? 'Universities' : 'Courses'}
          </button>
        ))}
      </div>

      {actions.error && !uniDraft && !courseDraft && (
        <Alert tone="error" className="mb-4">
          {actions.error}
        </Alert>
      )}

      {error ? (
        <ErrorPanel message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : tab === 'universities' ? (
        (data?.universities.length ?? 0) === 0 ? (
          <EmptyState title="No universities yet">Add the first university so students can choose it when they register.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {data?.universities.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-charcoal p-5">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-display text-lg font-bold tracking-tight">
                    {item.name}
                    {item.short_name && <span className="ml-2 text-sm font-medium text-muted">({item.short_name})</span>}
                  </p>
                  <p className="text-sm text-muted">{[item.country, item.website].filter(Boolean).join('. ')}</p>
                </div>
                <Badge tone={item.is_active ? 'success' : 'neutral'}>{item.is_active ? 'Active' : 'Inactive'}</Badge>
                <div className="flex gap-2">
                  <Button variant="secondary" className="!px-3 !py-1.5" disabled={actions.busy} onClick={() => void toggleUniversity(item)}>
                    {item.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                  <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => openUniversity(item)}>
                    <Icon name="edit" className="size-4" />
                    Edit
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : (
        <>
          <SelectField
            className="mb-4 max-w-sm"
            label="University"
            value={universityFilter}
            onChange={(event) => setUniversityFilter(event.target.value)}
          >
            <option value="">All universities</option>
            {data?.universities.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </SelectField>

          {shownCourses.length === 0 ? (
            <EmptyState title="No courses here yet">Add a course so students can pick it and units can belong to it.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {shownCourses.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-charcoal p-5">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-display text-lg font-bold tracking-tight">
                      <span className="mr-2 rounded-md bg-navy px-2 py-0.5 text-sm text-electric">{item.code}</span>
                      {item.name}
                    </p>
                    <p className="text-sm text-muted">
                      {universityName.get(item.university_id)}
                      {item.duration_years ? `. ${item.duration_years} years` : ''}
                    </p>
                  </div>
                  <Badge tone={item.is_published ? 'success' : 'neutral'}>{item.is_published ? 'Published' : 'Hidden'}</Badge>
                  <div className="flex gap-2">
                    <Button variant="secondary" className="!px-3 !py-1.5" disabled={actions.busy} onClick={() => void toggleCourse(item)}>
                      {item.is_published ? 'Unpublish' : 'Publish'}
                    </Button>
                    <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => openCourse(item)}>
                      <Icon name="edit" className="size-4" />
                      Edit
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {uniDraft && (
        <Modal title={uniDraft.id ? 'Edit university' : 'Add university'} onClose={() => setUniDraft(null)}>
          <form onSubmit={(event) => void saveUniversity(event)} noValidate className="space-y-4 p-5">
            {actions.error && <Alert tone="error">{actions.error}</Alert>}
            <TextField label="Name" value={uniDraft.name} error={fieldErrors.name} onChange={(event) => setUniDraft({ ...uniDraft, name: event.target.value })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Short name (optional)" value={uniDraft.shortName} onChange={(event) => setUniDraft({ ...uniDraft, shortName: event.target.value })} />
              <TextField label="Country (optional)" value={uniDraft.country} onChange={(event) => setUniDraft({ ...uniDraft, country: event.target.value })} />
            </div>
            <TextField label="Website (optional)" type="url" placeholder="https://" value={uniDraft.website} error={fieldErrors.website} onChange={(event) => setUniDraft({ ...uniDraft, website: event.target.value })} />
            <Toggle label="Active" description="Inactive universities are hidden from registration and the public site." checked={uniDraft.active} onChange={(active) => setUniDraft({ ...uniDraft, active })} />
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => setUniDraft(null)}>Cancel</Button>
              <Button type="submit" loading={actions.busy}>Save university</Button>
            </div>
          </form>
        </Modal>
      )}

      {courseDraft && (
        <Modal title={courseDraft.id ? 'Edit course' : 'Add course'} onClose={() => setCourseDraft(null)}>
          <form onSubmit={(event) => void saveCourse(event)} noValidate className="space-y-4 p-5">
            {actions.error && <Alert tone="error">{actions.error}</Alert>}
            <SelectField label="University" value={courseDraft.universityId} error={fieldErrors.universityId} onChange={(event) => setCourseDraft({ ...courseDraft, universityId: event.target.value })}>
              <option value="">Choose a university</option>
              {data?.universities.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </SelectField>
            <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
              <TextField label="Code" placeholder="BSE" value={courseDraft.code} error={fieldErrors.code} onChange={(event) => setCourseDraft({ ...courseDraft, code: event.target.value })} />
              <TextField label="Name" value={courseDraft.name} error={fieldErrors.name} onChange={(event) => setCourseDraft({ ...courseDraft, name: event.target.value })} />
            </div>
            <TextAreaField label="Description (optional)" value={courseDraft.description} onChange={(event) => setCourseDraft({ ...courseDraft, description: event.target.value })} />
            <TextField label="Duration in years (optional)" inputMode="numeric" value={courseDraft.years} error={fieldErrors.years} onChange={(event) => setCourseDraft({ ...courseDraft, years: event.target.value })} />
            <Toggle label="Published" description="Hidden courses cannot be chosen at registration." checked={courseDraft.published} onChange={(published) => setCourseDraft({ ...courseDraft, published })} />
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => setCourseDraft(null)}>Cancel</Button>
              <Button type="submit" loading={actions.busy}>Save course</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
