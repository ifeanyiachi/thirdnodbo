import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { auth } from './auth'
import { db } from './db'
import { sessions, users } from './db/schema'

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

type AdminRole = 'super_admin' | 'admin' | 'support_agent'

const ROLE_HIERARCHY: Record<AdminRole, number> = {
  super_admin: 3,
  admin: 2,
  support_agent: 1,
}

export function hasRoleAtLeast(callerRole: AdminRole, requiredRole: AdminRole): boolean {
  return ROLE_HIERARCHY[callerRole] >= ROLE_HIERARCHY[requiredRole]
}

export async function requireAdmin(minimumRole: AdminRole = 'support_agent') {
  const session = await getAdminSession()
  if (!session) throw new Error('Unauthorized')
  const role = session.user.adminRole as AdminRole
  if (!hasRoleAtLeast(role, minimumRole)) {
    throw new Error('Insufficient permissions')
  }
  return { userId: session.user.id, role }
}
