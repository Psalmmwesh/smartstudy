import { useMemo, useState } from 'react'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useBookmarks } from '../../hooks/useBookmarks'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { useUnitEnrolments } from '../../hooks/useUnitEnrolments'
import { unwrap } from '../../lib/db'
import { formatBytes, timeAgo, unitLabel } from '../../lib/format'
import {
  DOC_TAG_LABELS,
  DOC_TAGS,
  DOC_TYPE_LABELS,
  documentTypeInfo,
  downloadDocument,
} from '../../lib/storage'
import { supabase } from '../../lib/supabase'
import type { DocTag, DocType, RevisionDocumentRow } from '../../types/database'
import { Alert, Badge, Button, EmptyState, ErrorPanel, PageHeader, SelectField, Skeleton, TextField, Toggle } from '../ui'
import { Icon } from './icons'
import PdfPreviewModal from './PdfPreviewModal'

type DocumentItem = Pick<
  RevisionDocumentRow,
  'id' | 'title' | 'description' | 'doc_type' | 'bucket' | 'storage_path' | 'file_size_bytes' | 'exam_year' | 'tags' | 'created_at' | 'unit_id'
> & { units: { id: string; code: string; title: string } | null }

async function loadDocuments(docType: DocType): Promise<DocumentItem[]> {
  return unwrap(
    await supabase
      .from('revision_documents')
      .select(
        'id, title, description, doc_type, bucket, storage_path, file_size_bytes, exam_year, tags, created_at, unit_id, units(id, code, title)',
      )
      .eq('doc_type', docType)
      .eq('is_published', true)
      .order('exam_year', { ascending: false, nullsFirst: false })
      .order('title')
      .limit(1000),
  )
}

const COPY: Record<DocType, { title: string; description: string; empty: string }> = {
  PAST_PAPER: {
    title: 'Past papers',
    description: 'Practise with real exam papers from your units. Open one to read it here, or download the file.',
    empty: 'Past papers will appear here once your lecturers publish them.',
  },
  REVISION_NOTES: {
    title: 'Revision materials',
    description: 'Summaries, notes and study guides for your units. Open one to read it here, or download the file.',
    empty: 'Revision materials will appear here once your lecturers publish them.',
  },
}

