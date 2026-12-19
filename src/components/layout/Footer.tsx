import { Link } from 'react-router'
import Logo from '../Logo'

export default function Footer() {
  return (
    <footer className="border-t border-line bg-charcoal">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
            Lecture episodes, revision notes and past papers for your university units, in one place.
          </p>
        </div>

        <nav aria-label="Explore">
          <h2 className="text-sm font-semibold text-ink">Explore</h2>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li>
              <a href="#benefits" className="hover:text-ink">
                Why SmartStudy
              </a>
            </li>
            <li>
              <a href="#units" className="hover:text-ink">
                Units open now
              </a>
            </li>
          </ul>
        </nav>

        <nav aria-label="Account">
          <h2 className="text-sm font-semibold text-ink">Account</h2>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li>
              <Link to="/register" className="hover:text-ink">
                Create an account
              </Link>
            </li>
            <li>
              <Link to="/login" className="hover:text-ink">
                Log in
              </Link>
            </li>
            <li>
              <Link to="/forgot-password" className="hover:text-ink">
                Reset your password
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-line">
        <p className="mx-auto max-w-6xl px-5 py-5 text-sm text-muted">
          &copy; {new Date().getFullYear()} SmartStudy. All rights reserved.
        </p>
      </div>
    </footer>
  )
}
