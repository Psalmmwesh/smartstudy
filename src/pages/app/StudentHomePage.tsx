import { useMemo } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { unwrap, unwrapCount } from '../../lib/db'
import { formatClock, greeting, timeAgo, unitLabel } from '../../lib/format'
import { progressMap, summarize } from '../../lib/progress'
import { loadEnrolledLearning, type EnrolledUnit, type EpisodeLite } from '../../lib/studentData'
import { supabase } from '../../lib/supabase'
import { Badge, buttonStyles, EmptyState, ErrorPanel, ProgressBar, Skeleton } from '../../components/ui'

async function loadDashboard(userId: string) {
  const [learning, availableResult, episodesResult, documentsResult] = await Promise.all([
    loadEnrolledLearning(userId),
    supabase.from('units').select('id', { count: 'exact', head: true }).eq('is_published', true),
    supabase
      .from('episodes')
      .select('id, title, created_at, unit_id, units(code, title)')
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('revision_documents')
      .select('id, title, doc_type, created_at, units(code, title)')
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(5),
  ])

  return {
    learning,
    available: unwrapCount(availableResult),
    latestEpisodes: unwrap(episodesResult),
    latestDocuments: unwrap(documentsResult),
  }
}

type ContinueItem = {
  kind: 'resume' | 'next'
  episode: EpisodeLite
  unit: EnrolledUnit
  percent: number
  resumeAt: number
}