export default function DocumentHub({ mode }: { mode: DocType }) {
  const copy = COPY[mode]
  const { data, error, loading, reload } = useAsyncData(() => loadDocuments(mode), [mode])
  const enrolments = useUnitEnrolments()
  const bookmarks = useBookmarks()

  const [query, setQuery] = useState('')
  const [unitId, setUnitId] = useState('')
  const [tag, setTag] = useState<'' | DocTag>('')
  const [year, setYear] = useState('')
  const [onlyMine, setOnlyMine] = useState(false)
  const [onlySaved, setOnlySaved] = useState(false)
  const [preview, setPreview] = useState<DocumentItem | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  const search = useDebouncedValue(query.trim().toLowerCase(), 200)

  const units = useMemo(() => {
    const map = new Map<string, { id: string; code: string; title: string }>()
    for (const doc of data ?? []) if (doc.units) map.set(doc.units.id, doc.units)
    return [...map.values()].sort((a, b) => a.code.localeCompare(b.code))
  }, [data])

  const years = useMemo(() => {
    const set = new Set<number>()
    for (const doc of data ?? []) if (doc.exam_year) set.add(doc.exam_year)
    return [...set].sort((a, b) => b - a)
  }, [data])

  const visible = useMemo(() => {
    return (data ?? []).filter((doc) => {
      if (unitId && doc.unit_id !== unitId) return false
      if (tag && !doc.tags.includes(tag)) return false
      if (year && String(doc.exam_year ?? '') !== year) return false
      if (onlyMine && !enrolments.enrolledIds.has(doc.unit_id)) return false
      if (onlySaved && !bookmarks.has({ kind: 'document', id: doc.id })) return false
      if (search) {
        const haystack = [
          doc.title,
          doc.exam_year ? String(doc.exam_year) : '',
          doc.units?.code ?? '',
          doc.units?.title ?? '',
          ...doc.tags.map((value) => DOC_TAG_LABELS[value]),
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(search)) return false
      }
      return true
    })
  }, [data, unitId, tag, year, onlyMine, onlySaved, search, enrolments.enrolledIds, bookmarks])

  async function handleDownload(doc: DocumentItem) {
    setDownloadingId(doc.id)
    setDownloadError(null)
    try {
      await downloadDocument(doc)
    } catch (cause) {
      setDownloadError(cause instanceof Error ? cause.message : 'Could not start the download.')
    }
    setDownloadingId(null)
  }

  const filtersActive = Boolean(query || unitId || tag || year || onlyMine || onlySaved)

  function clearFilters() {
    setQuery('')
    setUnitId('')
    setTag('')
    setYear('')
    setOnlyMine(false)
    setOnlySaved(false)
  }

  return (
    <div>
      <PageHeader title={copy.title} description={copy.description} />

      {error ? (
        <ErrorPanel message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-28" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : data && data.length === 0 ? (
        <EmptyState title={`No ${copy.title.toLowerCase()} yet`}>{copy.empty}</EmptyState>
      ) : (
        <>
          <div className="mb-6 rounded-2xl border border-line bg-charcoal p-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <TextField
                className="sm:col-span-2 lg:col-span-1"
                label="Search"
                type="search"
                placeholder="Title or exam year"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <SelectField label="Unit" value={unitId} onChange={(event) => setUnitId(event.target.value)}>
                <option value="">All units</option>
                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unitLabel(unit.code, unit.title)}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Type" value={tag} onChange={(event) => setTag(event.target.value as '' | DocTag)}>
                <option value="">{DOC_TYPE_LABELS[mode]}s, all kinds</option>
                {DOC_TAGS.map((value) => (
                  <option key={value} value={value}>
                    {DOC_TAG_LABELS[value]}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Exam year" value={year} onChange={(event) => setYear(event.target.value)}>
                <option value="">Any year</option>
                {years.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </SelectField>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Toggle
                label="Only my enrolled units"
                checked={onlyMine}
                onChange={setOnlyMine}
                disabled={enrolments.loading}
              />
              <Toggle label="Only bookmarked" checked={onlySaved} onChange={setOnlySaved} disabled={bookmarks.loading} />
            </div>
          </div>

          {(downloadError || bookmarks.error) && (
            <Alert tone="error" className="mb-4">
              {downloadError ?? bookmarks.error}
            </Alert>
          )}

          <p className="mb-3 text-sm text-muted" role="status" aria-live="polite">
            {visible.length} of {data?.length ?? 0} {visible.length === 1 ? 'document' : 'documents'}
          </p>

          {visible.length === 0 ? (
            <EmptyState
              title="Nothing matches those filters"
              action={
                filtersActive ? (
                  <Button variant="secondary" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            >
              Try a different unit, year or search word.
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {visible.map((doc) => {
                const saved = bookmarks.has({ kind: 'document', id: doc.id })
                return (
                  <li
                    key={doc.id}
                    className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-charcoal p-5"
                  >
                    <div className="min-w-0 flex-1 basis-64">
                      <div className="flex flex-wrap items-center gap-2">
                        {doc.units && (
                          <span className="rounded-md bg-navy px-2 py-0.5 text-xs font-semibold text-electric">
                            {doc.units.code}
                          </span>
                        )}
                        <Badge tone="neutral">{documentTypeInfo(doc.storage_path).label}</Badge>
                        {doc.exam_year && <Badge tone="info">{doc.exam_year}</Badge>}
                        {doc.tags.map((value) => (
                          <Badge key={value} tone="warning">
                            {DOC_TAG_LABELS[value]}
                          </Badge>
                        ))}
                      </div>
                      <h3 className="mt-2 font-display text-lg font-bold leading-snug tracking-tight">{doc.title}</h3>
                      {doc.description && <p className="mt-1 text-sm text-muted">{doc.description}</p>}
                      <p className="mt-1 text-xs text-muted">
                        {doc.units ? `${doc.units.title}. ` : ''}
                        {doc.file_size_bytes ? `${formatBytes(doc.file_size_bytes)}. ` : ''}
                        Added {timeAgo(doc.created_at)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        aria-pressed={saved}
                        aria-label={saved ? `Remove bookmark: ${doc.title}` : `Bookmark: ${doc.title}`}
                        disabled={bookmarks.isPending({ kind: 'document', id: doc.id })}
                        onClick={() => void bookmarks.toggle({ kind: 'document', id: doc.id })}
                        className={`grid size-10 place-items-center rounded-xl border transition-colors disabled:opacity-60 ${
                          saved
                            ? 'border-electric bg-electric/15 text-electric'
                            : 'border-line text-muted hover:text-ink'
                        }`}
                      >
                        <Icon name="bookmark" />
                      </button>
                      {documentTypeInfo(doc.storage_path).isPdf && (
                        <Button variant="secondary" onClick={() => setPreview(doc)}>
                          <Icon name="eye" className="size-4" />
                          Preview
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        loading={downloadingId === doc.id}
                        onClick={() => void handleDownload(doc)}
                      >
                        <Icon name="download" className="size-4" />
                        Download
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {preview && <PdfPreviewModal document={preview} onClose={() => setPreview(null)} />}
    </div>
  )
}
