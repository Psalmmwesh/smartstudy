import { useCallback, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { logAdminAction, type LogEntry } from '../lib/adminLog'

/**
 * Runs an admin change and records it in admin_logs. `busy` is true while a change is running,
 * `error` holds the last failure. `run` resolves to the change's result, or null when it failed.
 */
export function useAdminActions() {
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = useCallback(
    async <T,>(work: () => Promise<T>, describe: (value: T) => LogEntry): Promise<T | null> => {
      if (!user) {
        setError('Your session has expired. Log in again.')
        return null
      }
      setBusy(true)
      setError(null)

      let value: T
      try {
        value = await work()
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Something went wrong. Try again.')
        setBusy(false)
        return null
      }

      try {
        await logAdminAction(user.id, describe(value))
      } catch (cause) {
        const reason = cause instanceof Error ? cause.message : 'unknown error'
        setError(`The change was saved, but the audit log entry failed: ${reason}`)
      }
      setBusy(false)
      return value
    },
    [user],
  )

  const clearError = useCallback(() => setError(null), [])

  return { busy, error, run, clearError }
}
