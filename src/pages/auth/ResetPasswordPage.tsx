import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import AuthShell from '../../components/layout/AuthShell'
import { FullScreenLoader } from '../../components/FullScreenMessage'
import { Alert, Button, TextField } from '../../components/ui'

const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/

function linkErrorFromUrl(): string | null {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const search = new URLSearchParams(window.location.search)
  return params.get('error_description') ?? search.get('error_description')
}

export default function ResetPasswordPage() {
  const { session, loading, updatePassword, signOut } = useAuth()
  const navigate = useNavigate()

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (loading) return <FullScreenLoader />

  if (!session) {
    const reason = linkErrorFromUrl()
    return (
      <AuthShell title="This reset link is no longer valid">
        <div className="space-y-5">
          <Alert tone="error">
            {reason ? reason.replace(/\+/g, ' ') : 'The link has expired or was already used.'} Reset links work once
            and expire after an hour.
          </Alert>
          <Link
            to="/forgot-password"
            className="inline-flex rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white hover:brightness-110"
          >
            Request a new link
          </Link>
        </div>
      </AuthShell>
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors: typeof errors = {}

    if (!PASSWORD_PATTERN.test(password)) {
      nextErrors.password = 'Use at least 8 characters, with at least one letter and one number.'
    }
    if (confirm !== password) nextErrors.confirm = 'The passwords do not match.'

    setErrors(nextErrors)
    setFormError(null)
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    const result = await updatePassword(password)
    if (!result.ok) {
      setSubmitting(false)
      setFormError(result.message)
      return
    }

    await signOut()
    navigate('/login', {
      replace: true,
      state: { notice: 'Password updated. Log in with your new password.' },
    })
  }

  return (
    <AuthShell title="Choose a new password" subtitle="You will log in again with it straight after.">
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        <TextField
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={password}
          error={errors.password}
          hint="At least 8 characters, with a letter and a number."
          onChange={(e) => setPassword(e.target.value)}
        />
        <TextField
          label="Confirm new password"
          name="confirm"
          type="password"
          autoComplete="new-password"
          value={confirm}
          error={errors.confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        <Button type="submit" loading={submitting} className="w-full">
          Update password
        </Button>
      </form>
    </AuthShell>
  )
}
