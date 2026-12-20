import type { Database } from '../types/database'

type ProgressTable = Database['public']['Tables']['learning_progress']['Row']

export type ProgressRow = Pick<
  ProgressTable,
  'episode_id' | 'status' | 'progress_percent' | 'last_position_seconds' | 'completed_at' | 'updated_at'
>

export const PROGRESS_COLUMNS =
  'episode_id, status, progress_percent, last_position_seconds, completed_at, updated_at'

export function progressMap(rows: ProgressRow[]): Map<string, ProgressRow> {
  return new Map(rows.map((row) => [row.episode_id, row]))
}

export type UnitSummary = { total: number; completed: number; percent: number }

export function summarize(episodeIds: string[], progress: Map<string, ProgressRow>): UnitSummary {
  const total = episodeIds.length
  const completed = episodeIds.filter((id) => progress.get(id)?.status === 'COMPLETED').length
  return { total, completed, percent: total === 0 ? 0 : Math.round((completed / total) * 100) }
}
