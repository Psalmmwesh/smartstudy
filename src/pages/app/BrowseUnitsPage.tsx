import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useUnitEnrolments } from '../../hooks/useUnitEnrolments'
import { unwrap } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import EnrolButton from '../../components/student/EnrolButton'
import UnitCard from '../../components/student/UnitCard'
import { Alert, Button, EmptyState, ErrorPanel, PageHeader, Skeleton } from '../../components/ui'

type LibraryUnit = {
  id: string
  code: string
  title: string
  semester: number | null
  year_of_study: number | null
  course_id: string
  thumbnail_path: string | null
  courses: {
    id: string
    name: string
    code: string
    universities: { name: string; short_name: string | null } | null
  }
}

async function loadLibrary(): Promise<LibraryUnit[]> {
  return unwrap(
    await supabase
      .from('units')
      .select(
        'id, code, title, semester, year_of_study, course_id, thumbnail_path, courses!inner(id, name, code, universities(name, short_name))',
      )
      .eq('is_published', true)
      .order('code'),
  )
}

const selectClass =
  'rounded-xl border border-line bg-charcoal px-4 py-2.5 text-sm text-ink focus:border-electric focus:outline-none'

export default function BrowseUnitsPage() {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const courseId = params.get('course') ?? ''
  const semester = params.get('semester') ?? ''

  const { data: units, error, loading, reload } = useAsyncData(loadLibrary, [])
  const enrolments = useUnitEnrolments()

  function setParam(key: 'q' | 'course' | 'semester', value: string) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  }

  const courses = useMemo(() => {
    const map = new Map<string, string>()
    for (const unit of units ?? []) map.set(unit.courses.id, `${unit.courses.name} (${unit.courses.code})`)
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [units])

  const semesters = useMemo(
    () =>
      [...new Set((units ?? []).map((unit) => unit.semester).filter((value): value is number => value !== null))].sort(
        (a, b) => a - b,
      ),
    [units],
  )

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return (units ?? []).filter((unit) => {
      if (courseId && unit.course_id !== courseId) return false
      if (semester && unit.semester !== Number(semester)) return false
      if (!term) return true
      return `${unit.code} ${unit.title} ${unit.courses.name} ${unit.courses.code}`.toLowerCase().includes(term)
    })
  }, [units, query, courseId, semester])

  const hasFilters = Boolean(query || courseId || semester)

  return (
    <div>
      <PageHeader
        title="Browse units"
        description="Every published unit in one place. Enrol in the ones you are taking, independently of each other."
      />

      <div className="mb-6 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
        <div>
          <label htmlFor="unit-search" className="sr-only">
            Search units
          </label>
          <input
            id="unit-search"
            type="search"
            value={query}
            onChange={(event) => setParam('q', event.target.value)}
            placeholder="Search by code, title or programme"
            className="w-full rounded-xl border border-line bg-charcoal px-4 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-electric focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="course-filter" className="sr-only">
            Filter by programme
          </label>
          <select
            id="course-filter"
            value={courseId}
            onChange={(event) => setParam('course', event.target.value)}
            className={`${selectClass} w-full`}
          >
            <option value="">All programmes</option>
            {courses.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="semester-filter" className="sr-only">
            Filter by semester
          </label>
          <select
            id="semester-filter"
            value={semester}
            onChange={(event) => setParam('semester', event.target.value)}
            className={`${selectClass} w-full`}
          >
            <option value="">All semesters</option>
            {semesters.map((value) => (
              <option key={value} value={value}>
                Semester {value}
              </option>
            ))}
          </select>
        </div>

        <Button
          variant="ghost"
          disabled={!hasFilters}
          onClick={() => setParams({}, { replace: true })}
        >
          Clear filters
        </Button>
      </div>

      {enrolments.actionError && (
        <Alert tone="error" className="mb-4">
          {enrolments.actionError}
        </Alert>
      )}

      {error && <ErrorPanel message={error} onRetry={reload} />}

      {loading && !units && (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-56" />
          ))}
        </div>
      )}

      {units && (
        <>
          <p className="mb-4 text-sm text-muted" role="status" aria-live="polite">
            {filtered.length} {filtered.length === 1 ? 'unit' : 'units'}
            {hasFilters ? ' match your filters' : ' available'}
          </p>

          {filtered.length === 0 ? (
            <EmptyState
              title={hasFilters ? 'No units match your filters' : 'No units are published yet'}
              action={
                hasFilters ? (
                  <Button variant="secondary" onClick={() => setParams({}, { replace: true })}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            >
              {hasFilters
                ? 'Try a different search term, or choose all programmes and semesters.'
                : 'New units appear here as soon as your university publishes them.'}
            </EmptyState>
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((unit) => {
                const enrolled = enrolments.enrolledIds.has(unit.id)
                return (
                  <li key={unit.id}>
                    <UnitCard
                      enrolled={enrolled}
                      unit={{
                        id: unit.id,
                        code: unit.code,
                        title: unit.title,
                        semester: unit.semester,
                        year_of_study: unit.year_of_study,
                        courseName: unit.courses.name,
                        thumbnailPath: unit.thumbnail_path,
                        universityName: unit.courses.universities?.short_name ?? unit.courses.universities?.name,
                      }}
                      footer={
                        <>
                          {enrolments.loading ? (
                            <span className="text-sm text-muted">Checking enrolment</span>
                          ) : (
                            <EnrolButton
                              enrolled={enrolled}
                              pending={enrolments.isPending(unit.id)}
                              onEnrol={() => void enrolments.enrol(unit.id)}
                              onUnenrol={() => void enrolments.unenrol(unit.id)}
                            />
                          )}
                          <Link
                            to={`/app/units/${unit.id}`}
                            className="rounded-xl px-3 py-2 text-sm font-semibold text-electric hover:underline"
                          >
                            View details
                          </Link>
                        </>
                      }
                    />
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
