import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { supabase } from '../../lib/supabase'
import { unitLabel } from '../../lib/format'
import { Icon } from './icons'

type UnitHit = { id: string; code: string; title: string }
type EpisodeHit = { id: string; title: string; unit_id: string; units: { code: string } | null }
type Results = { units: UnitHit[]; episodes: EpisodeHit[] }

export default function GlobalSearch() {
  const navigate = useNavigate()
  const containerRef = useRef<HTMLDivElement>(null)
  const [value, setValue] = useState('')
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [results, setResults] = useState<Results | null>(null)

  const query = useDebouncedValue(value.trim(), 300)
  // Characters that have a meaning inside PostgREST filters are removed from the search term.
  const term = query.replace(/[%,()*\\]/g, ' ').trim()

  useEffect(() => {
    if (term.length < 2) {
      setResults(null)
      setLoading(false)
      setFailed(false)
      return
    }

    let active = true
    setLoading(true)
    setFailed(false)

    void Promise.all([
      supabase
        .from('units')
        .select('id, code, title')
        .eq('is_published', true)
        .or(`title.ilike.%${term}%,code.ilike.%${term}%`)
        .limit(5),
      supabase
        .from('episodes')
        .select('id, title, unit_id, units(code)')
        .eq('is_published', true)
        .ilike('title', `%${term}%`)
        .limit(5),
    ]).then(([unitsResult, episodesResult]) => {
      if (!active) return
      setLoading(false)
      if (unitsResult.error || episodesResult.error) {
        setFailed(true)
        return
      }
      setResults({ units: unitsResult.data, episodes: episodesResult.data })
    })

    return () => {
      active = false
    }
  }, [term])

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
    if (!trimmed) return
    setOpen(false)
    navigate(`/app/units?q=${encodeURIComponent(trimmed)}`)
  }

  const showPanel = open && value.trim().length >= 2
  const empty = results !== null && results.units.length === 0 && results.episodes.length === 0

  return (
    <div ref={containerRef} className="relative w-full max-w-xl">
      <form role="search" onSubmit={handleSubmit}>
        <label htmlFor="global-search" className="sr-only">
          Search units and episodes
        </label>
        <div className="relative">
          <Icon name="browse" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            id="global-search"
            type="search"
            value={value}
            autoComplete="off"
            placeholder="Search units and episodes"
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
      </form>

      {showPanel && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-96 overflow-y-auto rounded-2xl border border-line bg-charcoal p-2 shadow-2xl shadow-black/30">
          <div role="status" aria-live="polite">
            {loading && <p className="px-3 py-3 text-sm text-muted">Searching</p>}
            {failed && <p className="px-3 py-3 text-sm text-danger">Search is unavailable right now. Try again.</p>}
            {empty && !loading && <p className="px-3 py-3 text-sm text-muted">No units or episodes match &ldquo;{query}&rdquo;.</p>}
          </div>

          {results && results.units.length > 0 && (
            <div>
              <p className="px-3 pb-1 pt-2 text-xs font-semibold text-muted">Units</p>
              <ul>
                {results.units.map((unit) => (
                  <li key={unit.id}>
                    <Link
                      to={`/app/units/${unit.id}`}
                      onClick={close}
                      className="block rounded-lg px-3 py-2 text-sm hover:bg-raised"
                    >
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

          {results && !empty && (
            <Link
              to={`/app/units?q=${encodeURIComponent(value.trim())}`}
              onClick={close}
              className="mt-1 block rounded-lg px-3 py-2 text-sm font-semibold text-electric hover:bg-raised"
            >
              See all matching units
            </Link>
          )}
        </div>
      )}
    </div>
  )
}
