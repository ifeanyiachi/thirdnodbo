import { createFileRoute } from '@tanstack/react-router'
import { useState, useCallback, useEffect, useRef } from 'react'
import {
  Shield,
  ShieldAlert,
  Ban,
  CheckCircle,
  User,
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
import { fieldClass, filterClass } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Page, PageHeader, Toolbar, SearchField, EmptyState, LoadMore, DataTable, THead, Th, TBody, Td, OpenRow, OpenCell } from '@/components/admin/page'
import { Modal, SidePanel, PanelActions, PanelError } from '@/components/admin/panel'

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
  const [openId, setOpenId] = useState<string | null>(null)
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

  const close = () => {
    setOpenId(null)
    setUserDetail(null)
  }

  const open = async (userId: string) => {
    setUserDetail(null)
    setOpenId(userId)
    try {
      setUserDetail(await getAdminUser({ data: userId }))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open the user')
      setOpenId(null)
    }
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
    <Page>
      <PageHeader
        title="Users"
        count={total}
      />

      <Toolbar>
        <SearchField value={search} onChange={setSearch} onSubmit={handleSearch} placeholder="Search name, email, username..." />

        <select
          value={statusFilter}
          onChange={(e) => handleStatusFilterChange(e.target.value)}
          className={filterClass}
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
          className={filterClass}
        >
          <option value="all">All roles</option>
          <option value="admin">Admins only</option>
          <option value="user">Users only</option>
        </select>
      </Toolbar>

      {usersList.length === 0 ? (
        <EmptyState icon={User} title="No users found" />
      ) : (
        <DataTable>
          <THead>
            <Th>User</Th>
            <Th>Status</Th>
            <Th className="hidden text-right md:table-cell">Sent</Th>
            <Th className="hidden text-right md:table-cell">Received</Th>
            <Th className="hidden lg:table-cell">Joined</Th>
            <Th><span className="sr-only">Open</span></Th>
          </THead>
          <TBody>
            {usersList.map((user) => (
              <OpenRow key={user.id} selected={openId === user.id} onOpen={() => open(user.id)}>
                <Td>
                  <div className="flex items-center gap-3">
                    {user.image ? (
                      <img src={user.image} alt="" loading="lazy" decoding="async" className="size-9 shrink-0 rounded-full object-cover" />
                    ) : (
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
                        <User className="size-4 text-muted-foreground" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">
                        {user.displayName || user.name}
                        {user.username && <span className="ml-1.5 text-caption font-normal text-muted-foreground">@{user.username}</span>}
                      </p>
                      <p className="text-caption text-muted-foreground">{user.email}</p>
                    </div>
                  </div>
                </Td>
                <Td>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={user.status} deletedAt={user.deletedAt} />
                    {user.adminRole && (
                      <span className="flex items-center gap-1 rounded-full bg-contributor-soft px-2 py-0.5 text-micro font-semibold whitespace-nowrap text-contributor-strong">
                        <Shield className="size-3" />
                        {user.adminRole.replace('_', ' ')}
                      </span>
                    )}
                    {!user.emailVerified && (
                      <span className="rounded-full bg-warning-soft px-2 py-0.5 text-micro font-medium text-warning-strong">Unverified</span>
                    )}
                  </div>
                </Td>
                <Td className="hidden text-right tabular-nums text-muted-foreground md:table-cell">{user.nodsSent}</Td>
                <Td className="hidden text-right tabular-nums text-muted-foreground md:table-cell">{user.nodsReceived}</Td>
                <Td className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                  {user.createdAt
                    ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                    : '—'}
                </Td>
                <OpenCell label={`Open ${user.displayName || user.name}`} onOpen={() => open(user.id)} />
              </OpenRow>
            ))}
          </TBody>
        </DataTable>
      )}

      <SidePanel
        open={openId !== null}
        onClose={close}
        closeOnOutsideClick
        title={userDetail ? userDetail.user.displayName || userDetail.user.name : 'User'}
        description={userDetail?.user.email}
        className="sm:max-w-2xl"
      >
        {userDetail ? (
          <UserDetailPanel
            detail={userDetail}
            onStatusChange={handleStatusChange}
            onRoleChange={handleRoleChange}
            caller={adminUser}
            onResetAuthenticator={handleResetAuthenticator}
            canGrantCredit={adminUser.adminRole === 'admin' || adminUser.adminRole === 'super_admin'}
          />
        ) : (
          <p className="text-muted-foreground">Loading...</p>
        )}
      </SidePanel>

      {hasMore && <LoadMore loading={loading} onClick={() => fetchUsers({ append: true, offset: nextOffset ?? 0 })} />}
    </Page>
  )
}

function StatusBadge({ status, deletedAt }: { status: string | null; deletedAt: Date | null }) {
  if (deletedAt) return <span className="rounded-full bg-muted px-2 py-0.5 text-micro font-medium text-muted-foreground">Deleted</span>
  switch (status) {
    case 'active':
      return <span className="flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-micro font-medium text-success-strong"><CheckCircle className="size-3" />Active</span>
    case 'suspended':
      return <span className="flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-micro font-medium text-warning-strong"><ShieldAlert className="size-3" />Suspended</span>
    case 'banned':
      return <span className="flex items-center gap-1 rounded-full bg-destructive-soft px-2 py-0.5 text-micro font-medium text-destructive-strong"><Ban className="size-3" />Banned</span>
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
    <>
      <div className="space-y-6">
        <div className="space-y-4">
          <div>
            <h3 className="text-body font-semibold text-foreground">User Details</h3>
            <div className="mt-2 space-y-1.5 text-body">
              <InfoRow icon={Mail} label="Email" value={user.email} />
              <InfoRow icon={User} label="Username" value={user.username ? `@${user.username}` : '—'} />
              <InfoRow
                icon={Calendar}
                label="Joined"
                value={user.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '—'}
              />
              {user.bio && <p className="mt-2 rounded-lg bg-muted/50 p-2.5 text-caption text-foreground/70">{user.bio}</p>}
              {flagCount > 0 && (
                <div className="flex items-center gap-1.5 text-caption text-warning-strong">
                  <AlertTriangle className="size-3.5" />
                  {flagCount} flag report{flagCount !== 1 ? 's' : ''} on their nods
                </div>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-body font-semibold text-foreground">Actions</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <label className="text-caption text-muted-foreground">
                Status:
                <select
                  value={user.status ?? 'active'}
                  disabled={!canChangeStatus}
                  onChange={(e) => onStatusChange(user.id, e.target.value as 'active' | 'suspended' | 'banned')}
                  className={cn(filterClass, 'ml-2')}
                >
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="banned" disabled={!canBan}>Banned</option>
                </select>
              </label>
              <label className="text-caption text-muted-foreground">
                Role:
                <select
                  value={user.adminRole ?? 'none'}
                  disabled={!canChangeRole}
                  onChange={(e) => onRoleChange(user.id, e.target.value === 'none' ? null : (e.target.value as 'super_admin' | 'admin' | 'support_agent'))}
                  className={cn(filterClass, 'ml-2')}
                >
                  <option value="none">Regular user</option>
                  <option value="super_admin">Super Admin</option>
                  <option value="admin">Admin</option>
                  <option value="support_agent">Support Agent</option>
                </select>
              </label>
            </div>
            {canChangeRole && authenticatorOn && (
              <Button
                type="button"
                onClick={() => onResetAuthenticator(user.id)}
                variant="outline" size="sm" className="mt-3"
              >
                Reset authenticator app
              </Button>
            )}
          </div>
        </div>

        <div>
          <h3 className="text-body font-semibold text-foreground">Recent Nods ({recentNods.length})</h3>
          {recentNods.length === 0 ? (
            <p className="mt-2 text-caption text-muted-foreground">No nods from this user.</p>
          ) : (
            <div className="mt-2 space-y-1">
              {recentNods.map((nod) => (
                <div key={nod.id} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">
                  <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-caption font-medium text-foreground">
                      {nod.recipientName ? `To ${nod.recipientName}` : 'No recipient'}
                    </p>
                    <p className="truncate text-micro text-muted-foreground">
                      {nod.summary || nod.messageBody?.slice(0, 60) || '—'}
                    </p>
                  </div>
                  <span className={cn(
                    'shrink-0 rounded-full px-2 py-0.5 text-micro font-medium',
                    nod.status === 'published' ? 'bg-success-soft text-success-strong' : nod.status === 'draft' ? 'bg-warning-soft text-warning-strong' : 'bg-muted text-muted-foreground',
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
    </>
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
  const [open, setOpen] = useState(false)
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
      setOpen(false)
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
        <h3 className="text-body font-semibold text-foreground">Store credit</h3>
        <span className="ml-auto text-body font-semibold tabular-nums text-foreground">
          {balance === null ? 'Loading...' : formatPrice(balance, 'NGN')}
        </span>
      </div>

      {canGrant && (
        <Button variant="outline" size="sm" className="mt-4" onClick={() => { editForm(); setOpen(true) }}>
          Add store credit
        </Button>
      )}
      {success && <p role="status" className="mt-2 text-body-sm text-success-strong">{success}</p>}
      {error && !open && <p role="alert" className="mt-2 text-body-sm text-destructive-strong">{error}</p>}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        busy={pending}
        title="Add store credit"
        description={userLabel}
        footer={
          confirming ? (
            <>
              <Button variant="outline" onClick={() => setConfirming(false)} disabled={pending}>Back</Button>
              <Button variant="brand" onClick={handleGrant} disabled={pending}>
                {pending ? 'Adding...' : 'Confirm credit'}
              </Button>
            </>
          ) : (
            <PanelActions onCancel={() => setOpen(false)} form="grant-credit" label="Continue" />
          )
        }
      >
        <PanelError>{error}</PanelError>
        {confirming ? (
          <p className="text-foreground">
            Add {formatPrice(amount, 'NGN')} to {userLabel} for “{reason.trim()}”?
          </p>
        ) : (
        <form
          id="grant-credit"
          onSubmit={(event) => { event.preventDefault(); setConfirming(true); setError(''); setSuccess('') }}
        >
          <div className="grid gap-4">
            <label className="block text-body font-medium text-foreground">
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
                className={cn(fieldClass, 'mt-1.5 block font-normal')}
              />
              {limit !== null && <span className="mt-1 block text-body-sm font-normal text-muted-foreground">Up to {formatPrice(String(limit), 'NGN')} at a time</span>}
            </label>
            <label className="block text-body font-medium text-foreground">
              Reason
              <input
                type="text"
                required
                maxLength={500}
                value={reason}
                onChange={(event) => { setReason(event.target.value); editForm() }}
                placeholder="Why is this credit being added?"
                className={cn(fieldClass, 'mt-1.5 block font-normal')}
              />
            </label>
          </div>
        </form>
        )}
      </Modal>
    </section>
  )
}

function InfoRow({ icon: Icon, label, value }: { icon: typeof User; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="size-3.5 text-muted-foreground" />
      <span className="text-caption text-muted-foreground">{label}:</span>
      <span className="text-caption text-foreground">{value}</span>
    </div>
  )
}
