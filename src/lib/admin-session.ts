// Server only. Keep it out of *.functions.ts files: those are also loaded by the browser.
import { getRequestHeaders } from '@tanstack/react-start/server'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { auth } from './auth'
import { CODE_REQUIRED } from './constants'
import { db } from './db'
import { adminSessionChecks, adminTwoFactor, sessions, users } from './db/schema'
import { hasRoleAtLeast, type AdminRole } from './roles'
import { codeIsRecent, signInIsCurrent } from './services/admin-two-factor'

const SIGN_IN_LASTS_MS = 12 * 60 * 60_000

/**
 * The admin behind this request, checked in the database. The authenticator app is optional. For
 * an admin who has one, `codeOk` is false until this session passes a code check: only the code
 * step in admin-two-factor.functions.ts may accept that.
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
      twoFactorSince: adminTwoFactor.confirmedAt,
      sessionCreatedAt: sessions.createdAt,
      checkIsCurrent: signInIsCurrent,
      codeIsRecent,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(adminSessionChecks, eq(adminSessionChecks.sessionId, sessions.id))
    .leftJoin(adminTwoFactor, eq(adminTwoFactor.userId, users.id))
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

  const twoFactorOn = row.twoFactorSince !== null
  const codeOk = twoFactorOn
    ? row.checkIsCurrent === true
    : (row.sessionCreatedAt?.getTime() ?? 0) > Date.now() - SIGN_IN_LASTS_MS
  return {
    user: { id: row.id, email: row.email, name: row.name, adminRole: row.adminRole },
    sessionId: session.session.id,
    twoFactorOn,
    codeOk,
    codeIsRecent: codeOk && (!twoFactorOn || row.codeIsRecent === true),
  }
}

/**
 * The role is required on purpose: every server function must say who may call it.
 * `recentCode` is for money, roles and secrets: an admin with an authenticator app needs a code
 * from the last 10 minutes. In the browser, wrap those calls in `withCode` so the admin is asked for one.
 */
export async function requireAdmin(minimumRole: AdminRole, options: { recentCode?: boolean } = {}) {
  const session = await readAdminSession()
  if (!session?.codeOk) throw new Error('Unauthorized')
  const { sessionId } = session
  const { id: userId, email, adminRole: role } = session.user
  if (!hasRoleAtLeast(role, minimumRole)) {
    throw new Error('Insufficient permissions')
  }
  if (options.recentCode && !session.codeIsRecent) throw new Error(CODE_REQUIRED)
  return { userId, email, role, sessionId }
}
