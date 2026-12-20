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

/** Turns common database errors into a message a person can act on. */
export function friendlyMessage(error: { code?: string; message: string }): string {
  switch (error.code) {
    case '23505':
      return 'That already exists. Check for a duplicate and try again.'
    case '23503':
      return 'This item is still linked to other records. Remove those first.'
    case '23514':
      return 'One of the values is not allowed. Check the form and try again.'
    case '42501':
      return 'You do not have permission to do that.'
    default:
      return error.message
  }
}

/** For writes: throws a readable error, otherwise does nothing. */
export function ensure(result: { error: PostgrestError | null }): void {
  if (result.error) throw new Error(friendlyMessage(result.error))
}

/** For writes that return a row: throws a readable error, or when no row came back. */
export function ensureRow<T>(result: { data: T | null; error: PostgrestError | null }): T {
  if (result.error) throw new Error(friendlyMessage(result.error))
  if (result.data === null) throw new Error('The change was not saved. You may not have permission.')
  return result.data
}
