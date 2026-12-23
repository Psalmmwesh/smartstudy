import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useActiveModule, moduleIsComplete } from '../../context/ModuleContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useBookmarks } from '../../hooks/useBookmarks'
import { unwrap } from '../../lib/db'
import { formatBytes, timeAgo, unitLabel } from '../../lib/format'
import { DOC_TAG_LABELS, documentTypeInfo, downloadDocument } from '../../lib/storage'
import { supabase } from '../../lib/supabase'
import type { DocTag, DocType } from '../../types/database'
import { Icon } from './icons'
import ModuleSwitcher from './ModuleSwitcher'
import PdfPreviewModal from './PdfPreviewModal'
import { Alert, Badge, Button, EmptyState, ErrorPanel, PageHeader, SelectField, Skeleton, TextField } from '../ui'

type ModuleScope = { courseId: string; year: number; semester: number }

type Doc = {
  id: string
  title: string
  description: string | null
  doc_type: DocType
  bucket: 'revision-docs' | 'past-papers'
  storage_path: string
  file_size_bytes: number | null
  exam_year: number | null
  tags: DocTag[]
  created_at: string
  unit_id: string
  units: { id: string; code: string; title: string; course_id: string; year_of_study: number; semester: number } | null
}

/**
 * Published documents of one type that belong to units of exactly this course, year and semester.
 * The module filter runs in the database query, so documents from other modules never reach the browser.
 */
async function loadModuleDocs(type: DocType, scope: ModuleScope): Promise<Doc[]> {
  return unwrap(
    await supabase
      .from('revision_documents')
      .select(
        'id, title, description, doc_type, bucket, storage_path, file_size_bytes, exam_year, tags, created_at, unit_id, units!inner(id, code, title, course_id, year_of_study, semester)',
      )
      .eq('doc_type', type)
      .eq('is_published', true)
      .eq('units.course_id', scope.courseId)
      .eq('units.year_of_study', scope.year)
      .eq('units.semester', scope.semester)
      .order('exam_year', { ascending: false, nullsFirst: false })
      .order('title')
      .limit(500),
  )
}

/** The published units inside the active module: the only choices the unit filter may offer. */
async function loadModuleUnits(scope: ModuleScope) {
  return unwrap(
    await supabase
      .from('units')
      .select('id, code, title')
      .eq('course_id', scope.courseId)
      .eq('year_of_study', scope.year)
      .eq('semester', scope.semester)
      .eq('is_published', true)
      .order('code'),
  )
}

