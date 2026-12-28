import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { auth } from './auth'
import { db } from './db'
import { sessions, users } from './db/schema'
import { hasRoleAtLeast, type AdminRole } from './roles'

export const getAdminSession = createServerFn({ method: 'GET' }).handler(
  async () => {
    const headers = getRequestHeaders()
    const session = await auth.api.getSession({ headers })
    if (!session) return null
    const [row] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        adminRole: users.adminRole,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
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
    return { user: { ...row, adminRole: row.adminRole } }
  },
)

/** The role is required on purpose: every server function must say who may call it. */
export async function requireAdmin(minimumRole: AdminRole) {
  const session = await getAdminSession()
  if (!session) throw new Error('Unauthorized')
  const { id: userId, email, adminRole: role } = session.user
  if (!hasRoleAtLeast(role, minimumRole)) {
    throw new Error('Insufficient permissions')
  }
  return { userId, email, role }
}
