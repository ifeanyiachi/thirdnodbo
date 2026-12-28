import { createFileRoute } from '@tanstack/react-router'
import { useState, useCallback, useEffect, useRef } from 'react'
import {
  Search,
  Shield,
  ShieldAlert,
  Ban,
  CheckCircle,
  User,
  ChevronDown,
  ChevronUp,
  Mail,
  Calendar,
  FileText,
  AlertTriangle,
  Wallet,
} from 'lucide-react'
import {
  getAdminUsers,
  getAdminUser,
  updateUserStatus,
  updateUserAdminRole,
} from '@/lib/admin-users.functions'
import { ADMIN_GRANT_LIMIT } from '@/lib/constants'
import { resetAuthenticator } from '@/lib/admin-two-factor.functions'
import { adminGrantCredit, getAdminUserWallet } from '@/lib/admin-store-credit.functions'
import { Route as AdminRoute } from '@/routes/_admin'
import { cn, formatPrice } from '@/lib/utils'
import { hasRoleAtLeast, outranks, type AdminRole } from '@/lib/roles'
import { withCode } from '@/components/admin/confirm-code'
import { toast } from '@/components/ui/sonner'

export const Route = createFileRoute('/_admin/users')({
  loader: () => getAdminUsers({ data: {} }),
  component: AdminUsersPage,
})

type UserRowData = Awaited<ReturnType<typeof getAdminUsers>>['items'][number]
type UserDetail = NonNullable<Awaited<ReturnType<typeof getAdminUser>>>

function AdminUsersPage() {
  const initialData = Route.useLoaderData()
  const { user: adminUser } = AdminRoute.useRouteContext()

  const [usersList, setUsersList] = useState<UserRowData[]>(initialData.items)
  const [total, setTotal] = useState(initialData.total)
  const [hasMore, setHasMore] = useState(initialData.hasMore)
  const [nextOffset, setNextOffset] = useState(initialData.nextOffset)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [roleFilter, setRoleFilter] = useState('all')
  const [loading, setLoading] = useState(false)
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null)
  const [userDetail, setUserDetail] = useState<UserDetail | null>(null)

  const fetchUsers = useCallback(
    async (opts?: { append?: boolean; offset?: number; status?: string; role?: string }) => {
      setLoading(true)
      try {
        const effectiveStatus = opts?.status ?? statusFilter
        const effectiveRole = opts?.role ?? roleFilter
        const result = await getAdminUsers({
          data: {
            search: search.trim() || undefined,
            status: effectiveStatus !== 'all' ? effectiveStatus : undefined,
            role: effectiveRole !== 'all' ? effectiveRole : undefined,
            offset: opts?.offset ?? 0,
          },
        })
        if (opts?.append) {
          setUsersList((prev) => [...prev, ...result.items])
        } else {
          setUsersList(result.items)
        }
        setTotal(result.total)
        setHasMore(result.hasMore)
        setNextOffset(result.nextOffset)
      } finally {
        setLoading(false)
      }
    },
    [search, statusFilter, roleFilter],
  )

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    fetchUsers()
  }

  const handleStatusFilterChange = (value: string) => {
    setStatusFilter(value)
    fetchUsers({ status: value })
  }

  const handleRoleFilterChange = (value: string) => {
    setRoleFilter(value)
    fetchUsers({ role: value })
  }

  const toggleExpand = async (userId: string) => {
    if (expandedUserId === userId) {
      setExpandedUserId(null)
      setUserDetail(null)
      return
    }
    setExpandedUserId(userId)
    const detail = await getAdminUser({ data: userId })
    setUserDetail(detail)
  }

  const handleStatusChange = async (
    userId: string,
    status: 'active' | 'suspended' | 'banned',
  ) => {
    await updateUserStatus({ data: { userId, status } })
    setUsersList((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, status } : u)),
    )
    if (userDetail?.user.id === userId) {
      setUserDetail({ ...userDetail, user: { ...userDetail.user, status } })
    }
  }

  const handleResetAuthenticator = async (userId: string) => {
    if (!confirm('Reset this admin’s authenticator app? They will be signed out, and need only a password until they set up a new one.')) return
    try {
      await withCode(() => resetAuthenticator({ data: { userId } }))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reset the authenticator app')
      return
    }
    toast.success('Authenticator app reset')
    setUserDetail((prev) => (prev?.user.id === userId ? { ...prev, authenticatorOn: false } : prev))
  }

  const handleRoleChange = async (
    userId: string,
    adminRole: 'super_admin' | 'admin' | 'support_agent' | null,
  ) => {
    try {
      await withCode(() => updateUserAdminRole({ data: { userId, adminRole } }))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not change the role')
      return
    }
    setUsersList((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, adminRole } : u)),
    )
    if (userDetail?.user.id === userId) {
      setUserDetail({
        ...userDetail,
        user: { ...userDetail.user, adminRole },
      })
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-8 pb-8 pt-7">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Users</h1>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {total}
          </span>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <form onSubmit={handleSearch} className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, username..."
            className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          />
        </form>

        <select
          value={statusFilter}
          onChange={(e) => handleStatusFilterChange(e.target.value)}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="banned">Banned</option>
          <option value="deleted">Deleted</option>
        </select>

        <select
          value={roleFilter}
          onChange={(e) => handleRoleFilterChange(e.target.value)}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        >
          <option value="all">All roles</option>
          <option value="admin">Admins only</option>
          <option value="user">Users only</option>
        </select>
      </div>

      <div className="mt-5 space-y-1">
        {usersList.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl bg-muted/40 py-16 text-center">
            <User className="size-8 text-muted-foreground/40" />
            <p className="mt-3 text-sm text-muted-foreground">No users found.</p>
          </div>
        ) : (
          usersList.map((user) => (
            <div key={user.id}>
              <UserRowItem
                user={user}
                expanded={expandedUserId === user.id}
                onToggle={() => toggleExpand(user.id)}
              />
              {expandedUserId === user.id && userDetail && (
                <UserDetailPanel
                  detail={userDetail}
                  onStatusChange={handleStatusChange}
                  onRoleChange={handleRoleChange}
                  caller={adminUser}
                  onResetAuthenticator={handleResetAuthenticator}
                  canGrantCredit={adminUser.adminRole === 'admin' || adminUser.adminRole === 'super_admin'}
                />
              )}
            </div>
          ))
        )}
      </div>

      {hasMore && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => fetchUsers({ append: true, offset: nextOffset ?? 0 })}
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

