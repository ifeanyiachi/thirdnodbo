import type { ReactNode } from 'react'
import { getRouteApi } from '@tanstack/react-router'
import { hasRoleAtLeast, type AdminRole } from '@/lib/roles'

const adminRoute = getRouteApi('/_admin')

export function useHasRole(role: AdminRole): boolean {
  const { user } = adminRoute.useRouteContext()
  return hasRoleAtLeast(user.adminRole, role)
}

/** Hides controls the signed-in admin can't use. The server functions do the enforcing. */
export function RequireRole({ role = 'admin', children }: { role?: AdminRole; children: ReactNode }) {
  return useHasRole(role) ? <>{children}</> : null
}
