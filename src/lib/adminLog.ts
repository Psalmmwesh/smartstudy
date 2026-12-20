import type { Json } from '../types/database'
import { friendlyMessage } from './db'
import { supabase } from './supabase'

export type LogEntry = {
  action: string
  entityType: string
  entityId?: string | null
  details?: Json
}

/** Records one admin action in admin_logs. Throws when the entry could not be written. */
export async function logAdminAction(adminId: string, entry: LogEntry): Promise<void> {
  const { error } = await supabase.from('admin_logs').insert({
    admin_id: adminId,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId ?? null,
    details: entry.details ?? {},
  })
  if (error) throw new Error(friendlyMessage(error))
}
