import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profile } from '../types/database'

export type AuthErrorKind =
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'username_taken'
  | 'email_taken'
  | 'weak_password'
  | 'same_password'
  | 'rate_limited'
  | 'session_missing'
  | 'network'
  | 'unknown'

export type Failure = { ok: false; kind: AuthErrorKind; message: string; email?: string }
export type Success = { ok: true }
export type SignUpSuccess = { ok: true; needsVerification: boolean }

export type SignUpInput = {
  fullName: string
  username: string
  email: string
  password: string
  universityId: string
  courseId: string
  yearOfStudy: number
  semester: number
}

/** The columns a student may change on their own profile. */
export type ProfilePatch = Partial<
  Pick<
    Profile,
    'full_name' | 'username' | 'university_id' | 'course_id' | 'year_of_study' | 'semester' | 'avatar_url'
  >
>

type AuthContextValue = {
  session: Session | null
  user: User | null
  profile: Profile | null
  /** True until the saved session and the profile row have both been read. */
  loading: boolean
  isAdmin: boolean
  isSuspended: boolean
  signIn: (identifier: string, password: string) => Promise<Success | Failure>
  signUp: (input: SignUpInput) => Promise<SignUpSuccess | Failure>
  signOut: () => Promise<void>
  resendVerification: (email: string) => Promise<Success | Failure>
  requestPasswordReset: (email: string) => Promise<Success | Failure>
  updatePassword: (newPassword: string) => Promise<Success | Failure>
  /** Confirms the current password first, then sets the new one. */
  changePassword: (currentPassword: string, newPassword: string) => Promise<Success | Failure>
  /** Saves changes to the signed-in student's own profile row. */
  updateProfile: (patch: ProfilePatch) => Promise<Success | Failure>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function fail(kind: AuthErrorKind, message: string, email?: string): Failure {
  return { ok: false, kind, message, email }
}

function classify(error: { code?: string; message: string; status?: number }): Failure {
  const code = error.code ?? ''
  const message = error.message.toLowerCase()

  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
    return fail('email_not_confirmed', 'Confirm your email address before logging in.')
  }
  if (code === 'invalid_credentials' || message.includes('invalid login credentials')) {
    return fail('invalid_credentials', 'Wrong username, email or password.')
  }
  if (code === 'user_already_exists' || message.includes('already registered')) {
    return fail('email_taken', 'An account with this email already exists.')
  }
  if (code === 'weak_password') {
    return fail('weak_password', 'Choose a stronger password with at least 8 characters, including a letter and a number.')
  }
  if (code === 'same_password') {
    return fail('same_password', 'Your new password must be different from the old one.')
  }
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || error.status === 429) {
    return fail('rate_limited', 'Too many attempts. Wait a minute and try again.')
  }
  if (code === 'session_not_found' || message.includes('auth session missing')) {
    return fail('session_missing', 'Your reset link has expired. Request a new one.')
  }
  if (message.includes('database error saving new user')) {
    return fail('username_taken', 'That username was just taken. Choose another one and try again.')
  }
  if (message.includes('failed to fetch') || message.includes('network')) {
    return fail('network', 'Could not reach SmartStudy. Check your connection and try again.')
  }
  return fail('unknown', 'Something went wrong. Try again in a moment.')
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [initializing, setInitializing] = useState(true)
  // The user id whose profile fetch has finished (successfully or not).
  const [profileSettledFor, setProfileSettledFor] = useState<string | null>(null)

  const userId = session?.user.id ?? null

  // Persistent session: read the stored session, then follow every auth event.
  useEffect(() => {
    let active = true

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setInitializing(false)
    })

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      // Only set state here. Calling other Supabase methods inside this callback can deadlock.
      setSession(nextSession)
      setInitializing(false)
    })

    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  const fetchProfile = useCallback(async (id: string) => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle()
    return error ? null : data
  }, [])

  // Load the profile whenever the signed-in user changes (not on token refreshes).
  useEffect(() => {
    if (!userId) {
      setProfile(null)
      setProfileSettledFor(null)
      return
    }

    let active = true
    void fetchProfile(userId).then((row) => {
      if (!active) return
      setProfile(row)
      setProfileSettledFor(userId)
    })

    return () => {
      active = false
    }
  }, [userId, fetchProfile])

  const refreshProfile = useCallback(async () => {
    if (!userId) return
    const row = await fetchProfile(userId)
    setProfile(row)
    setProfileSettledFor(userId)
  }, [userId, fetchProfile])

  const signIn = useCallback<AuthContextValue['signIn']>(async (identifier, password) => {
    const trimmed = identifier.trim()
    if (!trimmed) return fail('invalid_credentials', 'Enter your username or email and password.')

    // Email login goes directly through Supabase Auth. Username lookup stays server-side.
    if (trimmed.includes('@')) {
      const email = trimmed.toLowerCase()
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) {
        const result = classify(error)
        return result.kind === 'email_not_confirmed' ? { ...result, email } : result
      }
      return { ok: true }
    }

    const { data, error } = await supabase.functions.invoke<{
      ok: boolean
      code?: string
      access_token?: string
      refresh_token?: string
    }>('username-login', {
      body: { username: trimmed.toLowerCase(), password },
    })
    if (error) return fail('network', 'Could not reach the secure login service. Try again in a moment.')
    if (!data?.ok) {
      if (data?.code === 'email_not_confirmed') {
        return fail(
          'email_not_confirmed',
          'Confirm your email address before logging in. To resend the link, enter your email address instead of your username.',
        )
      }
      if (data?.code === 'rate_limited') {
        return fail('rate_limited', 'Too many attempts. Wait a minute and try again.')
      }
      return fail('invalid_credentials', 'Wrong username or password.')
    }
    if (!data.access_token || !data.refresh_token) {
      return fail('unknown', 'The secure login service returned an incomplete session. Try again.')
    }

    const { error: sessionError } = await supabase.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    })
    return sessionError ? classify(sessionError) : { ok: true }
  }, [])

  const signUp = useCallback<AuthContextValue['signUp']>(async (input) => {
    const username = input.username.trim().toLowerCase()
    const email = input.email.trim().toLowerCase()

    const { data, error } = await supabase.auth.signUp({
      email,
      password: input.password,
      options: {
        emailRedirectTo: `${window.location.origin}/verified`,
        data: {
          full_name: input.fullName.trim(),
          username,
          university_id: input.universityId,
          course_id: input.courseId,
          year_of_study: input.yearOfStudy,
          semester: input.semester,
        },
      },
    })
    if (error) return classify(error)

    // With email confirmation on, an existing address returns a user with no identities.
    if (data.user && (data.user.identities?.length ?? 0) === 0) {
      return fail('email_taken', 'An account with this email already exists.')
    }
    return { ok: true, needsVerification: data.session === null }
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut({ scope: 'local' })
    setProfile(null)
    setProfileSettledFor(null)
  }, [])

  const resendVerification = useCallback<AuthContextValue['resendVerification']>(async (email) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${window.location.origin}/verified` },
    })
    return error ? classify(error) : { ok: true }
  }, [])

  const requestPasswordReset = useCallback<AuthContextValue['requestPasswordReset']>(async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    return error ? classify(error) : { ok: true }
  }, [])

  const updatePassword = useCallback<AuthContextValue['updatePassword']>(async (newPassword) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    return error ? classify(error) : { ok: true }
  }, [])

  const changePassword = useCallback<AuthContextValue['changePassword']>(
    async (currentPassword, newPassword) => {
      const email = session?.user.email
      if (!email) return fail('session_missing', 'Your session has expired. Log in again.')

      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email,
        password: currentPassword,
      })
      if (verifyError) {
        const result = classify(verifyError)
        return result.kind === 'invalid_credentials'
          ? fail('invalid_credentials', 'Your current password is not correct.')
          : result
      }

      const { error } = await supabase.auth.updateUser({ password: newPassword })
      return error ? classify(error) : { ok: true }
    },
    [session],
  )

  const updateProfile = useCallback<AuthContextValue['updateProfile']>(
    async (patch) => {
      if (!userId) return fail('session_missing', 'Your session has expired. Log in again.')

      const { data, error } = await supabase
        .from('profiles')
        .update(patch)
        .eq('id', userId)
        .select('*')
        .maybeSingle()

      if (error) {
        if (error.code === '23505') return fail('username_taken', 'That username is already taken.')
        return classify(error)
      }
      if (!data) return fail('unknown', 'Your profile could not be saved. Try again.')
      setProfile(data)
      return { ok: true }
    },
    [userId],
  )

  const value = useMemo<AuthContextValue>(() => {
    const loading = initializing || (userId !== null && profileSettledFor !== userId)
    return {
      session,
      user: session?.user ?? null,
      profile,
      loading,
      isAdmin: profile?.role === 'ADMIN',
      isSuspended: profile?.is_suspended ?? false,
      signIn,
      signUp,
      signOut,
      resendVerification,
      requestPasswordReset,
      updatePassword,
      changePassword,
      updateProfile,
      refreshProfile,
    }
  }, [
    session,
    profile,
    initializing,
    userId,
    profileSettledFor,
    signIn,
    signUp,
    signOut,
    resendVerification,
    requestPasswordReset,
    updatePassword,
    changePassword,
    updateProfile,
    refreshProfile,
  ])

  return <AuthContext value={value}>{children}</AuthContext>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>.')
  return context
}

/** Where a signed-in user belongs after logging in. */
export function homePathFor(profile: Profile | null): string {
  if (!profile) return '/app'
  if (profile.is_suspended) return '/suspended'
  return profile.role === 'ADMIN' ? '/admin' : '/app'
}
