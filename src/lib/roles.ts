/** Admin roles and how they rank. Safe to import in the browser. */
export type AdminRole = 'super_admin' | 'admin' | 'support_agent'

const ROLE_RANK: Record<AdminRole, number> = {
  super_admin: 3,
  admin: 2,
  support_agent: 1,
}

export function hasRoleAtLeast(callerRole: AdminRole, requiredRole: AdminRole): boolean {
  return ROLE_RANK[callerRole] >= ROLE_RANK[requiredRole]
}

/** Admins may only act on people below them. Users without an admin role are below everyone. */
export function outranks(callerRole: AdminRole, targetRole: AdminRole | null): boolean {
  return targetRole === null || ROLE_RANK[callerRole] > ROLE_RANK[targetRole]
}
