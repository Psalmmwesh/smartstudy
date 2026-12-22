import { useEffect, useState } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { AiAttemptStatus } from '../types/database'

/**
 * Letter grade for a percentage. This is the common Kenyan university scale; change the table here
 * if your institution uses different boundaries.
 */
const GRADE_BANDS: { min: number; letter: string; label: string }[] = [
  { min: 70, letter: 'A', label: 'Excellent' },
  { min: 60, letter: 'B', label: 'Good' },
  { min: 50, letter: 'C', label: 'Satisfactory' },
  { min: 40, letter: 'D', label: 'Pass' },
  { min: 0, letter: 'E', label: 'Fail' },
]

export function letterGrade(percent: number): { letter: string; label: string } {
  return GRADE_BANDS.find((band) => percent >= band.min) ?? GRADE_BANDS[GRADE_BANDS.length - 1]
}

export const percentOf = (score: number | null, total: number) => (score === null || total <= 0 ? 0 : Math.round((score / total) * 1000) / 10)

export const ATTEMPT_STATUS_LABELS: Record<AiAttemptStatus, string> = {
  IN_PROGRESS: 'In progress',
  SUBMITTED: 'Waiting to be marked',
  MARKING: 'Being marked',
  MARKED: 'Marked',
  REVIEWED: 'Marked and reviewed',
  MARKING_FAILED: 'Marking needs a retry',
}

export const isMarkingStatus = (status: AiAttemptStatus) => status === 'SUBMITTED' || status === 'MARKING'

/** Asks the ai-marker function to mark a submitted attempt. Marking runs in the background. */
export async function requestMarking(attemptId: string): Promise<void> {
  const { error } = await supabase.functions.invoke('ai-marker', { body: { action: 'mark-attempt', attemptId } })
  if (!error) return
  let message = 'The marking service could not be reached. Try again.'
  if (error instanceof FunctionsHttpError) {
    try {
      const body = (await error.context.json()) as { error?: unknown }
      if (typeof body.error === 'string') message = body.error
    } catch {
      /* keep the default message */
    }
  }
  throw new Error(message)
}

/** Milliseconds to add to Date.now() to get server time. Measured once, using the round trip midpoint. */
export function useServerClockOffset(): number | null {
  const [offset, setOffset] = useState<number | null>(null)
  useEffect(() => {
    let alive = true
    async function measure() {
      const sent = Date.now()
      const { data, error } = await supabase.rpc('ai_server_time')
      const received = Date.now()
      if (!alive) return
      if (error || !data) {
        setOffset(0)
        return
      }
      setOffset(new Date(data).getTime() - (sent + received) / 2)
    }
    void measure()
    return () => {
      alive = false
    }
  }, [])
  return offset
}

/** Same order every time for one attempt, different between attempts. */
export function seededShuffle<T>(items: T[], seed: string): T[] {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  const next = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`
}
