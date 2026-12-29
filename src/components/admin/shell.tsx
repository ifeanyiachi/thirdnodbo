import { useEffect, useState, type ReactNode } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import {
  BarChart3,
  Bot,
  Building2,
  ChevronRight,
  FileText,
  Gift,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PackageCheck,
  Palette,
  PanelLeft,
  PanelLeftClose,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tag,
  TicketPercent,
  Timer,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { DialogOverlay } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { signOut } from '@/lib/auth-client'
import { hasRoleAtLeast, type AdminRole } from '@/lib/roles'
import { cn } from '@/lib/utils'

/** `also`: pages with an address of their own that belong to this item. */
type NavItem = { label: string; icon: LucideIcon; to: string; role?: AdminRole; also?: string }
type NavGroup = { section?: string; items: NavItem[] }
type ShellUser = { name: string; email: string; adminRole: AdminRole }

const NAV: NavGroup[] = [
  {
    items: [
      { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
      { label: 'Analytics', to: '/analytics', icon: BarChart3 },
    ],
  },
  {
    section: 'Community',
    items: [
      { label: 'Users', to: '/users', icon: Users },
      { label: 'Nods', to: '/nods', icon: FileText, also: '/send-nods' },
      { label: 'Moderation', to: '/moderation', icon: ShieldAlert },
      { label: 'Wishlists', to: '/wishlists', icon: Heart },
      { label: 'Workspaces', to: '/workspaces', icon: Building2 },
      { label: 'Content', to: '/content', icon: Palette, role: 'admin' },
    ],
  },
  {
    section: 'Sales',
    items: [
      { label: 'Orders', to: '/orders', icon: ShoppingCart },
      { label: 'Deliveries', to: '/deliveries', icon: PackageCheck },
      { label: 'Gift cards', to: '/gift-cards', icon: Gift },
      { label: 'Store credit', to: '/store-credit', icon: Wallet },
      { label: 'Discounts', to: '/discounts', icon: TicketPercent },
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
    section: 'System',
    items: [
      { label: 'Cron jobs', to: '/cron', icon: Timer, role: 'admin' },
      { label: 'AI agent', to: '/ai-agent', icon: Bot, role: 'admin' },
      { label: 'Audit log', to: '/audit', icon: ScrollText },
      { label: 'Security', to: '/security', icon: ShieldCheck },
      { label: 'Settings', to: '/settings', icon: Settings, role: 'admin' },
    ],
  },
]

const COLLAPSED_KEY = 'thirdnod-admin:sidebar-collapsed'

function leave() {
  void signOut().then(() => {
    window.location.href = '/login'
  })
}

/** Sidebar, top bar and the page between them. */
export function AdminShell({ user, children }: { user: ShellUser; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  // Read after the first paint: the server doesn't know the choice, and storage can be blocked.
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSED_KEY) === 'true')
    } catch { /* keep it open */ }
  }, [])

  function toggleCollapsed() {
    const next = !collapsed
    setCollapsed(next)
    try {
      localStorage.setItem(COLLAPSED_KEY, String(next))
    } catch { /* not remembered, still works */ }
  }

  return (
    <div className="flex min-h-screen bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-brand focus:px-4 focus:py-2 focus:text-body focus:font-semibold focus:text-brand-foreground"
      >
        Skip to main content
      </a>

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden flex-col bg-sidebar transition-[width] duration-200 md:flex',
          collapsed ? 'w-16' : 'w-64',
        )}
      >
        <SidebarContent user={user} collapsed={collapsed} onToggle={toggleCollapsed} />
      </aside>

      <DialogPrimitive.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogPrimitive.Portal>
          <DialogOverlay className="md:hidden" />
          <DialogPrimitive.Popup className="fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-sidebar shadow-xl duration-200 outline-none data-open:animate-in data-open:slide-in-from-left data-closed:animate-out data-closed:slide-out-to-left md:hidden">
            <DialogPrimitive.Title className="sr-only">Menu</DialogPrimitive.Title>
            <SidebarContent user={user} onNavigate={() => setMobileOpen(false)} />
          </DialogPrimitive.Popup>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col transition-[margin-left] duration-200',
          collapsed ? 'md:ml-16' : 'md:ml-64',
        )}
      >
        <TopBar user={user} onMenu={() => setMobileOpen(true)} />
        <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
      </div>
    </div>
  )
}