export default function StudentHomePage() {
  const { user, profile } = useAuth()
  const userId = user?.id ?? ''
  const { data, error, loading, reload } = useAsyncData(() => loadDashboard(userId), [userId])

  const view = useMemo(() => {
    if (!data) return null
    const { units, episodes, progress } = data.learning
    const byEpisode = progressMap(progress)
    const episodeById = new Map(episodes.map((episode) => [episode.id, episode]))
    const unitById = new Map(units.map((unit) => [unit.id, unit]))

    const enrolledSummary = summarize(
      episodes.map((episode) => episode.id),
      byEpisode,
    )
    const completedEpisodes = progress.filter((row) => row.status === 'COMPLETED').length

    const resume: ContinueItem[] = progress
      .filter((row) => row.status === 'IN_PROGRESS' && episodeById.has(row.episode_id))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .slice(0, 3)
      .flatMap((row) => {
        const episode = episodeById.get(row.episode_id)
        const unit = episode ? unitById.get(episode.unit_id) : undefined
        return episode && unit
          ? [{ kind: 'resume' as const, episode, unit, percent: row.progress_percent, resumeAt: row.last_position_seconds }]
          : []
      })

    const items = [...resume]
    const usedUnits = new Set(resume.map((item) => item.unit.id))
    for (const unit of units) {
      if (items.length >= 3) break
      if (usedUnits.has(unit.id)) continue
      const next = episodes.find(
        (episode) => episode.unit_id === unit.id && byEpisode.get(episode.id)?.status !== 'COMPLETED',
      )
      if (next) items.push({ kind: 'next', episode: next, unit, percent: 0, resumeAt: 0 })
    }

    const resources = [
      ...data.latestEpisodes.map((episode) => ({
        key: `episode-${episode.id}`,
        kind: 'Episode',
        title: episode.title,
        unit: episode.units?.code ?? '',
        createdAt: episode.created_at,
        href: `/app/units/${episode.unit_id}/learn/${episode.id}`,
      })),
      ...data.latestDocuments.map((document) => ({
        key: `document-${document.id}`,
        kind: document.doc_type === 'PAST_PAPER' ? 'Past paper' : 'Revision notes',
        title: document.title,
        unit: document.units?.code ?? '',
        createdAt: document.created_at,
        href: document.doc_type === 'PAST_PAPER' ? '/app/past-papers' : '/app/revision',
      })),
    ]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6)

    return { enrolledUnits: units.length, completedEpisodes, overall: enrolledSummary.percent, items, resources }
  }, [data])

  const firstName = profile?.full_name?.split(' ')[0] ?? profile?.username ?? 'there'

  const kpis = view && data
    ? [
        { label: 'Available units', value: String(data.available), hint: 'Published and open for enrolment', to: '/app/units' },
        { label: 'Enrolled units', value: String(view.enrolledUnits), hint: 'Units you are taking', to: '/app/my-units' },
        { label: 'Completed episodes', value: String(view.completedEpisodes), hint: 'Across all your units', to: '/app/episodes' },
        { label: 'Overall progress', value: `${view.overall}%`, hint: 'Of episodes in your enrolled units', to: '/app/my-units' },
      ]
    : []

  return (
    <div className="space-y-12">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          {greeting()}, {firstName}.
        </h1>
        <p className="mt-2 text-muted">Here is where you are across your units.</p>
      </div>

      {error && <ErrorPanel message={error} onRetry={reload} />}

      {loading && !data && (
        <div className="space-y-8" aria-busy="true">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((key) => (
              <Skeleton key={key} className="h-32" />
            ))}
          </div>
          <Skeleton className="h-48" />
        </div>
      )}

      {view && data && (
        <>
          <section aria-label="Your numbers">
            <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {kpis.map((kpi) => (
                <Link
                  key={kpi.label}
                  to={kpi.to}
                  className="rounded-2xl border border-line bg-charcoal p-5 transition-colors hover:border-electric/60"
                >
                  <dt className="text-sm text-muted">{kpi.label}</dt>
                  <dd className="mt-2 font-display text-4xl font-bold tracking-tight">{kpi.value}</dd>
                  <p className="mt-1 text-xs text-muted">{kpi.hint}</p>
                  {kpi.label === 'Overall progress' && (
                    <ProgressBar value={view.overall} label="Overall progress" className="mt-3" />
                  )}
                </Link>
              ))}
            </dl>
          </section>

          <section aria-labelledby="continue-heading">
            <h2 id="continue-heading" className="font-display text-2xl font-bold tracking-tight">
              Continue learning
            </h2>

            {view.items.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title={view.enrolledUnits === 0 ? 'You have not enrolled in a unit yet' : 'Nothing left to continue'}
                  action={
                    <Link to="/app/units" className={buttonStyles.primary}>
                      Browse units
                    </Link>
                  }
                >
                  {view.enrolledUnits === 0
                    ? 'Pick the units you are taking this semester and your next episode will show up here.'
                    : 'You have finished every published episode in your units. New episodes appear here when they are added.'}
                </EmptyState>
              </div>
            ) : (
              <ul className="mt-4 grid gap-4 lg:grid-cols-3">
                {view.items.map((item) => (
                  <li key={item.episode.id}>
                    <Link
                      to={`/app/units/${item.unit.id}/learn/${item.episode.id}`}
                      className="flex h-full flex-col rounded-2xl border border-line bg-charcoal p-5 transition-colors hover:border-electric/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-electric">{item.unit.code}</span>
                        <Badge tone={item.kind === 'resume' ? 'info' : 'neutral'}>
                          {item.kind === 'resume' ? 'In progress' : 'Up next'}
                        </Badge>
                      </div>
                      <p className="mt-3 font-display text-lg font-bold leading-snug tracking-tight">
                        {item.episode.title}
                      </p>
                      <p className="mt-1 text-sm text-muted">{unitLabel(item.unit.code, item.unit.title)}</p>

                      <div className="mt-auto pt-5">
                        {item.kind === 'resume' && (
                          <>
                            <ProgressBar value={item.percent} label={`Progress in ${item.episode.title}`} />
                            <p className="mt-2 text-sm text-muted">
                              {item.resumeAt > 10 ? `Resume at ${formatClock(item.resumeAt)}` : `${item.percent}% watched`}
                            </p>
                          </>
                        )}
                        {item.kind === 'next' && <p className="text-sm font-semibold text-electric">Start this episode</p>}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="recent-heading">
            <h2 id="recent-heading" className="font-display text-2xl font-bold tracking-tight">
              Recently added
            </h2>

            {view.resources.length === 0 ? (
              <p className="mt-4 text-sm text-muted">Nothing has been published yet. New episodes and documents show up here.</p>
            ) : (
              <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-charcoal">
                {view.resources.map((resource) => (
                  <li key={resource.key}>
                    <Link
                      to={resource.href}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-raised/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{resource.title}</p>
                        <p className="text-sm text-muted">{resource.unit}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge>{resource.kind}</Badge>
                        <span className="text-sm text-muted">{timeAgo(resource.createdAt)}</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
