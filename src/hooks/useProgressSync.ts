import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { ProgressRow } from '../lib/progress'

/** While a video is playing, the position is written to Supabase at most once per interval. */
export const SAVE_INTERVAL_MS = 20_000

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

type Options = {
  userId: string
  episodeId: string
  initial: ProgressRow | null
  onSaved: (row: ProgressRow) => void
}

/**
 * Keeps playback position in refs (free) and writes to learning_progress only:
 *  - every 20 seconds while playing,
 *  - when playback pauses,
 *  - when the episode ends or is marked complete,
 *  - when the tab is hidden or the player unmounts.
 * Writes are serialised so an older position can never overwrite a newer one.
 */
export function useProgressSync({ userId, episodeId, initial, onSaved }: Options) {
  const [saveState, setSaveState] = useState<SaveState>('idle')

  const positionRef = useRef(initial?.last_position_seconds ?? 0)
  const durationRef = useRef(0)
  const lastSavedRef = useRef(initial?.last_position_seconds ?? -1)
  const dirtyRef = useRef(false)
  const playingRef = useRef(false)
  const completedRef = useRef(initial?.status === 'COMPLETED')
  const completedAtRef = useRef<string | null>(initial?.completed_at ?? null)
  const queueRef = useRef<Promise<void>>(Promise.resolve())

  const onSavedRef = useRef(onSaved)
  useEffect(() => {
    onSavedRef.current = onSaved
  })

  const save = useCallback(
    (mode: 'progress' | 'complete') => {
      queueRef.current = queueRef.current.then(async () => {
        const position = Math.floor(positionRef.current)

        if (mode === 'progress') {
          if (!dirtyRef.current) return
          // Opening a video without watching it must not create a progress row.
          if (position === lastSavedRef.current || (position < 1 && lastSavedRef.current < 0)) {
            dirtyRef.current = false
            return
          }
        }

        const duration = durationRef.current
        const completed = mode === 'complete' || completedRef.current
        const percent = duration > 0 ? Math.round((position / duration) * 100) : 0
        const firstCompletion = mode === 'complete' && !completedRef.current
        const completedAt = firstCompletion ? new Date().toISOString() : completedAtRef.current

        const payload = {
          user_id: userId,
          episode_id: episodeId,
          status: completed ? ('COMPLETED' as const) : ('IN_PROGRESS' as const),
          progress_percent: completed ? 100 : Math.min(99, Math.max(0, percent)),
          last_position_seconds: mode === 'complete' ? 0 : position,
          ...(firstCompletion ? { completed_at: completedAt } : {}),
        }

        setSaveState('saving')
        const { error } = await supabase
          .from('learning_progress')
          .upsert(payload, { onConflict: 'user_id,episode_id' })

        if (error) {
          setSaveState('error')
          return
        }

        lastSavedRef.current = payload.last_position_seconds
        if (mode === 'complete') {
          completedRef.current = true
          completedAtRef.current = completedAt
          dirtyRef.current = false
        } else if (Math.floor(positionRef.current) === position) {
          dirtyRef.current = false
        }

        setSaveState('saved')
        onSavedRef.current({
          episode_id: episodeId,
          status: payload.status,
          progress_percent: payload.progress_percent,
          last_position_seconds: payload.last_position_seconds,
          completed_at: completedAtRef.current,
          updated_at: new Date().toISOString(),
        })
      })
      return queueRef.current
    },
    [userId, episodeId],
  )

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (playingRef.current) void save('progress')
    }, SAVE_INTERVAL_MS)

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void save('progress')
    }
    const onPageHide = () => {
      void save('progress')
    }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)

    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      void save('progress')
    }
  }, [save])

  const onPlay = useCallback(() => {
    playingRef.current = true
  }, [])

  const onTick = useCallback((position: number, duration: number) => {
    positionRef.current = position
    if (duration > 0) durationRef.current = duration
    dirtyRef.current = true
  }, [])

  const onPause = useCallback(
    (position: number, duration: number) => {
      playingRef.current = false
      positionRef.current = position
      if (duration > 0) durationRef.current = duration
      dirtyRef.current = true
      void save('progress')
    },
    [save],
  )

  const onEnded = useCallback(
    (duration: number) => {
      playingRef.current = false
      if (duration > 0) {
        durationRef.current = duration
        positionRef.current = duration
      }
      void save('complete')
    },
    [save],
  )

  const markComplete = useCallback(() => {
    playingRef.current = false
    return save('complete')
  }, [save])

  return { saveState, onPlay, onTick, onPause, onEnded, markComplete }
}