export default function ModuleDocumentHub({ mode }: { mode: DocType }) {
  const activeModule = useActiveModule()
  const { selection, course } = activeModule
  // The course must also belong to the selected university, otherwise the module is not usable.
  const complete = moduleIsComplete(selection) && course !== null
  const scope: ModuleScope = { courseId: selection.courseId, year: selection.year, semester: selection.semester }
  const scopeKey = `${mode}:${scope.courseId}:${scope.year}:${scope.semester}`

  const docs = useAsyncData(
    () => (complete ? loadModuleDocs(mode, scope) : Promise.resolve([] as Doc[])),
    [scopeKey, complete],
  )
  const moduleUnits = useAsyncData(
    () => (complete ? loadModuleUnits(scope) : Promise.resolve([])),
    [scopeKey, complete],
  )
  const bookmarks = useBookmarks()

  const [params] = useSearchParams()
  const urlQuery = params.get('q')
  const [query, setQuery] = useState(urlQuery ?? '')
  const [unitId, setUnitId] = useState('')
  const [onlySaved, setOnlySaved] = useState(false)
  const [preview, setPreview] = useState<Doc | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState('')

  // Following a search result to this page (?q=...) fills in the search box.
  useEffect(() => {
    if (urlQuery !== null) setQuery(urlQuery)
  }, [urlQuery])

  // A unit chosen in one module must never carry over into another.
  useEffect(() => {
    setUnitId('')
  }, [scopeKey])

  const unitChoices = moduleUnits.data ?? []
  const activeUnitId = unitChoices.some((unit) => unit.id === unitId) ? unitId : ''
  const title = mode === 'PAST_PAPER' ? 'Past papers' : 'Revision materials'

  const visible = useMemo(() => {
    if (!complete) return []
    const needle = query.trim().toLowerCase()
    return (docs.data ?? []).filter((doc) => {
      // Defence in depth: the query already scopes by module; this re-checks every row.
      if (!doc.units) return false
      if (
        doc.units.course_id !== scope.courseId ||
        doc.units.year_of_study !== scope.year ||
        doc.units.semester !== scope.semester
      ) {
        return false
      }
      if (activeUnitId && doc.unit_id !== activeUnitId) return false
      if (onlySaved && !bookmarks.has({ kind: 'document', id: doc.id })) return false
      if (!needle) return true
      return `${doc.title} ${doc.units.code} ${doc.units.title} ${doc.exam_year ?? ''}`.toLowerCase().includes(needle)
    })
  }, [docs.data, complete, scopeKey, activeUnitId, onlySaved, query, bookmarks])

  async function download(doc: Doc) {
    setBusy(doc.id)
    setDownloadError('')
    try {
      await downloadDocument(doc)
    } catch (cause) {
      setDownloadError(cause instanceof Error ? cause.message : 'Download failed.')
    } finally {
      setBusy(null)
    }
  }

  const moduleName = complete
    ? `${course?.code} Year ${selection.year}, Semester ${selection.semester}`
    : 'the selected module'

  return (
    <div>
      <PageHeader
        title={title}
        description={`${title} for ${moduleName} only. Change the active module below to see another year or semester.`}
      />
      <ModuleSwitcher />

      {!complete ? (
        <EmptyState title="Select your module">Choose a university and course to view matching materials.</EmptyState>
      ) : (
        <>
          <div className="mb-5 grid gap-4 rounded-2xl border border-line bg-charcoal p-5 sm:grid-cols-2">
            <TextField
              label="Search"
              type="search"
              placeholder="Title, unit or exam year"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <SelectField
              label="Unit in this module"
              value={activeUnitId}
              onChange={(event) => setUnitId(event.target.value)}
              disabled={moduleUnits.loading && !moduleUnits.data}
            >
              <option value="">All units in this module</option>
              {unitChoices.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unitLabel(unit.code, unit.title)}
                </option>
              ))}
            </SelectField>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={onlySaved}
                onChange={(event) => setOnlySaved(event.target.checked)}
                className="size-4 accent-[var(--color-electric)]"
              />
              Only bookmarked
            </label>
          </div>

          {docs.error && <ErrorPanel message={docs.error} onRetry={docs.reload} />}
          {moduleUnits.error && <ErrorPanel message={moduleUnits.error} onRetry={moduleUnits.reload} />}
          {docs.loading && !docs.data && <Skeleton className="h-24" />}
          {(downloadError || bookmarks.error) && (
            <Alert tone="error" className="mb-4">
              {downloadError || bookmarks.error}
            </Alert>
          )}

          {docs.data && visible.length === 0 && (
            <EmptyState title={`No ${title.toLowerCase()} found in this module`}>
              Only documents for the active year and semester are shown. Try another unit, clear the search, or switch module.
            </EmptyState>
          )}

          {visible.length > 0 && (
            <ul className="space-y-3">
              {visible.map((doc) => {
                const saved = bookmarks.has({ kind: 'document', id: doc.id })
                return (
                  <li key={doc.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-charcoal p-5">
                    <div className="min-w-0 flex-1 basis-64">
                      <div className="flex flex-wrap items-center gap-2">
                        {doc.units && (
                          <span className="rounded-md bg-navy px-2 py-0.5 text-xs font-semibold text-electric">
                            {doc.units.code}
                          </span>
                        )}
                        <Badge tone="neutral">{documentTypeInfo(doc.storage_path).label}</Badge>
                        {doc.exam_year && <Badge tone="info">{doc.exam_year}</Badge>}
                        {doc.tags.map((tag) => (
                          <Badge key={tag} tone="warning">
                            {DOC_TAG_LABELS[tag]}
                          </Badge>
                        ))}
                      </div>
                      <p className="mt-2 font-semibold">{doc.title}</p>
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
                          saved ? 'border-electric bg-electric/15 text-electric' : 'border-line text-muted hover:text-ink'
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
                      <Button variant="secondary" loading={busy === doc.id} onClick={() => void download(doc)}>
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