function SidebarContent({
  user,
  collapsed = false,
  onToggle,
  onNavigate,
}: {
  user: ShellUser
  collapsed?: boolean
  /** Left out on phones, where the menu closes instead of collapsing. */
  onToggle?: () => void
  onNavigate?: () => void
}) {
  const groups = NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.role || hasRoleAtLeast(user.adminRole, item.role)),
  }))

  return (
    <>
      <div className={cn('flex h-14 shrink-0 items-center border-b border-sidebar-border', collapsed ? 'justify-center' : 'px-4')}>
        <Link to="/dashboard" onClick={onNavigate} aria-label="Thirdnod admin" className="flex items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand text-body font-bold text-brand-foreground">
            t
          </span>
          {!collapsed && (
            <span className="text-title-sm text-sidebar-primary">
              thirdnod <span className="text-caption font-medium text-sidebar-foreground">admin</span>
            </span>
          )}
        </Link>
      </div>

      <TooltipProvider delay={100}>
        <nav aria-label="Main" className={cn('flex-1 space-y-5 overflow-y-auto py-4 [scrollbar-color:var(--sidebar-card)_transparent] [scrollbar-width:thin]', collapsed ? 'px-2' : 'px-3')}>
          {groups.map((group, i) => (
            <div key={group.section ?? i}>
              {group.section && !collapsed && (
                <p className="mb-1 px-3 text-eyebrow text-sidebar-foreground/75 uppercase">{group.section}</p>
              )}
              {group.section && collapsed && <div className="mb-4 border-t border-sidebar-border" />}
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink item={item} collapsed={collapsed} onNavigate={onNavigate} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </TooltipProvider>

      {onToggle && (
        <div className={cn('shrink-0 border-t border-sidebar-border py-2', collapsed ? 'px-2' : 'px-3')}>
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'flex w-full items-center rounded-lg py-2 text-body font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-primary',
              collapsed ? 'justify-center' : 'gap-3 px-3',
            )}
          >
            {collapsed ? <PanelLeft className="size-4.5" /> : <><PanelLeftClose className="size-4.5" />Collapse</>}
          </button>
        </div>
      )}
    </>
  )
}

function NavLink({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const link = (
    <Link
      to={item.to}
      onClick={onNavigate}
      aria-label={collapsed ? item.label : undefined}
      className={cn(
        'flex items-center rounded-lg py-2 text-body font-medium transition-colors',
        collapsed ? 'justify-center' : 'gap-3 px-3',
      )}
      activeProps={{ className: 'bg-sidebar-accent text-sidebar-primary' }}
      inactiveProps={{ className: 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-primary' }}
    >
      <item.icon className="size-4.5 shrink-0" />
      {!collapsed && item.label}
    </Link>
  )
  if (!collapsed) return link
  return (
    <Tooltip>
      <TooltipTrigger render={link} />
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  )
}

function TopBar({ user, onMenu }: { user: ShellUser; onMenu: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const isHere = (item: NavItem) => pathname === item.to || pathname === item.also || pathname.startsWith(`${item.to}/`)
  const group = NAV.find((g) => g.items.some(isHere))
  const item = group?.items.find(isHere)

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-lg md:px-6">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Open menu"
        className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:hidden"
      >
        <Menu className="size-5" />
      </button>

      {item && (
        <div className="flex min-w-0 items-center gap-1.5 text-body-sm text-muted-foreground">
          {group?.section && <>{group.section}<ChevronRight className="size-3.5 shrink-0" /></>}
          <span className="truncate font-medium text-foreground">{item.label}</span>
        </div>
      )}

      <div className="ml-auto flex items-center gap-3">
        <div className="hidden text-right sm:block">
          <p className="max-w-56 truncate text-body-sm font-medium text-foreground" title={user.email}>
            {user.name || user.email}
          </p>
          <p className="text-micro text-muted-foreground capitalize">{user.adminRole.replace('_', ' ')}</p>
        </div>
        <button
          type="button"
          onClick={leave}
          aria-label="Sign out"
          title="Sign out"
          className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-destructive-strong"
        >
          <LogOut className="size-4" />
        </button>
      </div>
    </header>
  )
}