function UserRowItem({
  user,
  expanded,
  onToggle,
}: {
  user: UserRowData
  expanded: boolean
  onToggle: () => void
}) {
  const date = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null

  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        'flex w-full items-center gap-4 rounded-xl border px-5 py-3.5 text-left transition-colors',
        expanded ? 'border-ring bg-muted/60' : 'border-border bg-card hover:bg-muted/40',
      )}
    >
      {user.image ? (
        <img src={user.image} alt="" loading="lazy" decoding="async" className="size-9 rounded-full object-cover ring-1 ring-border" />
      ) : (
        <div className="flex size-9 items-center justify-center rounded-full bg-muted ring-1 ring-border">
          <User className="size-4 text-muted-foreground" />
        </div>
      )}

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {user.displayName || user.name}
          {user.username && <span className="ml-1.5 text-xs text-muted-foreground">@{user.username}</span>}
        </p>
        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
      </div>

      <div className="hidden items-center gap-4 sm:flex">
        <span className="text-xs tabular-nums text-muted-foreground">{user.nodsSent} sent</span>
        <span className="text-xs tabular-nums text-muted-foreground">{user.nodsReceived} received</span>
      </div>

      <div className="flex items-center gap-2">
        {user.adminRole && (
          <span className="flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
            <Shield className="size-3" />
            {user.adminRole.replace('_', ' ')}
          </span>
        )}
        <StatusBadge status={user.status} deletedAt={user.deletedAt} />
        {!user.emailVerified && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">Unverified</span>
        )}
      </div>

      {date && <span className="hidden text-[11px] tabular-nums text-muted-foreground lg:block">{date}</span>}
      {expanded ? <ChevronUp className="size-4 shrink-0 text-muted-foreground" /> : <ChevronDown className="size-4 shrink-0 text-muted-foreground" />}
    </button>
  )
}

