import { createFileRoute } from '@tanstack/react-router'
import { Users, FileText, AlertTriangle, CreditCard, ShoppingBag, Package, Clock, TrendingUp } from 'lucide-react'
import {
  getAdminDashboardStats,
  getAdminActivityFeed,
} from '@/lib/admin-dashboard.functions'
import { formatRelativeDate } from '@/lib/utils'

export const Route = createFileRoute('/_admin/dashboard')({
  loader: async () => {
    const [stats, feed] = await Promise.all([
      getAdminDashboardStats(),
      getAdminActivityFeed(),
    ])
    return { stats, feed }
  },
  component: AdminDashboardPage,
})

function AdminDashboardPage() {
  const { stats, feed } = Route.useLoaderData()

  const metrics = [
    {
      label: 'Total Users',
      value: stats.totalUsers.toLocaleString(),
      sub: `+${stats.todayUsers} today · +${stats.weekUsers} this week`,
      icon: Users,
      accent: 'text-blue-500',
    },
    {
      label: 'Nods Sent',
      value: stats.publishedNods.toLocaleString(),
      sub: `${stats.pendingNods} pending`,
      icon: FileText,
      accent: 'text-emerald-500',
    },
    {
      label: 'Gift Cards Issued',
      value: stats.giftCardTransactions.toLocaleString(),
      sub: 'all time',
      icon: CreditCard,
      accent: 'text-purple-500',
    },
    {
      label: 'Shop Orders',
      value: stats.shopOrders.toLocaleString(),
      sub: 'all time',
      icon: ShoppingBag,
      accent: 'text-orange-500',
    },
    {
      label: 'Physical Deliveries',
      value: stats.physicalDeliveries.toLocaleString(),
      sub: 'all time',
      icon: Package,
      accent: 'text-cyan-500',
    },
    {
      label: 'Active Flags',
      value: stats.flaggedNods.toLocaleString(),
      sub: 'awaiting review',
      icon: AlertTriangle,
      accent: stats.flaggedNods > 0 ? 'text-red-500' : 'text-muted-foreground',
    },
    {
      label: 'New This Month',
      value: stats.monthUsers.toLocaleString(),
      sub: 'user sign-ups',
      icon: TrendingUp,
      accent: 'text-indigo-500',
    },
    {
      label: 'Nods Pending',
      value: stats.pendingNods.toLocaleString(),
      sub: 'drafts + checkout',
      icon: Clock,
      accent: 'text-amber-500',
    },
  ]

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Dashboard</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Platform overview</p>
      </div>

      <div className="flex-1 px-8 py-6">
        <div className="grid grid-cols-4 gap-4">
          {metrics.map((m) => (
            <div key={m.label} className="rounded-xl border border-border bg-card p-5">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground">{m.label}</p>
                <m.icon className={`size-4 ${m.accent}`} />
              </div>
              <p className="text-2xl font-bold tracking-tight text-foreground">{m.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{m.sub}</p>
            </div>
          ))}
        </div>

        <div className="mt-8">
          <h2 className="mb-4 text-sm font-semibold text-foreground">Recent Activity</h2>
          {feed.length === 0 ? (
            <div className="rounded-xl border border-border bg-card px-6 py-12 text-center">
              <p className="text-sm text-muted-foreground">No activity yet</p>
            </div>
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border bg-card">
              {feed.map((item: { id: string; type: string; title: string; time: Date | null }) => (
                <div key={item.id} className="flex items-center gap-3 px-5 py-3">
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ${
                      item.type === 'signup'
                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-400'
                        : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400'
                    }`}
                  >
                    {item.type === 'signup' ? 'U' : 'N'}
                  </span>
                  <p className="flex-1 truncate text-sm text-foreground">{item.title}</p>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatRelativeDate(item.time)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
