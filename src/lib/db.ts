import type { PostgrestError } from '@supabase/supabase-js'

/** Returns the rows of a list query, or throws the database error message. */
export function unwrap<T>(result: { data: T | null; error: PostgrestError | null }): T {
  if (result.error) throw new Error(result.error.message)
  if (result.data === null) throw new Error('The server returned no data.')
  return result.data
}

/** Returns a single optional row (maybeSingle), or throws the database error message. */
export function unwrapMaybe<T>(result: { data: T | null; error: PostgrestError | null }): T | null {
  if (result.error) throw new Error(result.error.message)
  return result.data
}

/** Returns the total of a head/count query, or throws the database error message. */
export function unwrapCount(result: { count: number | null; error: PostgrestError | null }): number {
  if (result.error) throw new Error(result.error.message)
  return result.count ?? 0
}
