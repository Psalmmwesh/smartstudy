import { NavLink, Outlet, useNavigate } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import Logo from '../Logo'
import { Icon } from '../student/icons'
import { Button } from '../ui'

const LINKS = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/catalog', label: 'Universities and courses', end: false },
  { to: '/admin/units', label: 'Units and episodes', end: false },
  { to: '/admin/documents', label: 'Documents', end: false },
  { to: '/admin/ai-examiner', label: 'AI Examiner', end: false },
  { to: '/admin/students', label: 'Students', end: false },
]

export default function AdminLayout() {
  const { profile, signOut } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()

  async function handleLogout() {
    await signOut()
    navigate('/', { replace: true })
  }

  return (
    <div className="min-h-screen bg-navy">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-charcoal focus:px-4 focus:py-2"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-line bg-navy/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-8">
          <Logo />
          <span className="rounded-md border border-violet/40 bg-violet/10 px-2 py-0.5 text-xs font-semibold text-violet">
            Admin
          </span>

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden max-w-48 truncate text-sm text-muted md:block">{profile?.email}</span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="grid size-10 place-items-center rounded-xl border border-line text-ink transition-colors hover:bg-raised"
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            </button>
            <NavLink to="/app" className="rounded-xl px-3 py-2 text-sm font-semibold text-electric hover:underline">
              Student view
            </NavLink>
            <Button variant="secondary" className="!px-4 !py-2" onClick={() => void handleLogout()}>
              Log out
            </Button>
          </div>

          <nav aria-label="Admin" className="-mb-1 flex w-full gap-1 overflow-x-auto pb-1">
            {LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `shrink-0 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                    isActive ? 'bg-raised text-ink' : 'text-muted hover:text-ink'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-8 sm:py-10">
        <Outlet />
      </main>
    </div>
  )
}
