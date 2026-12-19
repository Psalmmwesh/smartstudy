import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import AuthShell from '../../components/layout/AuthShell'
import { Alert, Button, SelectField, TextField } from '../../components/ui'

const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/

type Option = { id: string; label: string }
type UsernameStatus = 'idle' | 'checking' | 'available' | 'taken' | 'error'

type FormState = {
  fullName: string
  username: string
  email: string
  password: string
  confirm: string
  universityId: string
  courseId: string
  yearOfStudy: string
  semester: string
}

type Errors = Partial<Record<keyof FormState, string>>

const initialForm: FormState = {
  fullName: '',
  username: '',
  email: '',
  password: '',
  confirm: '',
  universityId: '',
  courseId: '',
  yearOfStudy: '',
  semester: '',
}

const YEARS = [1, 2, 3, 4, 5, 6]
const SEMESTERS = [1, 2, 3]

export default function RegisterPage() {
  const { signUp, resendVerification } = useAuth()

  const [form, setForm] = useState<FormState>(initialForm)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [universities, setUniversities] = useState<Option[]>([])
  const [courses, setCourses] = useState<Option[]>([])
  const [loadingUniversities, setLoadingUniversities] = useState(true)
  const [loadingCourses, setLoadingCourses] = useState(false)
  const [catalogError, setCatalogError] = useState<string | null>(null)

  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>('idle')

  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const [resendMessage, setResendMessage] = useState<string | null>(null)

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  // Universities for the dropdown (readable before login).
  useEffect(() => {
    let active = true
    void supabase
      .from('universities')
      .select('id, name')
      .eq('is_active', true)
      .order('name')
      .then(({ data, error }) => {
        if (!active) return
        if (error) setCatalogError('Could not load universities. Refresh the page to try again.')
        else setUniversities((data ?? []).map((row) => ({ id: row.id, label: row.name })))
        setLoadingUniversities(false)
      })
    return () => {
      active = false
    }
  }, [])

  // Programmes for the chosen university.
  useEffect(() => {
    if (!form.universityId) {
      setCourses([])
      return
    }

    let active = true
    setLoadingCourses(true)
    void supabase
      .from('courses')
      .select('id, code, name')
      .eq('university_id', form.universityId)
      .eq('is_published', true)
      .order('name')
      .then(({ data, error }) => {
        if (!active) return
        if (error) setCatalogError('Could not load programmes. Choose the university again to retry.')
        else {
          setCatalogError(null)
          setCourses((data ?? []).map((row) => ({ id: row.id, label: `${row.name} (${row.code})` })))
        }
        setLoadingCourses(false)
      })
    return () => {
      active = false
    }
  }, [form.universityId])

  // Live username availability check, 450 ms after the last keystroke.
  useEffect(() => {
    const candidate = form.username.trim().toLowerCase()
    if (!USERNAME_PATTERN.test(candidate)) {
      setUsernameStatus('idle')
      return
    }

    setUsernameStatus('checking')
    let active = true
    const timer = window.setTimeout(() => {
      void supabase.rpc('is_username_available', { p_username: candidate }).then(({ data, error }) => {
        if (!active) return
        if (error) setUsernameStatus('error')
        else setUsernameStatus(data ? 'available' : 'taken')
      })
    }, 450)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [form.username])

  // Cooldown for the resend button.
  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  function validate(): Errors {
    const next: Errors = {}
    const username = form.username.trim().toLowerCase()

    if (form.fullName.trim().length < 2) next.fullName = 'Enter your full name.'

    if (!USERNAME_PATTERN.test(username)) {
      next.username = 'Use 3 to 20 characters: lowercase letters, numbers and underscores.'
    } else if (usernameStatus === 'taken') {
      next.username = 'That username is already taken.'
    }

    if (!EMAIL_PATTERN.test(form.email.trim())) next.email = 'Enter a valid email address.'
    if (!PASSWORD_PATTERN.test(form.password)) {
      next.password = 'Use at least 8 characters, with at least one letter and one number.'
    }
    if (form.confirm !== form.password) next.confirm = 'The passwords do not match.'

    if (!form.universityId) next.universityId = 'Choose your university.'
    if (!form.courseId) next.courseId = 'Choose your programme.'
    if (!form.yearOfStudy) next.yearOfStudy = 'Choose your year of study.'
    if (!form.semester) next.semester = 'Choose your semester.'

    return next
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)

    const nextErrors = validate()
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    const result = await signUp({
      fullName: form.fullName,
      username: form.username,
      email: form.email,
      password: form.password,
      universityId: form.universityId,
      courseId: form.courseId,
      yearOfStudy: Number(form.yearOfStudy),
      semester: Number(form.semester),
    })
    setSubmitting(false)

    if (!result.ok) {
      if (result.kind === 'username_taken') {
        setUsernameStatus('taken')
        setErrors({ username: result.message })
      } else if (result.kind === 'email_taken') {
        setErrors({ email: result.message })
      } else if (result.kind === 'weak_password') {
        setErrors({ password: result.message })
      } else {
        setFormError(result.message)
      }
      return
    }

    // With email confirmation off there is already a session and GuestRoute redirects.
    if (result.needsVerification) {
      setRegisteredEmail(form.email.trim().toLowerCase())
      setCooldown(60)
    }
  }

  async function handleResend() {
    if (!registeredEmail || cooldown > 0) return
    setResendMessage(null)
    const result = await resendVerification(registeredEmail)
    if (result.ok) {
      setResendMessage('Confirmation email sent again.')
      setCooldown(60)
    } else {
      setResendMessage(result.message)
    }
  }

  if (registeredEmail) {
    return (
      <AuthShell
        title="Check your email"
        subtitle={`We sent a confirmation link to ${registeredEmail}. Open it to activate your account.`}
      >
        <div className="space-y-5">
          <Alert tone="info">
            The link expires after an hour. If you cannot find the email, check your spam folder.
          </Alert>
          {resendMessage && <Alert tone="success">{resendMessage}</Alert>}
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => void handleResend()} disabled={cooldown > 0}>
              {cooldown > 0 ? `Resend email in ${cooldown}s` : 'Resend email'}
            </Button>
            <Link
              to="/login"
              className="inline-flex items-center rounded-xl px-5 py-3 text-sm font-semibold text-electric hover:underline"
            >
              Go to log in
            </Link>
          </div>
        </div>
      </AuthShell>
    )
  }

  const usernameHint =
    usernameStatus === 'checking'
      ? 'Checking availability'
      : usernameStatus === 'available'
        ? 'Username is available'
        : usernameStatus === 'error'
          ? 'Could not check availability right now. We will check again when you submit.'
          : 'Lowercase letters, numbers and underscores, 3 to 20 characters.'

  return (
    <AuthShell
      wide
      title="Create your account"
      subtitle="Tell us where you study so we can show the right programmes and units."
      footer={
        <p>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-electric hover:underline">
            Log in
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="grid gap-5 sm:grid-cols-2">
        {formError && (
          <Alert tone="error" className="sm:col-span-2">
            {formError}
          </Alert>
        )}
        {catalogError && (
          <Alert tone="error" className="sm:col-span-2">
            {catalogError}
          </Alert>
        )}

        <TextField
          label="Full name"
          name="fullName"
          autoComplete="name"
          value={form.fullName}
          error={errors.fullName}
          onChange={(e) => update('fullName', e.target.value)}
          className="sm:col-span-2"
        />

        <TextField
          label="Username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={form.username}
          error={errors.username}
          hint={usernameHint}
          onChange={(e) => update('username', e.target.value.toLowerCase())}
        />

        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={form.email}
          error={errors.email}
          onChange={(e) => update('email', e.target.value)}
        />

        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          error={errors.password}
          hint="At least 8 characters, with a letter and a number."
          onChange={(e) => update('password', e.target.value)}
        />

        <TextField
          label="Confirm password"
          name="confirm"
          type="password"
          autoComplete="new-password"
          value={form.confirm}
          error={errors.confirm}
          onChange={(e) => update('confirm', e.target.value)}
        />

        <SelectField
          label="University"
          name="universityId"
          value={form.universityId}
          error={errors.universityId}
          disabled={loadingUniversities}
          onChange={(e) => {
            update('universityId', e.target.value)
            update('courseId', '')
          }}
          className="sm:col-span-2"
        >
          <option value="">{loadingUniversities ? 'Loading universities' : 'Choose your university'}</option>
          {universities.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </SelectField>

        <SelectField
          label="Course or programme"
          name="courseId"
          value={form.courseId}
          error={errors.courseId}
          disabled={!form.universityId || loadingCourses}
          hint={
            form.universityId && !loadingCourses && courses.length === 0
              ? 'No programmes are published for this university yet.'
              : undefined
          }
          onChange={(e) => update('courseId', e.target.value)}
          className="sm:col-span-2"
        >
          <option value="">
            {!form.universityId
              ? 'Choose a university first'
              : loadingCourses
                ? 'Loading programmes'
                : 'Choose your programme'}
          </option>
          {courses.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </SelectField>

        <SelectField
          label="Year of study"
          name="yearOfStudy"
          value={form.yearOfStudy}
          error={errors.yearOfStudy}
          onChange={(e) => update('yearOfStudy', e.target.value)}
        >
          <option value="">Choose year</option>
          {YEARS.map((year) => (
            <option key={year} value={year}>
              Year {year}
            </option>
          ))}
        </SelectField>

        <SelectField
          label="Semester"
          name="semester"
          value={form.semester}
          error={errors.semester}
          onChange={(e) => update('semester', e.target.value)}
        >
          <option value="">Choose semester</option>
          {SEMESTERS.map((semester) => (
            <option key={semester} value={semester}>
              Semester {semester}
            </option>
          ))}
        </SelectField>

        <Button type="submit" loading={submitting} className="w-full sm:col-span-2">
          Create account
        </Button>
      </form>
    </AuthShell>
  )
}