function StatusBadge({ status, deletedAt }: { status: string | null; deletedAt: Date | null }) {
  if (deletedAt) return <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-medium text-gray-600">Deleted</span>
  switch (status) {
    case 'active':
      return <span className="flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-700"><CheckCircle className="size-3" />Active</span>
    case 'suspended':
      return <span className="flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700"><ShieldAlert className="size-3" />Suspended</span>
    case 'banned':
      return <span className="flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700"><Ban className="size-3" />Banned</span>
    default:
      return null
  }
}

function UserDetailPanel({
  detail,
  onStatusChange,
  onRoleChange,
  caller,
  onResetAuthenticator,
  canGrantCredit,
}: {
  detail: UserDetail
  caller: { id: string; adminRole: AdminRole }
  onResetAuthenticator: (userId: string) => void
  onStatusChange: (userId: string, status: 'active' | 'suspended' | 'banned') => void
  onRoleChange: (userId: string, role: 'super_admin' | 'admin' | 'support_agent' | null) => void
  canGrantCredit: boolean
}) {
  const { user, recentNods, flagCount, authenticatorOn } = detail
  const isSelf = caller.id === user.id
  const canBan = hasRoleAtLeast(caller.adminRole, 'admin')
  const canChangeStatus =
    !isSelf && outranks(caller.adminRole, user.adminRole) && (canBan || user.status !== 'banned')
  const canChangeRole = !isSelf && caller.adminRole === 'super_admin'

  return (
    <div className="mb-2 ml-5 rounded-b-xl border border-t-0 border-border bg-card px-6 py-5">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground">User Details</h3>
            <div className="mt-2 space-y-1.5 text-sm">
              <InfoRow icon={Mail} label="Email" value={user.email} />
              <InfoRow icon={User} label="Username" value={user.username ? `@${user.username}` : '—'} />
              <InfoRow
                icon={Calendar}
                label="Joined"
                value={user.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '—'}
              />
              {user.bio && <p className="mt-2 rounded-lg bg-muted/50 p-2.5 text-xs text-foreground/70">{user.bio}</p>}
              {flagCount > 0 && (
                <div className="flex items-center gap-1.5 text-xs text-amber-600">
                  <AlertTriangle className="size-3.5" />
                  {flagCount} flag report{flagCount !== 1 ? 's' : ''} on their nods
                </div>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-foreground">Actions</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <label className="text-xs text-muted-foreground">
                Status:
                <select
                  value={user.status ?? 'active'}
                  disabled={!canChangeStatus}
                  onChange={(e) => onStatusChange(user.id, e.target.value as 'active' | 'suspended' | 'banned')}
                  className="ml-2 rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground disabled:opacity-50"
                >
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="banned" disabled={!canBan}>Banned</option>
                </select>
              </label>
              <label className="text-xs text-muted-foreground">
                Role:
                <select
                  value={user.adminRole ?? 'none'}
                  disabled={!canChangeRole}
                  onChange={(e) => onRoleChange(user.id, e.target.value === 'none' ? null : (e.target.value as 'super_admin' | 'admin' | 'support_agent'))}
                  className="ml-2 rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground disabled:opacity-50"
                >
                  <option value="none">Regular user</option>
                  <option value="super_admin">Super Admin</option>
                  <option value="admin">Admin</option>
                  <option value="support_agent">Support Agent</option>
                </select>
              </label>
            </div>
            {canChangeRole && authenticatorOn && (
              <button
                type="button"
                onClick={() => onResetAuthenticator(user.id)}
                className="mt-3 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                Reset authenticator app
              </button>
            )}
          </div>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-foreground">Recent Nods ({recentNods.length})</h3>
          {recentNods.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">No nods from this user.</p>
          ) : (
            <div className="mt-2 space-y-1">
              {recentNods.map((nod) => (
                <div key={nod.id} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">
                  <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-foreground">
                      {nod.recipientName ? `To ${nod.recipientName}` : 'No recipient'}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {nod.summary || nod.messageBody?.slice(0, 60) || '—'}
                    </p>
                  </div>
                  <span className={cn(
                    'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium',
                    nod.status === 'published' ? 'bg-green-100 text-green-700' : nod.status === 'draft' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600',
                  )}>
                    {nod.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <StoreCreditPanel
        userId={user.id}
        userLabel={`${user.displayName || user.name} (${user.email})`}
        canGrant={canGrantCredit && !user.deletedAt && (!isSelf || caller.adminRole === 'super_admin')}
        limit={caller.adminRole === 'super_admin' ? null : ADMIN_GRANT_LIMIT}
      />
    </div>
  )
}

function StoreCreditPanel({
  userId,
  userLabel,
  canGrant,
  limit,
}: {
  userId: string
  userLabel: string
  canGrant: boolean
  limit: number | null
}) {
  const [balance, setBalance] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const requestId = useRef<string | null>(null)

  useEffect(() => {
    let active = true
    setBalance(null)
    getAdminUserWallet({ data: userId })
      .then((wallet) => { if (active) setBalance(wallet?.balance ?? '0.00') })
      .catch(() => { if (active) setError('Could not load the wallet balance.') })
    return () => { active = false }
  }, [userId])

  const editForm = () => {
    setConfirming(false)
    setError('')
    setSuccess('')
    requestId.current = null
  }

  const handleGrant = async () => {
    setPending(true)
    setError('')
    requestId.current ??= crypto.randomUUID()
    try {
      const result = await withCode(() => adminGrantCredit({
        data: { userId, requestId: requestId.current, amount, reason },
      }))
      setBalance(result.balance)
      setSuccess(`${formatPrice(amount, 'NGN')} added to ${userLabel}.`)
      setAmount('')
      setReason('')
      setConfirming(false)
      requestId.current = null
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not add store credit.')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="mt-6 border-t border-border pt-5">
      <div className="flex items-center gap-2">
        <Wallet className="size-4 text-muted-foreground" />
        <h3 className="text-sm font-semibold text-foreground">Store credit</h3>
        <span className="ml-auto text-sm font-semibold tabular-nums text-foreground">
          {balance === null ? 'Loading...' : formatPrice(balance, 'NGN')}
        </span>
      </div>

      {canGrant && (
        <form
          className="mt-4 max-w-xl"
          onSubmit={(event) => { event.preventDefault(); setConfirming(true); setError(''); setSuccess('') }}
        >
          <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
            <label className="text-xs font-medium text-muted-foreground">
              Amount (NGN)
              <input
                type="number"
                min="0.01"
                max={limit ?? undefined}
                step="0.01"
                required
                value={amount}
                onChange={(event) => { setAmount(event.target.value); editForm() }}
                placeholder="0.00"
                className="mt-1 block h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
              />
              {limit !== null && <span className="mt-1 block font-normal">Up to {formatPrice(String(limit), 'NGN')} at a time</span>}
            </label>
            <label className="text-xs font-medium text-muted-foreground">
              Reason
              <input
                type="text"
                required
                maxLength={500}
                value={reason}
                onChange={(event) => { setReason(event.target.value); editForm() }}
                placeholder="Why is this credit being added?"
                className="mt-1 block h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
              />
            </label>
          </div>

          {confirming ? (
            <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              <p>Confirm adding {formatPrice(amount, 'NGN')} to {userLabel} for “{reason.trim()}”.</p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={handleGrant} disabled={pending} className="rounded-md bg-foreground px-3 py-1.5 font-medium text-background disabled:opacity-50">
                  {pending ? 'Adding...' : 'Confirm credit'}
                </button>
                <button type="button" onClick={() => setConfirming(false)} disabled={pending} className="rounded-md border border-border px-3 py-1.5 text-foreground disabled:opacity-50">
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button type="submit" className="mt-3 rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted">
              Add store credit
            </button>
          )}
          {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
          {success && <p role="status" className="mt-2 text-xs text-green-700">{success}</p>}
        </form>
      )}
    </section>
  )
}

function InfoRow({ icon: Icon, label, value }: { icon: typeof User; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="size-3.5 text-muted-foreground" />
      <span className="text-xs text-muted-foreground">{label}:</span>
      <span className="text-xs text-foreground">{value}</span>
    </div>
  )
}
