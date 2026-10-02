import { createFileRoute, Link } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import {
  Search,
  Building2,
  Users,
  Crown,
  ChevronRight,
} from 'lucide-react'
import { getAdminWorkspaces } from '@/lib/admin-workspaces.functions'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_admin/workspaces/')({
  loader: () => getAdminWorkspaces({ data: {} }),
  component: WorkspacesPage,
})

type WorkspaceRow = Awaited<ReturnType<typeof getAdminWorkspaces>>['items'][number]

const PLAN_COLORS: Record<string, string> = {
  free: 'bg-gray-100 text-gray-700',
  basic: 'bg-blue-100 text-blue-700',
  premium: 'bg-purple-100 text-purple-700',
}

const STATUS_COLORS: Record<string, string> = {
  active: 'bg-green-100 text-green-700',
  inactive: 'bg-gray-100 text-gray-600',
  past_due: 'bg-amber-100 text-amber-700',
  cancelled: 'bg-red-100 text-red-700',
}

function WorkspacesPage() {
  const initialData = Route.useLoaderData()

  const [items, setItems] = useState<WorkspaceRow[]>(initialData.items)
  const [total, setTotal] = useState(initialData.total)
  const [hasMore, setHasMore] = useState(initialData.hasMore)
  const [nextOffset, setNextOffset] = useState(initialData.nextOffset)
  const [stats] = useState(initialData.stats)

  const [search, setSearch] = useState('')
  const [planFilter, setPlanFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(false)

  const fetchWorkspaces = useCallback(
    async (opts?: { append?: boolean; offset?: number; plan?: string; status?: string }) => {
      setLoading(true)
      try {
        const result = await getAdminWorkspaces({
          data: {
            search: search.trim() || undefined,
            plan: (opts?.plan ?? planFilter) !== 'all' ? (opts?.plan ?? planFilter) : undefined,
            status: (opts?.status ?? statusFilter) !== 'all' ? (opts?.status ?? statusFilter) : undefined,
            offset: opts?.offset ?? 0,
          },
        })
        if (opts?.append) {
          setItems((prev) => [...prev, ...result.items])
        } else {
          setItems(result.items)
        }
        setTotal(result.total)
        setHasMore(result.hasMore)
        setNextOffset(result.nextOffset)
      } finally {
        setLoading(false)
      }
    },
    [search, planFilter, statusFilter],
  )

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    fetchWorkspaces()
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-8 pb-8 pt-7">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Workspaces</h1>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {total}
          </span>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-4">
        <StatCard label="Total Workspaces" value={stats.totalWorkspaces} icon={Building2} />
        <StatCard label="Active Subscriptions" value={stats.activeSubscriptions} icon={Crown} />
        <StatCard label="Total Members" value={stats.totalMembers} icon={Users} />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <form onSubmit={handleSearch} className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or slug..."
            className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          />
        </form>

        <select
          value={planFilter}
          onChange={(e) => {
            setPlanFilter(e.target.value)
            fetchWorkspaces({ plan: e.target.value })
          }}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        >
          <option value="all">All plans</option>
          <option value="free">Free</option>
          <option value="basic">Basic</option>
          <option value="premium">Premium</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            fetchWorkspaces({ status: e.target.value })
          }}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="past_due">Past due</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="mt-5 space-y-1">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl bg-muted/40 py-16 text-center">
            <Building2 className="size-8 text-muted-foreground/40" />
            <p className="mt-3 text-sm text-muted-foreground">No workspaces found.</p>
          </div>
        ) : (
          items.map((ws) => <WorkspaceRowItem key={ws.id} workspace={ws} />)
        )}
      </div>

      {hasMore && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => fetchWorkspaces({ append: true, offset: nextOffset ?? 0 })}
            disabled={loading}
            className="rounded-full border border-border bg-background px-6 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            {loading ? 'Loading...' : 'Load more'}
          </button>
        </div>
      )}
    </div>
  )
}

function StatCard({ label, value, icon: Icon }: { label: string; value: number; icon: typeof Building2 }) {
  return (
    <div className="flex items-center gap-4 rounded-xl border border-border bg-card px-5 py-4">
      <div className="flex size-10 items-center justify-center rounded-lg bg-muted">
        <Icon className="size-5 text-muted-foreground" />
      </div>
      <div>
        <p className="text-2xl font-semibold tabular-nums text-foreground">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  )
}

function WorkspaceRowItem({ workspace: ws }: { workspace: WorkspaceRow }) {
  const date = ws.createdAt
    ? new Date(ws.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null

  return (
    <Link
      to="/workspaces/$workspaceId"
      params={{ workspaceId: ws.id }}
      className="flex w-full items-center gap-4 rounded-xl border border-border bg-card px-5 py-3.5 text-left transition-colors hover:bg-muted/40"
    >
      {ws.logoUrl ? (
        <img src={ws.logoUrl} alt="" loading="lazy" decoding="async" className="size-9 rounded-lg object-cover ring-1 ring-border" />
      ) : (
        <div className="flex size-9 items-center justify-center rounded-lg bg-muted ring-1 ring-border" style={ws.brandColor ? { backgroundColor: ws.brandColor + '20' } : undefined}>
          <Building2 className="size-4 text-muted-foreground" />
        </div>
      )}

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {ws.name}
          <span className="ml-1.5 text-xs text-muted-foreground">/{ws.slug}</span>
        </p>
        <p className="truncate text-xs text-muted-foreground">
          Owner: {ws.ownerName || ws.ownerEmail}
        </p>
      </div>

      <div className="hidden items-center gap-4 md:flex">
        <span className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
          <Users className="size-3" />
          {ws.memberCount}{ws.maxSeats ? `/${ws.maxSeats}` : ''}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize', PLAN_COLORS[ws.subscriptionPlan ?? 'free'])}>
          {ws.subscriptionPlan}
        </span>
        <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-medium', STATUS_COLORS[ws.subscriptionStatus ?? 'active'])}>
          {ws.subscriptionStatus?.replace('_', ' ')}
        </span>
      </div>

      {date && <span className="hidden text-[11px] tabular-nums text-muted-foreground lg:block">{date}</span>}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  )
}
