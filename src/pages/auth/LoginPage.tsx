import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import AuthShell from '../../components/layout/AuthShell'
import { Alert, Button, TextField } from '../../components/ui'

type LocationState = { notice?: string } | null

export default function LoginPage() {
  const { signIn, resendVerification } = useAuth()
  const location = useLocation()
  const notice = (location.state as LocationState)?.notice

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null)
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!identifier.trim() || !password) {
      setError('Enter your username or email and your password.')
      return
    }

    setSubmitting(true)
    setError(null)
    setUnconfirmedEmail(null)
    setResendState('idle')

    const result = await signIn(identifier, password)
    setSubmitting(false)

    if (!result.ok) {
      setError(result.message)
      if (result.kind === 'email_not_confirmed' && result.email) setUnconfirmedEmail(result.email)
    }
    // On success the session changes and GuestRoute moves the user to their home page.
  }

  async function handleResend() {
    if (!unconfirmedEmail) return
    setResendState('sending')
    const result = await resendVerification(unconfirmedEmail)
    setResendState(result.ok ? 'sent' : 'failed')
  }

  return (
    <AuthShell
      title="Log in"
      subtitle="Use your username or your email address."
      footer={
        <p>
          New to SmartStudy?{' '}
          <Link to="/register" className="font-semibold text-electric hover:underline">
            Create an account
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {notice && <Alert tone="success">{notice}</Alert>}
        {error && <Alert tone="error">{error}</Alert>}

        {unconfirmedEmail && (
          <Alert tone="info">
            <p>We sent a confirmation link to {unconfirmedEmail}. Open it, then log in again.</p>
            <button
              type="button"
              onClick={() => void handleResend()}
              disabled={resendState === 'sending' || resendState === 'sent'}
              className="mt-2 font-semibold text-electric hover:underline disabled:opacity-60"
            >
              {resendState === 'sending'
                ? 'Sending'
                : resendState === 'sent'
                  ? 'Confirmation email sent'
                  : 'Resend confirmation email'}
            </button>
            {resendState === 'failed' && (
              <p className="mt-1 text-danger">Could not send the email. Wait a minute and try again.</p>
            )}
          </Alert>
        )}

        <TextField
          label="Username or email"
          name="identifier"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
        />

        <div>
          <TextField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="mt-2 text-right text-sm">
            <Link to="/forgot-password" className="text-muted hover:text-ink hover:underline">
              Forgot your password?
            </Link>
          </p>
        </div>

        <Button type="submit" loading={submitting} className="w-full">
          Log in
        </Button>
      </form>
    </AuthShell>
  )
}
