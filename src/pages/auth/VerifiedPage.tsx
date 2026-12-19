import { Link } from 'react-router'
import { homePathFor, useAuth } from '../../context/AuthContext'
import AuthShell from '../../components/layout/AuthShell'
import { FullScreenLoader } from '../../components/FullScreenMessage'
import { Alert, buttonStyles } from '../../components/ui'

function linkErrorFromUrl(): string | null {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const search = new URLSearchParams(window.location.search)
  return hash.get('error_description') ?? search.get('error_description')
}

/** Landing spot for the confirmation link in the signup email. */
export default function VerifiedPage() {
  const { session, profile, loading } = useAuth()

  if (loading) return <FullScreenLoader />

  const linkError = linkErrorFromUrl()

  if (linkError && !session) {
    return (
      <AuthShell title="We could not confirm your email">
        <div className="space-y-5">
          <Alert tone="error">
            {linkError.replace(/\+/g, ' ')} Confirmation links expire after an hour and work once.
          </Alert>
          <p className="text-sm text-muted">
            Log in with your username or email and we will offer to send a fresh confirmation link.
          </p>
          <Link to="/login" className={buttonStyles.primary}>
            Go to log in
          </Link>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Your email is confirmed"
      subtitle={session ? 'You are logged in and ready to start.' : 'Log in to start using SmartStudy.'}
    >
      <Link to={session ? homePathFor(profile) : '/login'} className={buttonStyles.primary}>
        {session ? 'Open my dashboard' : 'Go to log in'}
      </Link>
    </AuthShell>
  )
}
