import { useCallback, useState } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import type {
  AiContentSource,
  AiDifficulty,
  AiExamStatus,
  AiJobStatus,
  AiQuestionStatus,
  AiQuestionType,
} from '../types/database'
import { supabase } from './supabase'

export const DIFFICULTY_LABELS: Record<AiDifficulty, string> = { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' }

export const QUESTION_TYPE_LABELS: Record<AiQuestionType, string> = {
  SHORT_ANSWER: 'Short answer',
  ESSAY: 'Essay',
  CALCULATION: 'Calculation',
  MCQ: 'Multiple choice',
  PROBLEM_SOLVING: 'Problem solving',
}

export const SOURCE_LABELS: Record<AiContentSource, string> = {
  EXTRACTED: 'From past paper',
  AI_GENERATED: 'AI generated',
  MANUAL: 'Written by hand',
}

export const QUESTION_STATUS_LABELS: Record<AiQuestionStatus, string> = {
  DRAFT: 'Needs review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
}

export const JOB_STATUS_LABELS: Record<AiJobStatus, string> = {
  QUEUED: 'Queued',
  RUNNING: 'Running',
  SUCCEEDED: 'Done',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
}

export const EXAM_STATUS_LABELS: Record<AiExamStatus, string> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  CLOSED: 'Closed',
}

export const GEMINI_PRIVACY_NOTE =
  'Extraction and generation send your PDFs to the Google Gemini API. On the free Gemini tier, Google may use submitted content to improve its products. Use a paid-tier key for exam material you do not want shared.'

type StartPayload =
  | { action: 'start-extract'; bankId: string; paperDocumentId: string; schemeDocumentId?: string }
  | {
      action: 'start-generate'
      bankId: string
      count: number
      difficulty: 'MIXED' | AiDifficulty
      topics: string[]
      basisDocumentId?: string
    }

/** Starts an extraction or generation job. Resolves to the job id, or throws a readable message. */
export async function startAiJob(payload: StartPayload): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ jobId?: string }>('ai-examiner', { body: payload })
  if (error) {
    let message = 'The AI service could not be reached. Try again.'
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
  if (!data?.jobId) throw new Error('The AI service did not start the job.')
  return data.jobId
}

/** Runs one change and tracks busy/error state. Resolves to the result, or null when it failed. */
export function useQuietAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = useCallback(async <T,>(work: () => Promise<T>): Promise<T | null> => {
    setBusy(true)
    setError(null)
    try {
      return await work()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong. Try again.')
      return null
    } finally {
      setBusy(false)
    }
  }, [])

  const clearError = useCallback(() => setError(null), [])
  return { busy, error, run, clearError }
}

/** Throws the database message as is. The database rules for approving and publishing are written for admins. */
export function ensureOk(result: { error: { message: string } | null }): void {
  if (result.error) throw new Error(result.error.message)
}

/** ISO timestamp -> value for <input type="datetime-local"> in the viewer's time zone. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function fromLocalInput(value: string): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export function warningsOf(params: unknown): string[] {
  const list = (params as { warnings?: unknown } | null)?.warnings
  return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : []
}
