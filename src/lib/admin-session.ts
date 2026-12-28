// Server only. Keep it out of *.functions.ts files: those are also loaded by the browser.
import { getRequestHeaders } from '@tanstack/react-start/server'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { auth } from './auth'
import { CODE_REQUIRED } from './constants'
import { db } from './db'
import { adminSessionChecks, sessions, users } from './db/schema'
import { hasRoleAtLeast, type AdminRole } from './roles'
import { codeIsRecent, signInIsCurrent } from './services/admin-two-factor'

/**
 * The admin behind this request, checked in the database. `codeOk` is false when they have only
 * given a password: only the sign-in steps in admin-two-factor.functions.ts may accept that.
 */
export async function readAdminSession() {
  const session = await auth.api.getSession({ headers: getRequestHeaders() })
  if (!session) return null
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      adminRole: users.adminRole,
      codeOk: signInIsCurrent,
      codeIsRecent,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(adminSessionChecks, eq(adminSessionChecks.sessionId, sessions.id))
    .where(
      and(
        eq(sessions.id, session.session.id),
        gt(sessions.expiresAt, new Date()),
        eq(users.status, 'active'),
        isNull(users.deletedAt),
      ),
    )
    .limit(1)
  if (!row?.adminRole) return null
  const { codeOk, codeIsRecent: recent, adminRole, ...user } = row
  return {
    user: { ...user, adminRole },
    sessionId: session.session.id,
    // Null when the session has no code check at all.
    codeOk: codeOk === true,
    codeIsRecent: codeOk === true && recent === true,
  }
}

/**
 * The role is required on purpose: every server function must say who may call it.
 * `recentCode` is for money, roles and secrets: it needs an authenticator code from the last
 * 10 minutes. In the browser, wrap those calls in `withCode` so the admin is asked for one.
 */
export async function requireAdmin(minimumRole: AdminRole, options: { recentCode?: boolean } = {}) {
  const session = await readAdminSession()
  if (!session?.codeOk) throw new Error('Unauthorized')
  const { id: userId, email, adminRole: role } = session.user
  if (!hasRoleAtLeast(role, minimumRole)) {
    throw new Error('Insufficient permissions')
  }
  if (options.recentCode && !session.codeIsRecent) throw new Error(CODE_REQUIRED)
  return { userId, email, role }
}
