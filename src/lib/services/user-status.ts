import { and, eq, isNull } from 'drizzle-orm'
import { logAdminAction } from '../admin-audit.functions'
import { db } from '../db'
import { sessions, users } from '../db/schema'
import { outranks, type AdminRole } from '../roles'

export type UserStatus = 'active' | 'suspended' | 'banned'

/** The only place that changes a user's status, so every route to it has the same checks. */
export async function setUserStatus(
  caller: { userId: string; role: AdminRole },
  targetId: string,
  status: UserStatus,
) {
  if (caller.userId === targetId) throw new Error('You cannot change your own status')

  const [target] = await db
    .select({ adminRole: users.adminRole })
    .from(users)
    .where(eq(users.id, targetId))
    .limit(1)
  if (!target) throw new Error('User not found')
  if (!outranks(caller.role, target.adminRole)) {
    throw new Error('Cannot modify a user with equal or higher admin role')
  }

  const [updated] = await db
    .update(users)
    .set({ status, updatedAt: new Date() })
    .where(
      and(
        eq(users.id, targetId),
        // Refuse if the target was promoted since the check above.
        target.adminRole ? eq(users.adminRole, target.adminRole) : isNull(users.adminRole),
      ),
    )
    .returning({ id: users.id })
  if (!updated) throw new Error("This user's role just changed. Please try again.")

  if (status !== 'active') {
    await db.delete(sessions).where(eq(sessions.userId, targetId))
  }
  await logAdminAction(caller.userId, 'update_user_status', 'user', targetId, { status })
}
