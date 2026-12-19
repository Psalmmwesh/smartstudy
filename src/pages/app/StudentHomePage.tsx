import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import Logo from '../../components/Logo'
import { Button } from '../../components/ui'

type EnrolledUnit = {
  id: string
  unit: { code: string; title: string; courses: { name: string } | null } | null
}

export default function StudentHomePage() {
  const { profile, isAdmin, signOut } = useAuth()
  const [units, setUnits] = useState<EnrolledUnit[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!profile) return
    let active = true
    void supabase
      .from('unit_enrolments')
      .select('id, unit:units(code, title, courses(name))')
      .eq('user_id', profile.id)
      .order('enrolled_at', { ascending: false })
      .then(({ data, error }) => {
        if (!active) return
        if (error) setFailed(true)
        else setUnits(data)
      })
    return () => {
      active = false
    }
  }, [profile])

  const firstName = profile?.full_name?.split(' ')[0] ?? profile?.username ?? 'there'

  return (
    <div className="min-h-screen bg-navy">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Logo />
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Link
                to="/admin"
                className="rounded-xl px-4 py-2 text-sm font-semibold text-electric hover:underline"
              >
                Admin
              </Link>
            )}
            <Button variant="secondary" onClick={() => void signOut()}>
              Log out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-12">
        <h1 className="font-display text-4xl font-bold tracking-tight">Welcome back, {firstName}.</h1>
        <p className="mt-2 text-muted">
          {profile?.username ? `@${profile.username}` : profile?.email}
          {profile?.year_of_study ? ` · Year ${profile.year_of_study}` : ''}
          {profile?.semester ? `, semester ${profile.semester}` : ''}
        </p>

        <section className="mt-10" aria-labelledby="my-units">
          <h2 id="my-units" className="font-display text-xl font-bold">
            Your units
          </h2>

          {failed && (
            <p className="mt-4 text-sm text-danger" role="alert">
              Could not load your units. Refresh the page to try again.
            </p>
          )}

          {!failed && units === null && <p className="mt-4 text-sm text-muted">Loading your units</p>}

          {units?.length === 0 && (
            <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
              You have not enrolled in any units yet. Units you enrol in will appear here.
            </p>
          )}

          {units && units.length > 0 && (
            <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-charcoal">
              {units.map((row) => (
                <li key={row.id} className="px-5 py-4">
                  <p className="font-semibold">{row.unit?.title}</p>
                  <p className="text-sm text-muted">
                    {row.unit?.code}
                    {row.unit?.courses ? `, ${row.unit.courses.name}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  )
}
