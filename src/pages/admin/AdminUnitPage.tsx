import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { useAdminActions } from '../../hooks/useAdminActions'
import { useAsyncData } from '../../hooks/useAsyncData'
import { ensure, unwrapMaybe } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import EpisodeManager from '../../components/admin/EpisodeManager'
import ImageUploadField from '../../components/admin/ImageUploadField'
import {
  Alert,
  Button,
  buttonStyles,
  EmptyState,
  ErrorPanel,
  PageHeader,
  Skeleton,
  TextAreaField,
  TextField,
  Toggle,
} from '../../components/ui'

async function loadUnit(unitId: string) {
  const unit = await supabase
    .from('units')
    .select('id, university_id, course_id, code, title, description, year_of_study, semester, position, is_published, thumbnail_path')
    .eq('id', unitId)
    .maybeSingle()
    .then(unwrapMaybe)
  return { unit }
}

export default function AdminUnitPage() {
  const { unitId = '' } = useParams()
  const { data, error, loading, reload } = useAsyncData(() => loadUnit(unitId), [unitId])
  const actions = useAdminActions()

  const [code, setCode] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [position, setPosition] = useState('0')
  const [published, setPublished] = useState(false)
  const [thumbnail, setThumbnail] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [savedNotice, setSavedNotice] = useState(false)

  useEffect(() => {
    if (!data?.unit) return
    setCode(data.unit.code)
    setTitle(data.unit.title)
    setDescription(data.unit.description ?? '')
    setPosition(String(data.unit.position))
    setPublished(data.unit.is_published)
    setThumbnail(data.unit.thumbnail_path)
  }, [data?.unit])

  if (error) return <ErrorPanel message={error} onRetry={reload} />
  if (loading && !data) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-24" />
        <Skeleton className="h-96" />
      </div>
    )
  }
  if (!data) return null

  if (!data.unit) {
    return (
      <EmptyState
        title="Unit not found"
        action={
          <Link to="/admin/units" className={buttonStyles.primary}>
            Back to units
          </Link>
        }
      >
        It may have been deleted.
      </EmptyState>
    )
  }

  const { unit } = data
  const label = `${unit.code} ${unit.title}`

  async function saveUnit(event: FormEvent) {
    event.preventDefault()
    setSavedNotice(false)
    const found: Record<string, string> = {}
    if (!code.trim()) found.code = 'Enter a unit code.'
    if (!title.trim()) found.title = 'Enter a unit title.'
    const order = Number(position)
    if (!Number.isInteger(order) || order < 0) found.position = 'Enter a whole number of 0 or higher.'
    setFieldErrors(found)
    if (Object.keys(found).length > 0) return

    const values = {
      code: code.trim(),
      title: title.trim(),
      description: description.trim() || null,
      position: order,
      is_published: published,
      thumbnail_path: thumbnail,
    }

    const done = await actions.run(
      async () => ensure(await supabase.from('units').update(values).eq('id', unit.id)),
      () => ({
        action: 'Updated unit',
        entityType: 'unit',
        entityId: unit.id,
        details: { label: `${values.code} ${values.title}` },
      }),
    )

    if (done !== null) {
      setSavedNotice(true)
      reload()
    }
  }

  return (
    <div>
      <nav aria-label="Breadcrumb" className="mb-4 text-sm">
        <Link to="/admin/units" className="text-electric hover:underline">
          Units and episodes
        </Link>
        <span className="mx-2 text-muted">/</span>
        <span className="text-muted">{unit.code}</span>
      </nav>

      <PageHeader title={`${unit.code} \u2013 ${unit.title}`} description="Edit the unit's details, then manage its episodes and videos." />

      <div className="grid gap-8 xl:grid-cols-[26rem_minmax(0,1fr)]">
        <section aria-labelledby="unit-details" className="h-fit rounded-2xl border border-line bg-charcoal p-6">
          <h2 id="unit-details" className="mb-4 font-display text-xl font-bold tracking-tight">
            Unit details
          </h2>

          <div className="mb-4 rounded-xl border border-electric/30 bg-electric/5 p-3 text-xs text-muted">
            Locked module: Year {unit.year_of_study} — Semester {unit.semester}
          </div>

          {actions.error && (
            <Alert tone="error" className="mb-4">
              {actions.error}
            </Alert>
          )}

          {savedNotice && (
            <p role="status" className="mb-4 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm text-success">
              Unit saved.
            </p>
          )}

          <form onSubmit={(event) => void saveUnit(event)} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Unit code"
                value={code}
                error={fieldErrors.code}
                onChange={(event) => setCode(event.target.value)}
              />
              <TextField
                label="Unit title"
                value={title}
                error={fieldErrors.title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>

            <TextAreaField
              label="Description (optional)"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />

            <TextField
              label="List position"
              value={position}
              error={fieldErrors.position}
              onChange={(event) => setPosition(event.target.value)}
            />

            <ImageUploadField
              label="Unit thumbnail"
              folder="units"
              value={thumbnail}
              onChange={setThumbnail}
              disabled={actions.busy}
            />

            <Toggle
              label="Published"
              description="Students only see published units."
              checked={published}
              onChange={setPublished}
            />

            <div className="flex justify-end gap-3 pt-2">
              <Button type="submit" loading={actions.busy}>
                Save unit
              </Button>
            </div>
          </form>
        </section>

        <EpisodeManager unitId={unit.id} unitLabel={label} />
      </div>
    </div>
  )
}
