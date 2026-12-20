import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { buttonStyles } from '../ui'

type PreviewUnit = {
  id: string
  code: string
  title: string
  semester: number | null
  year_of_study: number | null
  courses: {
    name: string
    code: string
    universities: { name: string; short_name: string | null }
  }
}

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; units: PreviewUnit[] }

export default function UnitsPreview() {
  const [state, setState] = useState<State>({ status: 'loading' })

  const load = useCallback(async () => {
    setState({ status: 'loading' })
    const { data, error } = await supabase
      .from('units')
      .select(
        'id, code, title, semester, year_of_study, courses!units_course_id_fkey!inner(name, code, universities!inner(name, short_name))',
      )
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(6)

    if (error) setState({ status: 'error' })
    else setState({ status: 'ready', units: data })
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <section id="units" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 lg:py-28">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-2xl">
          <h2 className="font-display text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl">
            Units open for enrolment
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-muted">
            This list comes straight from the catalogue. Create an account to enrol in any unit you see.
          </p>
        </div>
        <Link to="/register" className={buttonStyles.primary}>
          Create your account
        </Link>
      </div>

      <div className="mt-12">
        {state.status === 'loading' && (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading units" aria-busy="true">
            {[0, 1, 2].map((key) => (
              <li key={key} className="skeleton h-44 rounded-2xl border border-line bg-charcoal" />
            ))}
          </ul>
        )}

        {state.status === 'error' && (
          <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 p-6">
            <p className="font-semibold text-danger">We could not load the unit list.</p>
            <p className="mt-1 text-sm text-muted">Check your connection, then try again.</p>
            <button
              type="button"
              onClick={() => void load()}
              className={`${buttonStyles.secondary} mt-4`}
            >
              Try again
            </button>
          </div>
        )}

        {state.status === 'ready' && state.units.length === 0 && (
          <div className="rounded-2xl border border-dashed border-line bg-charcoal p-10 text-center">
            <p className="font-display text-xl font-bold">No units are published yet</p>
            <p className="mx-auto mt-2 max-w-md text-muted">
              New units appear here as soon as they go live. You can create your account now and be ready.
            </p>
          </div>
        )}

        {state.status === 'ready' && state.units.length > 0 && (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {state.units.map((unit) => (
              <li key={unit.id}>
                <article className="flex h-full flex-col rounded-2xl border border-line bg-charcoal p-6 transition-colors hover:border-electric/60">
                  <p className="inline-flex w-fit rounded-md bg-navy px-2.5 py-1 text-sm font-semibold text-electric">
                    {unit.code}
                  </p>
                  <h3 className="mt-4 font-display text-xl font-bold leading-snug tracking-tight">{unit.title}</h3>
                  <p className="mt-2 text-sm text-muted">{unit.courses.name}</p>
                  <p className="text-sm text-muted">
                    {unit.courses.universities.short_name ?? unit.courses.universities.name}
                  </p>
                  <div className="mt-auto flex items-center justify-between pt-6 text-sm">
                    <span className="text-muted">
                      {unit.year_of_study ? `Year ${unit.year_of_study}` : ''}
                      {unit.year_of_study && unit.semester ? ', ' : ''}
                      {unit.semester ? `semester ${unit.semester}` : ''}
                    </span>
                    <Link to="/register" className="font-semibold text-electric hover:underline">
                      Register to enrol
                    </Link>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
