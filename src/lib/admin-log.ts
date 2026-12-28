// Server only. Keep it out of *.functions.ts files: those are also loaded by the browser.
import { getRequestHeaders } from '@tanstack/react-start/server'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import { db } from './db'
import { adminActionLogs } from './db/schema'
import { describeError } from './public-error'
import { getClientIp } from './rate-limit'

type LogEntry = [
  adminId: string,
  action: string,
  targetType: string,
  targetId?: string | null,
  details?: Record<string, unknown>,
]

/** Null outside a request, such as in a script. */
export function requestInfo(): { ip: string | null; userAgent: string | null } {
  try {
    const headers = getRequestHeaders()
    const ip = getClientIp(headers)
    return {
      ip: ip === 'unknown' ? null : ip.slice(0, 45),
      userAgent: headers.get('user-agent')?.slice(0, 300) ?? null,
    }
  } catch {
    return { ip: null, userAgent: null }
  }
}

/**
 * Writes a log entry, and throws if it can't. For money, roles and secrets: pass the transaction
 * that makes the change, so neither is saved without the other.
 */
export async function insertAdminLog(
  executor: Pick<PgDatabase<PgQueryResultHKT, Record<string, never>>, 'insert'>,
  ...[adminId, action, targetType, targetId, details]: LogEntry
) {
  await executor.insert(adminActionLogs).values({
    adminId,
    action,
    targetType,
    targetId: targetId ?? undefined,
    details: details ?? {},
    ipAddress: requestInfo().ip,
  })
}

/** Logs an action that has already happened. A failure is reported, but doesn't undo the action. */
export async function logAdminAction(...entry: LogEntry) {
  try {
    await insertAdminLog(db, ...entry)
  } catch (error) {
    console.error(`Audit log entry lost: ${entry[1]}`, describeError(error))
  }
}

const SECRET_FIELD = /password|secret|apikey|encrypted|token$/i
const MAX_TEXT = 200

function forLog(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'string' && value.length > MAX_TEXT) return `${value.slice(0, MAX_TEXT)}…`
  return value ?? null
}

function isSame(a: unknown, b: unknown): boolean {
  // Postgres returns decimals as text, so '1000' and '1000.00' are the same price.
  if (typeof a === 'string' && typeof b === 'string' && a.trim() && b.trim() && Number(a) === Number(b)) return true
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
}

/** The fields in `after` that differ from `before`, as { field: { from, to } }. Hides secrets. */
export function changes(before: object | null | undefined, after: object): Record<string, { from: unknown; to: unknown }> {
  const old = (before ?? {}) as Record<string, unknown>
  return Object.fromEntries(
    Object.entries(after)
      .filter(([key, value]) => key !== 'updatedAt' && value !== undefined && !isSame(old[key], value))
      .map(([key, value]) => [
        key,
        SECRET_FIELD.test(key)
          ? { from: old[key] ? '(hidden)' : null, to: value ? '(hidden)' : null }
          : { from: forLog(old[key]), to: forLog(value) },
      ]),
  )
}
