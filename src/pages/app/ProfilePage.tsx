import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { unwrap } from '../../lib/db'
import { initials, unitLabel } from '../../lib/format'
import { prepareImage } from '../../lib/image'
import { THUMBNAIL_BUCKET } from '../../lib/storage'
import { supabase } from '../../lib/supabase'
import { Alert, Button, ErrorPanel, PageHeader, SelectField, Skeleton, TextField } from '../../components/ui'

const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/
const YEARS = [1, 2, 3, 4, 5, 6]
const SEMESTERS = [1, 2, 3]
const AVATAR_MARKER = `/object/public/${THUMBNAIL_BUCKET}/`

type Form = {
  fullName: string
  username: string
  universityId: string
  courseId: string
  year: string
  semester: string
}

type FieldErrors = Partial<Record<keyof Form, string>>
type UsernameStatus = 'idle' | 'checking' | 'available' | 'taken' | 'error'

/** The storage path of an avatar from its public URL, or null when the URL is not one of ours. */
function avatarPath(url: string | null): string | null {
  if (!url) return null
  const index = url.indexOf(AVATAR_MARKER)
  return index === -1 ? null : decodeURIComponent(url.slice(index + AVATAR_MARKER.length).split('?')[0])
}

export default function ProfilePage() {
  const { user, profile, updateProfile } = useAuth()
  const userId = user?.id ?? ''

  const catalog = useAsyncData(async () => {
    const universities = unwrap(
      await supabase.from('universities').select('id, name').eq('is_active', true).order('name'),
    )
    const courses = unwrap(
      await supabase.from('courses').select('id, name, code, university_id').eq('is_published', true).order('name'),
    )
    return { universities, courses }
  }, [])

  const [form, setForm] = useState<Form | null>(null)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>('idle')

  const [avatarBusy, setAvatarBusy] = useState(false)
  const [avatarMessage, setAvatarMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // Fill the form once, when the profile first arrives.
  useEffect(() => {
    if (!profile || form) return
    setForm({
      fullName: profile.full_name ?? '',
      username: profile.username ?? '',
      universityId: profile.university_id ?? '',
      courseId: profile.course_id ?? '',
      year: profile.year_of_study ? String(profile.year_of_study) : '',
      semester: profile.semester ? String(profile.semester) : '',
    })
  }, [profile, form])

  const candidate = form?.username.trim().toLowerCase() ?? ''
  const unchanged = candidate === (profile?.username ?? '')

  useEffect(() => {
    if (!form || unchanged || !USERNAME_PATTERN.test(candidate)) {
      setUsernameStatus('idle')
      return
    }
    let active = true
    setUsernameStatus('checking')
    const timer = window.setTimeout(() => {
      void supabase.rpc('is_username_available', { p_username: candidate }).then(({ data, error }) => {
        if (!active) return
        setUsernameStatus(error ? 'error' : data ? 'available' : 'taken')
      })
    }, 450)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [candidate, unchanged, form === null])

  if (catalog.error) return <ErrorPanel message={catalog.error} onRetry={catalog.reload} />
  if (!profile || !form || (catalog.loading && !catalog.data)) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-28" />
        <Skeleton className="h-96" />
      </div>
    )
  }

  const universities = catalog.data?.universities ?? []
  const courses = (catalog.data?.courses ?? []).filter((course) => course.university_id === form.universityId)

  function update<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((current) => (current ? { ...current, [key]: value } : current))
    setErrors((current) => ({ ...current, [key]: undefined }))
    setMessage(null)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!form) return

    const next: FieldErrors = {}
    if (form.fullName.trim().length < 2) next.fullName = 'Enter your full name.'
    if (!USERNAME_PATTERN.test(candidate)) {
      next.username = 'Use 3 to 20 characters: lowercase letters, numbers and underscores.'
    } else if (usernameStatus === 'taken') {
      next.username = 'That username is already taken.'
    }
    if (!form.universityId) next.universityId = 'Choose your university.'
    if (!form.courseId) next.courseId = 'Choose your course.'
    if (!form.year) next.year = 'Choose your year.'
    if (!form.semester) next.semester = 'Choose your semester.'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSaving(true)
    setMessage(null)
    const result = await updateProfile({
      full_name: form.fullName.trim(),
      username: candidate,
      university_id: form.universityId,
      course_id: form.courseId,
      year_of_study: Number(form.year),
      semester: Number(form.semester),
    })
    setSaving(false)

    if (result.ok) {
      setMessage({ tone: 'success', text: 'Your profile is saved.' })
    } else if (result.kind === 'username_taken') {
      setErrors({ username: result.message })
    } else {
      setMessage({ tone: 'error', text: result.message })
    }
  }

  async function removeOldAvatar(url: string | null) {
    const path = avatarPath(url)
    if (path && path.startsWith(`avatars/${userId}/`)) {
      await supabase.storage.from(THUMBNAIL_BUCKET).remove([path])
    }
  }

  async function handleAvatar(file: File | undefined) {
    if (!file || !profile) return
    setAvatarBusy(true)
    setAvatarMessage(null)
    try {
      const image = await prepareImage(file, { maxEdge: 512 })
      const path = `avatars/${userId}/avatar-${Date.now()}.${image.extension}`
      const upload = await supabase.storage
        .from(THUMBNAIL_BUCKET)
        .upload(path, image.blob, { contentType: image.blob.type, cacheControl: '31536000' })
      if (upload.error) throw new Error('Could not upload your photo. Try again in a moment.')

      const publicUrl = supabase.storage.from(THUMBNAIL_BUCKET).getPublicUrl(path).data.publicUrl
      const previous = profile.avatar_url
      const result = await updateProfile({ avatar_url: publicUrl })
      if (!result.ok) {
        await supabase.storage.from(THUMBNAIL_BUCKET).remove([path])
        throw new Error(result.message)
      }
      await removeOldAvatar(previous)
      setAvatarMessage({ tone: 'success', text: 'Profile photo updated.' })
    } catch (cause) {
      setAvatarMessage({ tone: 'error', text: cause instanceof Error ? cause.message : 'Could not update your photo.' })
    }
    setAvatarBusy(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  async function handleRemoveAvatar() {
    if (!profile?.avatar_url) return
    setAvatarBusy(true)
    setAvatarMessage(null)
    const previous = profile.avatar_url
    const result = await updateProfile({ avatar_url: null })
    if (result.ok) {
      await removeOldAvatar(previous)
      setAvatarMessage({ tone: 'success', text: 'Profile photo removed.' })
    } else {
      setAvatarMessage({ tone: 'error', text: result.message })
    }
    setAvatarBusy(false)
  }

  const usernameHint =
    usernameStatus === 'checking'
      ? 'Checking availability'
      : usernameStatus === 'available'
        ? 'This username is available.'
        : usernameStatus === 'error'
          ? 'Could not check availability. We will check again when you save.'
          : 'Lowercase letters, numbers and underscores, 3 to 20 characters.'

  return (
    <div className="max-w-3xl">
      <PageHeader title="My profile" description="This is how you appear on SmartStudy." />

      <section aria-labelledby="photo-heading" className="mb-6 rounded-2xl border border-line bg-charcoal p-6">
        <h2 id="photo-heading" className="font-display text-xl font-bold tracking-tight">
          Profile photo
        </h2>
        <div className="mt-4 flex flex-wrap items-center gap-5">
          {profile.avatar_url ? (
            <img src={profile.avatar_url} alt="Your profile photo" className="size-24 rounded-full object-cover" />
          ) : (
            <span className="grid size-24 place-items-center rounded-full bg-brand text-2xl font-bold text-white">
              {initials(profile.full_name, profile.username ?? 'S')}
            </span>
          )}
          <div>
            <input
              ref={fileRef}
              id="avatar-file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(event) => void handleAvatar(event.target.files?.[0])}
            />
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" loading={avatarBusy} onClick={() => fileRef.current?.click()}>
                {profile.avatar_url ? 'Change photo' : 'Upload photo'}
              </Button>
              {profile.avatar_url && (
                <Button variant="ghost" disabled={avatarBusy} onClick={() => void handleRemoveAvatar()}>
                  Remove
                </Button>
              )}
            </div>
            <p className="mt-2 text-sm text-muted">JPEG, PNG or WebP. We resize it for you.</p>
          </div>
        </div>
        {avatarMessage && (
          <Alert tone={avatarMessage.tone} className="mt-4">
            {avatarMessage.text}
          </Alert>
        )}
      </section>

      <form
        onSubmit={(event) => void save(event)}
        noValidate
        className="space-y-5 rounded-2xl border border-line bg-charcoal p-6"
      >
        <h2 className="font-display text-xl font-bold tracking-tight">Your details</h2>

        {message && <Alert tone={message.tone}>{message.text}</Alert>}

        <TextField label="Email" value={profile.email ?? ''} disabled readOnly hint="Your email is used to sign in and cannot be changed here." />

        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Full name"
            autoComplete="name"
            value={form.fullName}
            error={errors.fullName}
            onChange={(event) => update('fullName', event.target.value)}
          />
          <TextField
            label="Username"
            autoComplete="username"
            value={form.username}
            error={errors.username}
            hint={usernameHint}
            onChange={(event) => update('username', event.target.value.toLowerCase())}
          />
        </div>

        <SelectField
          label="University"
          value={form.universityId}
          error={errors.universityId}
          onChange={(event) => {
            update('universityId', event.target.value)
            update('courseId', '')
          }}
        >
          <option value="">Choose your university</option>
          {universities.map((university) => (
            <option key={university.id} value={university.id}>
              {university.name}
            </option>
          ))}
        </SelectField>

        <SelectField
          label="Course"
          value={form.courseId}
          error={errors.courseId}
          disabled={!form.universityId}
          onChange={(event) => update('courseId', event.target.value)}
        >
          <option value="">{form.universityId ? 'Choose your course' : 'Choose a university first'}</option>
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {unitLabel(course.code, course.name)}
            </option>
          ))}
        </SelectField>

        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField label="Year of study" value={form.year} error={errors.year} onChange={(event) => update('year', event.target.value)}>
            <option value="">Choose year</option>
            {YEARS.map((year) => (
              <option key={year} value={year}>
                Year {year}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Semester"
            value={form.semester}
            error={errors.semester}
            onChange={(event) => update('semester', event.target.value)}
          >
            <option value="">Choose semester</option>
            {SEMESTERS.map((semester) => (
              <option key={semester} value={semester}>
                Semester {semester}
              </option>
            ))}
          </SelectField>
        </div>

        <div className="flex justify-end">
          <Button type="submit" loading={saving}>
            Save changes
          </Button>
        </div>
      </form>
    </div>
  )
}
