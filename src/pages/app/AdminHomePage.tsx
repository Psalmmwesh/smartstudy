import { Link } from 'react-router'
import { useAsyncData } from '../../hooks/useAsyncData'
import { unwrap, unwrapCount } from '../../lib/db'
import { timeAgo } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import { Badge, ErrorPanel, PageHeader, Skeleton } from '../../components/ui'

async function loadOverview() {
  const [students, units, episodes, documents, recent, popular, logs] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'STUDENT').then(unwrapCount),
    supabase.from('units').select('id', { count: 'exact', head: true }).then(unwrapCount),
    supabase.from('episodes').select('id', { count: 'exact', head: true }).then(unwrapCount),
    supabase.from('revision_documents').select('id', { count: 'exact', head: true }).then(unwrapCount),
    supabase
      .from('profiles')
      .select('id, full_name, username, email, created_at, is_suspended')
      .eq('role', 'STUDENT')
      .order('created_at', { ascending: false })
      .limit(6)
      .then(unwrap),
    supabase.rpc('admin_popular_units', { p_limit: 5 }).then(unwrap),
    supabase
      .from('admin_logs')
      .select('id, action, entity_type, entity_id, details, created_at, profiles(full_name, email)')
      .order('created_at', { ascending: false })
      .limit(10)
      .then(unwrap),
  ])
  return { students, units, episodes, documents, recent, popular, logs }
}

function describeDetails(details: unknown): string {
  if (details && typeof details === 'object' && !Array.isArray(details)) {
    const label = (details as Record<string, unknown>).label
    if (typeof label === 'string') return label
  }
  return ''
}

export default function AdminHomePage() {
  const { data, error, loading, reload } = useAsyncData(loadOverview, [])

  if (error) return <ErrorPanel message={error} onRetry={reload} />

  if (loading && !data) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-28" />
        <Skeleton className="h-64" />
      </div>
    )
  }
  if (!data) return null

  const stats = [
    { label: 'Students', value: data.students, to: '/admin/students' },
    { label: 'Units', value: data.units, to: '/admin/units' },
    { label: 'Episodes', value: data.episodes, to: '/admin/units' },
    { label: 'Documents uploaded', value: data.documents, to: '/admin/documents' },
  ]

  const maxEnrolments = Math.max(1, ...data.popular.map((unit) => Number(unit.enrolments)))

  return (
    <div>
      <PageHeader title="Overview" description="What is happening on SmartStudy right now." />

      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            to={stat.to}
            className="rounded-2xl border border-line bg-charcoal p-5 transition-colors hover:border-electric/60"
          >
            <dt className="text-sm text-muted">{stat.label}</dt>
            <dd className="mt-2 font-display text-4xl font-bold">{stat.value}</dd>
          </Link>
        ))}
      </dl>

      <div className="mt-8 grid gap-8 xl:grid-cols-2">
        <section aria-labelledby="recent-students" className="rounded-2xl border border-line bg-charcoal p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 id="recent-students" className="font-display text-xl font-bold tracking-tight">
              Recently registered students
            </h2>
            <Link to="/admin/students" className="text-sm text-electric hover:underline">
              All students
            </Link>
          </div>
          {data.recent.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No students have registered yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {data.recent.map((student) => (
                <li key={student.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="truncate text-sm font-semibold">{student.full_name ?? student.username ?? 'Unnamed'}</p>
                    <p className="truncate text-xs text-muted">{student.email}</p>
                  </div>
                  {student.is_suspended && <Badge tone="warning">Suspended</Badge>}
                  <span className="text-xs text-muted">{timeAgo(student.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="popular-units" className="rounded-2xl border border-line bg-charcoal p-6">
          <h2 id="popular-units" className="font-display text-xl font-bold tracking-tight">
            Most popular units
          </h2>
          {data.popular.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No one has enrolled in a unit yet.</p>
          ) : (
            <ol className="mt-4 space-y-4">
              {data.popular.map((unit) => (
                <li key={unit.unit_id}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                    <Link to={`/admin/units/${unit.unit_id}`} className="min-w-0 truncate font-semibold hover:underline">
                      {unit.code} {'\u2013'} {unit.title}
                    </Link>
                    <span className="shrink-0 text-muted">{unit.enrolments} enrolled</span>
                  </div>
                  <div
                    className="h-2 overflow-hidden rounded-full bg-navy"
                    role="img"
                    aria-label={`${unit.enrolments} enrolments`}
                  >
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{ width: `${(Number(unit.enrolments) / maxEnrolments) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section aria-labelledby="audit" className="mt-8 rounded-2xl border border-line bg-charcoal p-6">
        <h2 id="audit" className="font-display text-xl font-bold tracking-tight">
          Recent admin activity
        </h2>
        {data.logs.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Admin actions are listed here as they happen.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {data.logs.map((log) => {
              const who = log.profiles?.full_name ?? log.profiles?.email ?? 'An admin'
              const detail = describeDetails(log.details)
              return (
                <li key={log.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-3 text-sm">
                  <span className="font-semibold">{who}</span>
                  <span>{log.action}</span>
                  {detail && <span className="text-muted">{detail}</span>}
                  <span className="ml-auto text-xs text-muted">{timeAgo(log.created_at)}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
