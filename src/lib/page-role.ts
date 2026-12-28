import { redirect } from '@tanstack/react-router'
import { hasRoleAtLeast, type AdminRole } from './roles'

/** For a page's beforeLoad: sends admins below the role back to the dashboard. */
export function requirePageRole(role: AdminRole, minimum: AdminRole) {
  if (!hasRoleAtLeast(role, minimum)) throw redirect({ to: '/dashboard' })
}
