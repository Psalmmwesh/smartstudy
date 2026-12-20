import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { Alert, Button, PageHeader, TextField, Toggle } from '../../components/ui'

const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/

type Errors = Partial<Record<'current' | 'next' | 'confirm', string>>

export default function SettingsPage() {
  const { theme, toggleTheme } = useTheme()
  const { changePassword, profile } = useAuth()

  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const found: Errors = {}
    if (!current) found.current = 'Enter your current password.'
    if (!PASSWORD_PATTERN.test(next)) found.next = 'Use at least 8 characters, with a letter and a number.'
    else if (next === current) found.next = 'Choose a password different from your current one.'
    if (confirm !== next) found.confirm = 'The two passwords do not match.'
    setErrors(found)
    setMessage(null)
    if (Object.keys(found).length > 0) return

    setSaving(true)
    const result = await changePassword(current, next)
    setSaving(false)

    if (result.ok) {
      setCurrent('')
      setNext('')
      setConfirm('')
      setMessage({ tone: 'success', text: 'Your password is changed.' })
    } else if (result.kind === 'invalid_credentials') {
      setErrors({ current: result.message })
    } else if (result.kind === 'weak_password' || result.kind === 'same_password') {
      setErrors({ next: result.message })
    } else {
      setMessage({ tone: 'error', text: result.message })
    }
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" description="Choose how SmartStudy looks and keep your account secure." />

      <section aria-labelledby="appearance-heading" className="mb-6 rounded-2xl border border-line bg-charcoal p-6">
        <h2 id="appearance-heading" className="font-display text-xl font-bold tracking-tight">
          Appearance
        </h2>
        <div className="mt-4">
          <Toggle
            label="Light theme"
            description="Off uses the dark navy theme. Your choice is remembered on this device."
            checked={theme === 'light'}
            onChange={() => toggleTheme()}
          />
        </div>
      </section>

      <section aria-labelledby="account-heading" className="mb-6 rounded-2xl border border-line bg-charcoal p-6">
        <h2 id="account-heading" className="font-display text-xl font-bold tracking-tight">
          Account
        </h2>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Email</dt>
            <dd className="font-medium">{profile?.email ?? 'Not available'}</dd>
          </div>
          <div>
            <dt className="text-muted">Username</dt>
            <dd className="font-medium">{profile?.username ?? 'Not set'}</dd>
          </div>
        </dl>
        <p className="mt-4 text-sm text-muted">
          To change your name, username, course or photo, open{' '}
          <Link to="/app/profile" className="text-electric hover:underline">
            My profile
          </Link>
          .
        </p>
      </section>

      <form
        onSubmit={(event) => void submit(event)}
        noValidate
        className="space-y-5 rounded-2xl border border-line bg-charcoal p-6"
      >
        <h2 className="font-display text-xl font-bold tracking-tight">Change password</h2>
        {message && <Alert tone={message.tone}>{message.text}</Alert>}

        <TextField
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={current}
          error={errors.current}
          onChange={(event) => setCurrent(event.target.value)}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            value={next}
            error={errors.next}
            hint="At least 8 characters, with a letter and a number."
            onChange={(event) => setNext(event.target.value)}
          />
          <TextField
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={confirm}
            error={errors.confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </div>
        <div className="flex justify-end">
          <Button type="submit" loading={saving}>
            Change password
          </Button>
        </div>
      </form>
    </div>
  )
}
