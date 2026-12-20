import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { friendlyMessage } from '../lib/db'
import { supabase } from '../lib/supabase'

type BookmarkRef = { id: string; episode_id: string | null; document_id: string | null }
type Target = { kind: 'episode' | 'document'; id: string }

/** The signed-in student's bookmarks, with optimistic toggles for episodes and documents. */
export function useBookmarks() {
  const { user } = useAuth()
  const userId = user?.id ?? null

  const [rows, setRows] = useState<BookmarkRef[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!userId) return
    let active = true
    setLoading(true)

    void supabase
      .from('bookmarks')
      .select('id, episode_id, document_id')
      .eq('user_id', userId)
      .then(({ data, error: loadError }) => {
        if (!active) return
        if (loadError) setError('Could not load your bookmarks.')
        else setRows(data ?? [])
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [userId])

  const find = useCallback(
    (target: Target) =>
      rows.find((row) => (target.kind === 'episode' ? row.episode_id : row.document_id) === target.id),
    [rows],
  )

  const has = useCallback((target: Target) => find(target) !== undefined, [find])
  const isPending = useCallback((target: Target) => pending.has(`${target.kind}:${target.id}`), [pending])

  const toggle = useCallback(
    async (target: Target) => {
      if (!userId) return
      const key = `${target.kind}:${target.id}`
      if (pending.has(key)) return

      setError(null)
      setPending((current) => new Set(current).add(key))

      const existing = find(target)
      if (existing) {
        const { error: deleteError } = await supabase.from('bookmarks').delete().eq('id', existing.id)
        if (deleteError) setError(friendlyMessage(deleteError))
        else setRows((current) => current.filter((row) => row.id !== existing.id))
      } else {
        const { data, error: insertError } = await supabase
          .from('bookmarks')
          .insert({
            user_id: userId,
            episode_id: target.kind === 'episode' ? target.id : null,
            document_id: target.kind === 'document' ? target.id : null,
          })
          .select('id, episode_id, document_id')
          .single()

        if (insertError && insertError.code !== '23505') setError(friendlyMessage(insertError))
        else if (data) setRows((current) => [...current, data])
      }

      setPending((current) => {
        const next = new Set(current)
        next.delete(key)
        return next
      })
    },
    [userId, pending, find],
  )

  return { loading, error, clearError: () => setError(null), has, isPending, toggle }
}
