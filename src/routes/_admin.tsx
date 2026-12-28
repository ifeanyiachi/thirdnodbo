import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import {
  LayoutDashboard,
  Users,
  ShieldAlert,
  ShieldCheck,
  FileText,
  ShoppingBag,
  Tag,
  Truck,
  MapPin,
  Settings,
  ShoppingCart,
  Palette,
  Building2,
  LogOut,
  PackageCheck,
  Gift,
  Sparkles,
  Heart,
  Wallet,
  TicketPercent,
  ScrollText,
  BarChart3,
  Bot,
  Timer,
} from 'lucide-react'
import { ConfirmCodeDialog } from '@/components/admin/confirm-code'
import { Toaster } from '@/components/ui/sonner'
import { getAdminSession } from '@/lib/auth.functions'
import { signOut } from '@/lib/auth-client'
import { ErrorScreen } from '@/components/error-screen'
import { hasRoleAtLeast, type AdminRole } from '@/lib/roles'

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

type NavLink = { label: string; icon: LucideIcon; to: string; role?: AdminRole }
type NavDisabled = { label: string; icon: LucideIcon; disabled: true }
type NavItem = NavLink | NavDisabled

const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Overview',
    items: [
      { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
      { label: 'Analytics', to: '/analytics', icon: BarChart3 },
    ],
  },
  {
    section: 'Manage',
    items: [
      { label: 'Users', to: '/users', icon: Users },
      { label: 'Nods', to: '/nods', icon: FileText },
      { label: 'Moderation', to: '/moderation', icon: ShieldAlert },
      { label: 'Orders', to: '/orders', icon: ShoppingCart },
      { label: 'Deliveries', to: '/deliveries', icon: PackageCheck },
      { label: 'Gift Cards', to: '/gift-cards', icon: Gift },
      { label: 'Store Credit', to: '/store-credit', icon: Wallet },
      { label: 'Wishlists', to: '/wishlists', icon: Heart },
      { label: 'Discounts', to: '/discounts', icon: TicketPercent },
      { label: 'Content', to: '/content', icon: Palette, role: 'admin' },
    ],
  },
  {
    section: 'Shop',
    items: [
      { label: 'Products', to: '/shop/products', icon: ShoppingBag },
      { label: 'Categories', to: '/shop/categories', icon: Tag },
      { label: 'Gift suggestions', to: '/shop/gift-suggestions', icon: Sparkles },
      { label: 'Vendors', to: '/shop/vendors', icon: Truck },
      { label: 'Shipping', to: '/shop/shipping', icon: MapPin },
    ],
  },
  {
    section: 'Platform',
    items: [
      { label: 'Workspaces', to: '/workspaces', icon: Building2 },
    ],
  },
  {
    section: 'System',
    items: [
      { label: 'Cron Jobs', to: '/cron', icon: Timer, role: 'admin' },
      { label: 'AI Agent', to: '/ai-agent', icon: Bot, role: 'admin' },
      { label: 'Audit Log', to: '/audit', icon: ScrollText },
      { label: 'Security', to: '/security', icon: ShieldCheck },
      { label: 'Settings', to: '/settings', icon: Settings, role: 'admin' },
    ],
  },
]

function AdminLayout() {
  const { user } = Route.useRouteContext()

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <aside className="flex w-56 shrink-0 flex-col border-r border-border">
        <div className="flex h-14 shrink-0 items-center px-5">
          <Link to="/dashboard" className="text-[15px] font-bold tracking-tight">
            <span style={{ color: 'var(--brand)' }}>thirdnod</span>
            <span className="ml-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              admin
            </span>
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2">
          {NAV.map((group) => (
            <div key={group.section} className="mb-4">
              <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                {group.section}
              </p>
              {group.items.filter((item) => !('role' in item) || !item.role || hasRoleAtLeast(user.adminRole, item.role)).map((item) =>
                'disabled' in item ? (
                  <span
                    key={item.label}
                    className="flex cursor-not-allowed items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground/40"
                  >
                    <item.icon className="size-4 shrink-0" />
                    {item.label}
                  </span>
                ) : (
                  <Link
                    key={item.label}
                    to={item.to}
                    activeProps={{ className: 'bg-muted font-medium text-foreground' }}
                    inactiveProps={{ className: 'text-muted-foreground hover:bg-muted/60 hover:text-foreground' }}
                    className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors"
                  >
                    <item.icon className="size-4 shrink-0" />
                    {item.label}
                  </Link>
                ),
              )}
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-border px-4 py-3">
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          <p className="text-[10px] font-medium capitalize text-muted-foreground/60">
            {user.adminRole.replace('_', ' ')}
          </p>
          <button
            onClick={() => signOut().then(() => window.location.href = '/login')}
            className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground/60 hover:text-foreground transition-colors"
          >
            <LogOut className="size-3" />
            Sign out
          </button>
        </div>
      </aside>

      <main className="flex flex-1 flex-col overflow-hidden">
        <Outlet />
      </main>
      <ConfirmCodeDialog />
      <Toaster />
    </div>
  )
}
