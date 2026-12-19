import { useState } from 'react'
import { Link } from 'react-router'
import { homePathFor, useAuth } from '../../context/AuthContext'
import Logo from '../Logo'
import { buttonStyles } from '../ui'

const links = [
  { href: '#benefits', label: 'Why SmartStudy' },
  { href: '#units', label: 'Units' },
]

export default function Navbar() {
  const { session, profile, loading } = useAuth()
  const [open, setOpen] = useState(false)
  const signedIn = !loading && session !== null

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-navy/85 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5" aria-label="Main">
        <Logo />

        <ul className="hidden items-center gap-8 md:flex">
          {links.map((link) => (
            <li key={link.href}>
              <a href={link.href} className="text-sm font-medium text-muted transition-colors hover:text-ink">
                {link.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="hidden items-center gap-2 md:flex">
          {signedIn ? (
            <Link to={homePathFor(profile)} className={buttonStyles.primary}>
              Open dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className={buttonStyles.ghost}>
                Log in
              </Link>
              <Link to="/register" className={buttonStyles.primary}>
                Sign up
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="grid size-10 place-items-center rounded-xl border border-line text-ink md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((value) => !value)}
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </nav>

      {open && (
        <div id="mobile-menu" className="border-t border-line bg-navy px-5 pb-5 pt-3 md:hidden">
          <ul className="space-y-1">
            {links.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-lg px-3 py-3 text-base font-medium text-ink hover:bg-charcoal"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-4 grid gap-2">
            {signedIn ? (
              <Link to={homePathFor(profile)} className={buttonStyles.primary}>
                Open dashboard
              </Link>
            ) : (
              <>
                <Link to="/register" className={buttonStyles.primary}>
                  Sign up
                </Link>
                <Link to="/login" className={buttonStyles.secondary}>
                  Log in
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
