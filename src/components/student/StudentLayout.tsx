import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { initials } from '../../lib/format'
import Logo from '../Logo'
import GlobalSearch from './GlobalSearch'
import { Icon, type IconName } from './icons'
import { ModuleProvider } from '../../context/ModuleContext'


const navItems: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/app', label: 'Dashboard', icon: 'dashboard', end: true },
  { to: '/app/units', label: 'Browse Units', icon: 'browse' },
  { to: '/app/my-units', label: 'My Units', icon: 'units' },
  { to: '/app/episodes', label: 'All Episodes', icon: 'episodes' },
  { to: '/app/past-papers', label: 'Past Papers', icon: 'papers' },
  { to: '/app/revision', label: 'Revision Materials', icon: 'revision' },
  { to: '/app/ai-examiner', label: 'AI Examiner', icon: 'exam' },
  { to: '/app/bookmarks', label: 'My Bookmarks', icon: 'bookmark' },
  { to: '/app/notes', label: 'My Notes', icon: 'notes' },
  { to: '/app/progress', label: 'Study Progress', icon: 'progress' },
  { to: '/app/profile', label: 'My Profile', icon: 'profile' },
  { to: '/app/settings', label: 'Settings', icon: 'settings' },
]

const itemBase =
  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors'

function SidebarContent({ onLogout }: { onLogout: () => void }) {
  const { isAdmin } = useAuth()

  return (
    <div className="flex h-full flex-col">
      <div className="px-5 py-5">
        <Logo />
      </div>

      <nav aria-label="Student" className="flex-1 overflow-y-auto px-3 pb-4">
        <ul className="space-y-1">
          {navItems.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `${itemBase} ${
                    isActive ? 'bg-raised text-ink shadow-[inset_3px_0_0_var(--color-electric)]' : 'text-muted hover:bg-raised/60 hover:text-ink'
                  }`
                }
              >
                <Icon name={item.icon} />
                {item.label}
              </NavLink>
            </li>
          ))}
          <li>
            <button type="button" onClick={onLogout} className={`${itemBase} text-muted hover:bg-raised/60 hover:text-ink`}>
              <Icon name="logout" />
              Logout
            </button>
          </li>
        </ul>
      </nav>

      {isAdmin && (
        <div className="border-t border-line p-3">
          <Link to="/admin" className={`${itemBase} text-electric hover:bg-raised/60`}>
            <Icon name="shield" />
            Admin area
          </Link>
        </div>
      )}
    </div>
  )
}

function StudentShell() {
  const { profile, signOut } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const location = useLocation()
  const navigate = useNavigate()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)

  // Close the drawer after navigating, and with Escape.
  useEffect(() => {
    setDrawerOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!drawerOpen) return
    closeRef.current?.focus()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [drawerOpen])

  async function handleLogout() {
    await signOut()
    navigate('/', { replace: true })
  }

  const displayName = profile?.full_name ?? profile?.username ?? profile?.email ?? 'Student'

  return (
    <div className="min-h-screen bg-navy lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-charcoal focus:px-4 focus:py-2"
      >
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-screen border-r border-line bg-charcoal lg:block">
        <SidebarContent onLogout={() => void handleLogout()} />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-black/60"
            onClick={() => setDrawerOpen(false)}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-line bg-charcoal shadow-2xl"
          >
            <button
              ref={closeRef}
              type="button"
              aria-label="Close menu"
              onClick={() => setDrawerOpen(false)}
              className="absolute right-3 top-4 grid size-9 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink"
            >
              <Icon name="close" />
            </button>
            <SidebarContent onLogout={() => void handleLogout()} />
          </aside>
        </div>
      )}

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-navy/85 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-8">
            <button
              type="button"
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-line text-ink lg:hidden"
            >
              <Icon name="menu" />
            </button>

            <GlobalSearch />

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="grid size-10 place-items-center rounded-xl border border-line text-ink transition-colors hover:bg-raised"
              >
                <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
              </button>

              <Link
                to="/app/profile"
                className="flex items-center gap-2 rounded-xl py-1 pl-1 pr-1 hover:bg-raised sm:pr-3"
                aria-label={`${displayName}, open profile`}
              >
                {profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt=""
                    className="size-9 rounded-full object-cover"
                    width={36}
                    height={36}
                  />
                ) : (
                  <span className="grid size-9 place-items-center rounded-full bg-brand text-sm font-bold text-white">
                    {initials(profile?.full_name, profile?.username ?? 'S')}
                  </span>
                )}
                <span className="hidden max-w-36 truncate text-sm font-medium sm:block">{displayName}</span>
              </Link>
            </div>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-8 sm:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

/** The active-module selection must be available to the top bar (global search) as well as the pages. */
export default function StudentLayout() {
  return (
    <ModuleProvider>
      <StudentShell />
    </ModuleProvider>
  )
}
