import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import Logo from '../../components/Logo'
import { Button } from '../../components/ui'

type Counts = { students: number; courses: number; units: number; suspended: number }

export default function AdminHomePage() {
  const { profile, signOut } = useAuth()
  const [counts, setCounts] = useState<Counts | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    const total = (result: { count: number | null; error: unknown }) => {
      if (result.error) throw result.error
      return result.count ?? 0
    }

    Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'STUDENT'),
      supabase.from('courses').select('id', { count: 'exact', head: true }),
      supabase.from('units').select('id', { count: 'exact', head: true }),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('is_suspended', true),
    ])
      .then(([students, courses, units, suspended]) => {
        if (active) {
          setCounts({
            students: total(students),
            courses: total(courses),
            units: total(units),
            suspended: total(suspended),
          })
        }
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [])

  const items: { label: string; value: number | undefined }[] = [
    { label: 'Students', value: counts?.students },
    { label: 'Programmes', value: counts?.courses },
    { label: 'Units', value: counts?.units },
    { label: 'Suspended accounts', value: counts?.suspended },
  ]

  return (
    <div className="min-h-screen bg-navy">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Logo />
          <div className="flex items-center gap-2">
            <Link to="/app" className="rounded-xl px-4 py-2 text-sm font-semibold text-electric hover:underline">
              Student view
            </Link>
            <Button variant="secondary" onClick={() => void signOut()}>
              Log out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-12">
        <h1 className="font-display text-4xl font-bold tracking-tight">Admin</h1>
        <p className="mt-2 text-muted">Signed in as {profile?.email}</p>

        {failed && (
          <p className="mt-6 text-sm text-danger" role="alert">
            Could not load the totals. Refresh the page to try again.
          </p>
        )}

        <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => (
            <div key={item.label} className="rounded-2xl border border-line bg-charcoal p-5">
              <dt className="text-sm text-muted">{item.label}</dt>
              <dd className="mt-2 font-display text-4xl font-bold">{item.value ?? '–'}</dd>
            </div>
          ))}
        </dl>
      </main>
    </div>
  )
}
