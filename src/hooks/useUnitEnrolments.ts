import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

/** Loads the signed-in student's unit enrolments and exposes enrol / unenrol actions. */
export function useUnitEnrolments() {
  const { user } = useAuth()
  const userId = user?.id ?? null

  const [enrolledIds, setEnrolledIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set())
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    if (!userId) return
    let active = true
    setLoading(true)
    setLoadError(null)

    void supabase
      .from('unit_enrolments')
      .select('unit_id')
      .eq('user_id', userId)
      .then(({ data, error }) => {
        if (!active) return
        if (error) setLoadError('Could not load your enrolments.')
        else setEnrolledIds(new Set((data ?? []).map((row) => row.unit_id)))
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [userId])

  const setPending = useCallback((unitId: string, pending: boolean) => {
    setPendingIds((current) => {
      const next = new Set(current)
      if (pending) next.add(unitId)
      else next.delete(unitId)
      return next
    })
  }, [])

  const enrol = useCallback(
    async (unitId: string) => {
      if (!userId) return
      setActionError(null)
      setPending(unitId, true)
      const { error } = await supabase.from('unit_enrolments').insert({ user_id: userId, unit_id: unitId })
      setPending(unitId, false)

      // 23505 = already enrolled (for example from another tab): treat as success.
      if (error && error.code !== '23505') {
        setActionError('Could not enrol you in this unit. Check your connection and try again.')
        return
      }
      setEnrolledIds((current) => new Set(current).add(unitId))
    },
    [userId, setPending],
  )

  const unenrol = useCallback(
    async (unitId: string) => {
      if (!userId) return
      setActionError(null)
      setPending(unitId, true)
      const { error } = await supabase
        .from('unit_enrolments')
        .delete()
        .eq('user_id', userId)
        .eq('unit_id', unitId)
      setPending(unitId, false)

      if (error) {
        setActionError('Could not unenrol you from this unit. Check your connection and try again.')
        return
      }
      setEnrolledIds((current) => {
        const next = new Set(current)
        next.delete(unitId)
        return next
      })
    },
    [userId, setPending],
  )

  return {
    enrolledIds,
    loading,
    loadError,
    actionError,
    clearActionError: () => setActionError(null),
    isPending: (unitId: string) => pendingIds.has(unitId),
    enrol,
    unenrol,
  }
}
