import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import AuthShell from '../../components/layout/AuthShell'
import { Alert, Button, TextField } from '../../components/ui'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth()
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = email.trim()

    if (!EMAIL_PATTERN.test(trimmed)) {
      setFieldError('Enter the email address you registered with.')
      return
    }

    setFieldError(undefined)
    setError(null)
    setSubmitting(true)
    const result = await requestPasswordReset(trimmed)
    setSubmitting(false)

    if (result.ok) setSentTo(trimmed)
    else setError(result.message)
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your email and we will send you a link to choose a new password."
      footer={
        <p>
          Remembered it?{' '}
          <Link to="/login" className="font-semibold text-electric hover:underline">
            Back to log in
          </Link>
        </p>
      }
    >
      {sentTo ? (
        <div className="space-y-4">
          <Alert tone="success">
            If an account uses {sentTo}, a reset link is on its way. It can take a few minutes to arrive, so check your
            spam folder too.
          </Alert>
          <Button variant="secondary" onClick={() => setSentTo(null)}>
            Use a different email
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {error && <Alert tone="error">{error}</Alert>}
          <TextField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            error={fieldError}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" loading={submitting} className="w-full">
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
