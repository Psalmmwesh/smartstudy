import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { ensure, unwrap } from '../../lib/db'
import { timeAgo } from '../../lib/format'
import { DOC_TAG_LABELS, DOC_TYPE_LABELS } from '../../lib/storage'
import { supabase } from '../../lib/supabase'
import { Icon } from '../../components/student/icons'
import PdfPreviewModal from '../../components/student/PdfPreviewModal'
import { Alert, Badge, Button, EmptyState, ErrorPanel, PageHeader, Skeleton } from '../../components/ui'

async function loadBookmarks(userId: string) {
  return unwrap(
    await supabase
      .from('bookmarks')
      .select(
        `id, episode_id, document_id, created_at,
         episodes(id, title, position, unit_id, units(code, title)),
         revision_documents(id, title, doc_type, bucket, storage_path, exam_year, tags, units(code, title))`,
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  )
}

type Loaded = Awaited<ReturnType<typeof loadBookmarks>>
type Item = Loaded[number]
type Tab = 'all' | 'episodes' | 'documents'

export default function BookmarksPage() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const { data, error, loading, reload, setData } = useAsyncData(() => loadBookmarks(userId), [userId])

  const [tab, setTab] = useState<Tab>('all')
  const [preview, setPreview] = useState<NonNullable<Item['revision_documents']> | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)

  async function remove(id: string) {
    setRemovingId(id)
    setActionError(null)
    try {
      ensure(await supabase.from('bookmarks').delete().eq('id', id))
      setData((current) => (current ?? []).filter((row) => row.id !== id))
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Could not remove the bookmark.')
    }
    setRemovingId(null)
  }

  const items = (data ?? []).filter((row) => {
    if (tab === 'episodes') return row.episode_id !== null
    if (tab === 'documents') return row.document_id !== null
    return true
  })

  const tabs: { id: Tab; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'episodes', label: 'Episodes' },
    { id: 'documents', label: 'Documents' },
  ]

  return (
    <div>
      <PageHeader
        title="My bookmarks"
        description="Episodes and documents you saved. Bookmark an episode from its learning page, or a document from Past papers and Revision materials."
      />

      {error ? (
        <ErrorPanel message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : data && data.length === 0 ? (
        <EmptyState
          title="No bookmarks yet"
          action={
            <Link to="/app/past-papers" className="rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white">
              Browse past papers
            </Link>
          }
        >
          Save the episodes and documents you want to come back to.
        </EmptyState>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Bookmark type">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                  tab === item.id ? 'border-electric bg-electric/10 text-ink' : 'border-line text-muted hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {actionError && (
            <Alert tone="error" className="mb-4">
              {actionError}
            </Alert>
          )}

          {items.length === 0 ? (
            <EmptyState title="Nothing in this list">Switch tabs to see your other bookmarks.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {items.map((row) => {
                const episode = row.episodes
                const doc = row.revision_documents
                const unavailable = !episode && !doc

                return (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-charcoal p-5"
                  >
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-navy text-electric">
                      <Icon name={episode ? 'episodes' : 'papers'} className="size-6" />
                    </span>

                    <div className="min-w-0 flex-1 basis-56">
                      {episode && (
                        <>
                          <p className="font-display text-lg font-bold leading-snug tracking-tight">{episode.title}</p>
                          <p className="text-sm text-muted">
                            {episode.units ? `${episode.units.code}. ` : ''}Episode {episode.position}
                          </p>
                        </>
                      )}
                      {doc && (
                        <>
                          <p className="font-display text-lg font-bold leading-snug tracking-tight">{doc.title}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                            <span>{doc.units?.code}</span>
                            <Badge>{DOC_TYPE_LABELS[doc.doc_type]}</Badge>
                            {doc.exam_year && <Badge tone="info">{doc.exam_year}</Badge>}
                            {doc.tags.map((tag) => (
                              <Badge key={tag} tone="warning">
                                {DOC_TAG_LABELS[tag]}
                              </Badge>
                            ))}
                          </div>
                        </>
                      )}
                      {unavailable && (
                        <>
                          <p className="font-semibold">This item is no longer available</p>
                          <p className="text-sm text-muted">It was unpublished or removed. You can delete the bookmark.</p>
                        </>
                      )}
                      <p className="mt-1 text-xs text-muted">Saved {timeAgo(row.created_at)}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {episode && (
                        <Link
                          to={`/app/units/${episode.unit_id}/learn/${episode.id}`}
                          className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110"
                        >
                          <Icon name="play" className="size-4" />
                          Watch episode
                        </Link>
                      )}
                      {doc && (
                        <Button onClick={() => setPreview(doc)}>
                          <Icon name="eye" className="size-4" />
                          Open document
                        </Button>
                      )}
                      <Button variant="secondary" loading={removingId === row.id} onClick={() => void remove(row.id)}>
                        Remove
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {preview && (
        <PdfPreviewModal
          document={{
            title: preview.title,
            bucket: preview.bucket,
            storage_path: preview.storage_path,
            exam_year: preview.exam_year,
          }}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  )
}
