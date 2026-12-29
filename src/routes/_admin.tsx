import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { ConfirmCodeDialog } from '@/components/admin/confirm-code'
import { AdminShell } from '@/components/admin/shell'
import { Toaster } from '@/components/ui/sonner'
import { getAdminSession } from '@/lib/auth.functions'
import { ErrorScreen } from '@/components/error-screen'

export const Route = createFileRoute('/_admin')({
  beforeLoad: async () => {
    const adminSession = await getAdminSession()
    if (!adminSession) {
      throw redirect({ to: '/login' })
    }
    return { user: adminSession.user }
  },
  errorComponent: ErrorScreen,
  component: AdminLayout,
})

function AdminLayout() {
  const { user } = Route.useRouteContext()

  return (
    <AdminShell user={user}>
      <Outlet />
      <ConfirmCodeDialog />
      <Toaster />
    </AdminShell>
  )
}
