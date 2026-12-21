import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { moduleIsComplete, useActiveModule } from '../../context/ModuleContext'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { supabase } from '../../lib/supabase'
import { unitLabel } from '../../lib/format'
import { DOC_TYPE_LABELS } from '../../lib/storage'
import type { DocType } from '../../types/database'
import { Icon } from './icons'

type UnitHit = { id: string; code: string; title: string }
type EpisodeHit = { id: string; title: string; unit_id: string; units: { code: string } | null }
type DocumentHit = { id: string; title: string; doc_type: DocType; exam_year: number | null; units: { code: string } | null }
type Results = { units: UnitHit[]; episodes: EpisodeHit[]; documents: DocumentHit[] }
type ModuleScope = { courseId: string; year: number; semester: number }

/**
 * Every query is limited to the active module's course, year of study and semester. Episodes and
 * documents are matched through their unit, so nothing from another module can appear in the results.
 */
async function searchModule(term: string, scope: ModuleScope): Promise<Results> {
  const documentFilter = /^\d{4}$/.test(term) ? `title.ilike.%${term}%,exam_year.eq.${term}` : `title.ilike.%${term}%`

  const [units, episodes, documents] = await Promise.all([
    supabase
      .from('units')
      .select('id, code, title')
      .eq('is_published', true)
      .eq('course_id', scope.courseId)
      .eq('year_of_study', scope.year)
      .eq('semester', scope.semester)
      .or(`title.ilike.%${term}%,code.ilike.%${term}%`)
      .limit(5),
    supabase
      .from('episodes')
      .select('id, title, unit_id, units!inner(code)')
      .eq('is_published', true)
      .eq('units.course_id', scope.courseId)
      .eq('units.year_of_study', scope.year)
      .eq('units.semester', scope.semester)
      .ilike('title', `%${term}%`)
      .limit(5),
    supabase
      .from('revision_documents')
      .select('id, title, doc_type, exam_year, units!inner(code)')
      .eq('is_published', true)
      .eq('units.course_id', scope.courseId)
      .eq('units.year_of_study', scope.year)
      .eq('units.semester', scope.semester)
      .or(documentFilter)
      .limit(5),
  ])

  if (units.error || episodes.error || documents.error) throw new Error('Search failed.')
  return { units: units.data, episodes: episodes.data, documents: documents.data }
}

