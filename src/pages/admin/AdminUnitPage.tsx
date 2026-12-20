import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useAsyncData } from '../../hooks/useAsyncData'
import { unwrap, unwrapMaybe } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import EpisodeManager from '../../components/admin/EpisodeManager'
import UnitForm from '../../components/admin/UnitForm'
import { buttonStyles, EmptyState, ErrorPanel, PageHeader, Skeleton } from '../../components/ui'

async function loadUnit(unitId: string) {
  const [courses, unit] = await Promise.all([
    supabase.from('courses').select('id, code, name').order('code').then(unwrap),
    supabase
      .from('units')
      .select('id, course_id, code, title, description, year_of_study, semester, position, is_published, thumbnail_path')
      .eq('id', unitId)
      .maybeSingle()
      .then(unwrapMaybe),
  ])
  return { courses, unit }
}

export default function AdminUnitPage() {
  const { unitId = '' } = useParams()
  const { data, error, loading, reload } = useAsyncData(() => loadUnit(unitId), [unitId])
  // Bumping the key remounts the form so it shows the freshly saved values.
  const [formKey, setFormKey] = useState(0)
  const [savedNotice, setSavedNotice] = useState(false)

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

  const { unit, courses } = data
  const label = `${unit.code} ${unit.title}`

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
          {savedNotice && (
            <p role="status" className="mb-4 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm text-success">
              Unit saved.
            </p>
          )}
          <UnitForm
            key={formKey}
            courses={courses}
            unit={unit}
            onCancel={() => setFormKey((value) => value + 1)}
            onSaved={() => {
              setSavedNotice(true)
              setFormKey((value) => value + 1)
              reload()
            }}
          />
        </section>

        <EpisodeManager unitId={unit.id} unitLabel={label} />
      </div>
    </div>
  )
}
