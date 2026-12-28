// Server only. Keep it out of *.functions.ts files: those are also loaded by the browser.
import { logAdminAction } from './admin-log'
import type { AdminRole } from './roles'

/** 'ifeanyi@gmail.com' becomes 'if•••@gmail.com': enough to recognise someone, not to contact them. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@')
  if (at < 1) return '•••'
  return `${email.slice(0, at > 2 ? 2 : 1)}•••${email.slice(at)}`
}

function maskEmails(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(maskEmails)
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) return value
  return Object.fromEntries(
    Object.entries(value).map(([key, v]) => [key, typeof v === 'string' && /email$/i.test(key) ? maskEmail(v) : maskEmails(v)]),
  )
}

/** For lists. Support agents see part of each email; opening the person's details shows all of it. */
export function forRole<T>(role: AdminRole, result: T): T {
  return role === 'support_agent' ? (maskEmails(result) as T) : result
}

/** For details, which show everything. Support agents' views are logged; admins' aren't. */
export async function logView(caller: { userId: string; role: AdminRole }, type: string, id: string) {
  if (caller.role === 'support_agent') await logAdminAction(caller.userId, `view_${type}`, type, id)
}