export default function GlobalSearch() {
  const navigate = useNavigate()
  const { selection, university, course } = useActiveModule()
  const containerRef = useRef<HTMLDivElement>(null)
  const [value, setValue] = useState('')
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [results, setResults] = useState<Results | null>(null)

  const complete = moduleIsComplete(selection) && course !== null
  const scopeKey = `${selection.courseId}:${selection.year}:${selection.semester}`
  const moduleLabel = complete
    ? `${university?.short_name ?? university?.name ?? ''} · ${course?.code} · Year ${selection.year}, Semester ${selection.semester}`
    : 'No module selected'

  const query = useDebouncedValue(value.trim(), 300)
  // Characters that have a meaning inside PostgREST filters are removed from the search term.
  const term = query.replace(/[%,()*\\]/g, ' ').trim()

  useEffect(() => {
    // Results from a previous module must disappear the moment the module changes.
    setResults(null)
    setFailed(false)
  }, [scopeKey])

  useEffect(() => {
    if (!complete || term.length < 2) {
      setResults(null)
      setLoading(false)
      setFailed(false)
      return
    }

    let active = true
    setLoading(true)
    setFailed(false)

    searchModule(term, { courseId: selection.courseId, year: selection.year, semester: selection.semester })
      .then((found) => {
        if (!active) return
        setResults(found)
        setLoading(false)
      })
      .catch(() => {
        if (!active) return
        setFailed(true)
        setLoading(false)
      })

    return () => {
      active = false
    }
    // scopeKey covers courseId, year and semester.
  }, [term, complete, scopeKey])

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])

  function close() {
    setOpen(false)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = value.trim()
    if (!trimmed || !complete) return
    setOpen(false)
    navigate(`/app/units?q=${encodeURIComponent(trimmed)}`)
  }

  const showPanel = open && (value.trim().length >= 2 || !complete)
  const empty =
    results !== null && results.units.length === 0 && results.episodes.length === 0 && results.documents.length === 0

  return (
    <div ref={containerRef} className="relative w-full max-w-xl">
      <form role="search" onSubmit={handleSubmit}>
        <label htmlFor="global-search" className="sr-only">
          Search units, episodes and documents in {moduleLabel}
        </label>
        <div className="relative">
          <Icon name="browse" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            id="global-search"
            type="search"
            value={value}
            autoComplete="off"
            aria-describedby="global-search-module"
            placeholder="Search this module"
            onChange={(event) => {
              setValue(event.target.value)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') close()
            }}
            className="w-full rounded-xl border border-line bg-charcoal py-2.5 pl-10 pr-4 text-sm text-ink placeholder:text-muted/70 focus:border-electric focus:outline-none"
          />
        </div>
        <p
          id="global-search-module"
          className="mt-1 flex items-center gap-1.5 truncate text-xs text-muted"
          title={moduleLabel}
        >
          <span className="shrink-0 rounded-md border border-electric/40 bg-electric/10 px-1.5 py-0.5 font-semibold text-electric">
            Searching
          </span>
          <span className="truncate">{moduleLabel}</span>
        </p>
      </form>

      {showPanel && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-96 overflow-y-auto rounded-2xl border border-line bg-charcoal p-2 shadow-2xl shadow-black/30">
          <p className="px-3 pb-1 pt-2 text-xs text-muted">Results from {moduleLabel} only</p>

          <div role="status" aria-live="polite">
            {!complete && (
              <p className="px-3 py-3 text-sm text-muted">
                Choose a university, course, year and semester on any module page to start searching.
              </p>
            )}
            {loading && <p className="px-3 py-3 text-sm text-muted">Searching</p>}
            {failed && <p className="px-3 py-3 text-sm text-danger">Search is unavailable right now. Try again.</p>}
            {empty && !loading && (
              <p className="px-3 py-3 text-sm text-muted">Nothing in this module matches &ldquo;{query}&rdquo;.</p>
            )}
          </div>

          {results && results.units.length > 0 && (
            <div>
              <p className="px-3 pb-1 pt-2 text-xs font-semibold text-muted">Units</p>
              <ul>
                {results.units.map((unit) => (
                  <li key={unit.id}>
                    <Link to={`/app/units/${unit.id}`} onClick={close} className="block rounded-lg px-3 py-2 text-sm hover:bg-raised">
                      {unitLabel(unit.code, unit.title)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {results && results.episodes.length > 0 && (
            <div>
              <p className="px-3 pb-1 pt-2 text-xs font-semibold text-muted">Episodes</p>
              <ul>
                {results.episodes.map((episode) => (
                  <li key={episode.id}>
                    <Link
                      to={`/app/units/${episode.unit_id}/learn/${episode.id}`}
                      onClick={close}
                      className="block rounded-lg px-3 py-2 text-sm hover:bg-raised"
                    >
                      <span className="block">{episode.title}</span>
                      {episode.units && <span className="block text-xs text-muted">{episode.units.code}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {results && results.documents.length > 0 && (
            <div>
              <p className="px-3 pb-1 pt-2 text-xs font-semibold text-muted">Documents</p>
              <ul>
                {results.documents.map((doc) => (
                  <li key={doc.id}>
                    <Link
                      to={`${doc.doc_type === 'PAST_PAPER' ? '/app/past-papers' : '/app/revision'}?q=${encodeURIComponent(doc.title)}`}
                      onClick={close}
                      className="block rounded-lg px-3 py-2 text-sm hover:bg-raised"
                    >
                      <span className="block">{doc.title}</span>
                      <span className="block text-xs text-muted">
                        {[doc.units?.code, DOC_TYPE_LABELS[doc.doc_type], doc.exam_year].filter(Boolean).join(' · ')}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {results && !empty && (
            <Link
              to={`/app/units?q=${encodeURIComponent(value.trim())}`}
              onClick={close}
              className="mt-1 block rounded-lg px-3 py-2 text-sm font-semibold text-electric hover:bg-raised"
            >
              See all matching units in this module
            </Link>
          )}
        </div>
      )}
    </div>
  )
}
