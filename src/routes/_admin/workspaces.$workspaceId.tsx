import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import {
  ArrowLeft,
  Building2,
  Search,
  Mail,
  Calendar,
  Plug,
  Heart,
  Crown,
  Shield,
  User,
  Clock,
  CheckCircle,
  XCircle,
  Briefcase,
} from 'lucide-react'
import {
  getAdminWorkspaceDetail,
  updateWorkspaceSubscription,
} from '@/lib/admin-workspaces.functions'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CountBadge } from '@/components/admin/count-badge'
import { cn } from '@/lib/utils'
import { formatPrice } from '@/lib/utils'
import { useHasRole } from '@/components/admin/require-role'

export const Route = createFileRoute('/_admin/workspaces/$workspaceId')({
  loader: ({ params }) =>
    getAdminWorkspaceDetail({ data: { workspaceId: params.workspaceId } }),
  component: WorkspaceDetailPage,
})

type DetailData = NonNullable<Awaited<ReturnType<typeof getAdminWorkspaceDetail>>>

function WorkspaceDetailPage() {
  const data = Route.useLoaderData() as DetailData
  const [ws, setWs] = useState(data.workspace)
  const [saving, setSaving] = useState(false)
  const canEdit = useHasRole('admin')

  const handleSubscriptionChange = async (
    field: 'subscriptionPlan' | 'subscriptionStatus' | 'maxSeats',
    value: string,
  ) => {
    setSaving(true)
    try {
      const payload: Parameters<typeof updateWorkspaceSubscription>[0]['data'] = {
        workspaceId: ws.id,
      }
      if (field === 'subscriptionPlan') payload.subscriptionPlan = value as NonNullable<typeof payload.subscriptionPlan>
      if (field === 'subscriptionStatus') payload.subscriptionStatus = value as NonNullable<typeof payload.subscriptionStatus>
      if (field === 'maxSeats') payload.maxSeats = value ? Number(value) : null

      await updateWorkspaceSubscription({ data: payload })
      setWs((prev) => ({ ...prev, [field]: value || null }))
    } finally {
      setSaving(false)
    }
  }

  const activeMembers = data.members.filter((m) => m.status === 'active')
  const pendingInvites = data.invitations.filter((i) => i.status === 'pending')
  const activeStoreProducts = data.storeProducts.filter((p) => !p.deletedAt && p.isActive)

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <Link
          to="/workspaces"
          className="mb-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="size-3" />
          Back to Workspaces
        </Link>
        <div className="flex items-center gap-4">
          {ws.logoUrl ? (
            <img src={ws.logoUrl} alt="" className="size-12 rounded-xl object-cover ring-1 ring-border" />
          ) : (
            <div
              className="flex size-12 items-center justify-center rounded-xl bg-muted ring-1 ring-border"
              style={ws.brandColor ? { backgroundColor: ws.brandColor + '20' } : undefined}
            >
              <Building2 className="size-6 text-muted-foreground" />
            </div>
          )}
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">{ws.name}</h1>
            <p className="text-sm text-muted-foreground">
              /{ws.slug} &middot; Owner: {ws.ownerName || ws.ownerEmail}
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 px-8 py-6">
        <Tabs defaultValue="overview">
          <TabsList className="mb-6 flex-wrap">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="members">Members <CountBadge count={activeMembers.length} /></TabsTrigger>
            <TabsTrigger value="invitations">Invitations <CountBadge count={pendingInvites.length} /></TabsTrigger>
            <TabsTrigger value="budget">Budget</TabsTrigger>
            <TabsTrigger value="points">Points & Recognition</TabsTrigger>
            <TabsTrigger value="store">Store <CountBadge count={activeStoreProducts.length} /></TabsTrigger>
            <TabsTrigger value="milestones">Milestones <CountBadge count={data.milestones.length} /></TabsTrigger>
            <TabsTrigger value="integrations">Integrations <CountBadge count={data.integrations.length} /></TabsTrigger>
            <TabsTrigger value="donations">Donations <CountBadge count={data.donations.length} /></TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <OverviewTab ws={ws} memberCount={activeMembers.length} locked={saving || !canEdit} onSubscriptionChange={handleSubscriptionChange} />
          </TabsContent>

          <TabsContent value="members">
            <MembersTab members={data.members} currencyCode={ws.currencyCode ?? 'NGN'} />
          </TabsContent>

          <TabsContent value="invitations">
            <InvitationsTab invitations={data.invitations} />
          </TabsContent>

          <TabsContent value="budget">
            <BudgetTab ws={ws} budgetUsage={data.budgetUsage} />
          </TabsContent>

          <TabsContent value="points">
            <PointsTab ws={ws} values={data.values} recentTx={data.recentPointsTx} />
          </TabsContent>

          <TabsContent value="store">
            <StoreTab products={data.storeProducts} redemptions={data.redemptions} />
          </TabsContent>

          <TabsContent value="milestones">
            <MilestonesTab milestones={data.milestones} ws={ws} />
          </TabsContent>

          <TabsContent value="integrations">
            <IntegrationsTab integrations={data.integrations} />
          </TabsContent>

          <TabsContent value="donations">
            <DonationsTab charities={data.charities} donations={data.donations} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between py-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-xs font-medium text-foreground">{value}</span>
    </div>
  )
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="mb-3 text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </div>
  )
}

function OverviewTab({
  ws,
  memberCount,
  locked,
  onSubscriptionChange,
}: {
  ws: DetailData['workspace']
  memberCount: number
  locked: boolean
  onSubscriptionChange: (field: 'subscriptionPlan' | 'subscriptionStatus' | 'maxSeats', value: string) => void
}) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <SectionCard title="Subscription & Seats">
        <div className="space-y-3">
          <label className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Plan</span>
            <select
              value={ws.subscriptionPlan ?? 'free'}
              onChange={(e) => onSubscriptionChange('subscriptionPlan', e.target.value)}
              disabled={locked}
              className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground disabled:opacity-50"
            >
              <option value="free">Free</option>
              <option value="basic">Basic</option>
              <option value="premium">Premium</option>
            </select>
          </label>
          <label className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Status</span>
            <select
              value={ws.subscriptionStatus ?? 'active'}
              onChange={(e) => onSubscriptionChange('subscriptionStatus', e.target.value)}
              disabled={locked}
              className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground disabled:opacity-50"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="past_due">Past Due</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
          <label className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Max Seats</span>
            <input
              type="number"
              min="0"
              value={ws.maxSeats ?? ''}
              onChange={(e) => onSubscriptionChange('maxSeats', e.target.value)}
              disabled={locked}
              placeholder="Unlimited"
              className="w-24 rounded-md border border-border bg-background px-2 py-1 text-right text-xs text-foreground placeholder:text-muted-foreground disabled:opacity-50"
            />
          </label>
          <InfoRow label="Active members" value={`${memberCount}${ws.maxSeats ? ` / ${ws.maxSeats}` : ''}`} />
        </div>
      </SectionCard>

      <SectionCard title="Workspace Info">
        <div className="divide-y divide-border">
          <InfoRow label="Name" value={ws.name} />
          <InfoRow label="Slug" value={`/${ws.slug}`} />
          <InfoRow label="Owner" value={ws.ownerName || ws.ownerEmail || '—'} />
          {ws.description && <InfoRow label="Description" value={ws.description} />}
          {ws.brandColor && (
            <InfoRow
              label="Brand color"
              value={
                <span className="flex items-center gap-1.5">
                  <span className="inline-block size-3 rounded-full border border-border" style={{ backgroundColor: ws.brandColor }} />
                  {ws.brandColor}
                </span>
              }
            />
          )}
          <InfoRow label="Currency" value={ws.currencyCode ?? 'NGN'} />
          <InfoRow
            label="Created"
            value={ws.createdAt ? new Date(ws.createdAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '—'}
          />
        </div>
      </SectionCard>

      <SectionCard title="Configuration">
        <div className="divide-y divide-border">
          <InfoRow label="Public wall" value={ws.allowPublicWall ? 'Yes' : 'No'} />
          <InfoRow label="Leaderboard" value={ws.showLeaderboard ? 'Yes' : 'No'} />
          <InfoRow label="Join link" value={ws.joinLinkEnabled ? 'Enabled' : 'Disabled'} />
          <InfoRow label="Default join role" value={ws.defaultJoinRole ?? '—'} />
          {ws.allowedEmailDomains && ws.allowedEmailDomains.length > 0 && (
            <InfoRow label="Allowed domains" value={ws.allowedEmailDomains.join(', ')} />
          )}
          <InfoRow label="Donation rewards" value={ws.allowDonationRewards ? 'Enabled' : 'Disabled'} />
        </div>
      </SectionCard>

      <SectionCard title="Celebrations">
        <div className="divide-y divide-border">
          <InfoRow label="Auto-celebrate birthdays" value={ws.autoCelebrateBirthdays ? 'Yes' : 'No'} />
          <InfoRow label="Auto-celebrate anniversaries" value={ws.autoCelebrateAnniversaries ? 'Yes' : 'No'} />
          <InfoRow label="Celebration mode" value={ws.celebrationMode ?? '—'} />
        </div>
      </SectionCard>
    </div>
  )
}

function MembersTab({
  members,
  currencyCode,
}: {
  members: DetailData['members']
  currencyCode: string
}) {
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')

  const filtered = members.filter((m) => {
    if (roleFilter !== 'all' && m.role !== roleFilter) return false
    if (search.trim()) {
      const term = search.toLowerCase()
      return (
        m.userName?.toLowerCase().includes(term) ||
        m.userEmail?.toLowerCase().includes(term) ||
        m.department?.toLowerCase().includes(term) ||
        m.jobTitle?.toLowerCase().includes(term)
      )
    }
    return true
  })

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search members..."
            className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        >
          <option value="all">All roles</option>
          <option value="workspace_admin">Admin</option>
          <option value="manager">Manager</option>
          <option value="member">Member</option>
        </select>
        <span className="text-xs text-muted-foreground">{filtered.length} members</span>
      </div>

      <div className="rounded-lg border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="px-4 py-2.5 font-medium text-muted-foreground">Member</th>
              <th className="hidden px-4 py-2.5 font-medium text-muted-foreground md:table-cell">Role</th>
              <th className="hidden px-4 py-2.5 font-medium text-muted-foreground lg:table-cell">Department</th>
              <th className="hidden px-4 py-2.5 font-medium text-muted-foreground lg:table-cell">Points</th>
              <th className="hidden px-4 py-2.5 font-medium text-muted-foreground xl:table-cell">Budget Used</th>
              <th className="px-4 py-2.5 font-medium text-muted-foreground">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((m) => (
              <tr key={m.id} className="hover:bg-muted/40">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    {m.userImage ? (
                      <img src={m.userImage} alt="" className="size-7 rounded-full object-cover" />
                    ) : (
                      <div className="flex size-7 items-center justify-center rounded-full bg-muted">
                        <User className="size-3.5 text-muted-foreground" />
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-medium text-foreground">{m.userName || '—'}</p>
                      <p className="text-xs text-muted-foreground">{m.userEmail}</p>
                    </div>
                  </div>
                </td>
                <td className="hidden px-4 py-2.5 md:table-cell">
                  <RoleBadge role={m.role ?? 'member'} />
                </td>
                <td className="hidden px-4 py-2.5 text-xs text-muted-foreground lg:table-cell">
                  {m.department || '—'}
                  {m.jobTitle && <span className="block text-[11px] text-muted-foreground/60">{m.jobTitle}</span>}
                </td>
                <td className="hidden px-4 py-2.5 lg:table-cell">
                  <div className="text-xs tabular-nums">
                    <span className="text-foreground">{m.pointsRedeemableBalance ?? 0}</span>
                    <span className="text-muted-foreground"> redeem</span>
                    <span className="mx-1 text-muted-foreground/40">|</span>
                    <span className="text-foreground">{m.pointsAllowanceRemaining ?? 0}</span>
                    <span className="text-muted-foreground"> allow</span>
                  </div>
                </td>
                <td className="hidden px-4 py-2.5 text-xs tabular-nums text-muted-foreground xl:table-cell">
                  {formatPrice(m.giftBudgetUsed ?? '0', currencyCode)}
                </td>
                <td className="px-4 py-2.5">
                  <span className={cn(
                    'rounded-full px-2 py-0.5 text-[10px] font-medium',
                    m.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600',
                  )}>
                    {m.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="py-8 text-center text-sm text-muted-foreground">No members found.</div>
        )}
      </div>
    </div>
  )
}

function RoleBadge({ role }: { role: string }) {
  const styles: Record<string, string> = {
    workspace_admin: 'bg-purple-100 text-purple-700',
    manager: 'bg-blue-100 text-blue-700',
    member: 'bg-gray-100 text-gray-600',
  }
  const icons: Record<string, typeof Shield> = {
    workspace_admin: Crown,
    manager: Shield,
    member: User,
  }
  const Icon = icons[role] ?? User
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold', styles[role] ?? 'bg-gray-100 text-gray-600')}>
      <Icon className="size-3" />
      {role.replace('_', ' ')}
    </span>
  )
}

function InvitationsTab({ invitations }: { invitations: DetailData['invitations'] }) {
  const statusColors: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-700',
    accepted: 'bg-green-100 text-green-700',
    declined: 'bg-red-100 text-red-700',
    expired: 'bg-gray-100 text-gray-600',
  }

  return (
    <div className="rounded-lg border border-border bg-card">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left">
            <th className="px-4 py-2.5 font-medium text-muted-foreground">Email</th>
            <th className="px-4 py-2.5 font-medium text-muted-foreground">Role</th>
            <th className="px-4 py-2.5 font-medium text-muted-foreground">Status</th>
            <th className="hidden px-4 py-2.5 font-medium text-muted-foreground md:table-cell">Invited By</th>
            <th className="hidden px-4 py-2.5 font-medium text-muted-foreground lg:table-cell">Expires</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {invitations.map((inv) => (
            <tr key={inv.id} className="hover:bg-muted/40">
              <td className="px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Mail className="size-3.5 text-muted-foreground" />
                  <span className="text-sm text-foreground">{inv.email}</span>
                </div>
              </td>
              <td className="px-4 py-2.5">
                <RoleBadge role={inv.role ?? 'member'} />
              </td>
              <td className="px-4 py-2.5">
                <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-medium', statusColors[inv.status ?? ''] ?? 'bg-gray-100 text-gray-600')}>
                  {inv.status}
                </span>
              </td>
              <td className="hidden px-4 py-2.5 text-xs text-muted-foreground md:table-cell">
                {inv.invitedByName || '—'}
              </td>
              <td className="hidden px-4 py-2.5 text-xs tabular-nums text-muted-foreground lg:table-cell">
                {inv.expiresAt ? new Date(inv.expiresAt).toLocaleDateString() : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {invitations.length === 0 && (
        <div className="py-8 text-center text-sm text-muted-foreground">No invitations.</div>
      )}
    </div>
  )
}

function BudgetTab({
  ws,
  budgetUsage,
}: {
  ws: DetailData['workspace']
  budgetUsage: DetailData['budgetUsage']
}) {
  const currency = ws.currencyCode ?? 'NGN'
  const budgetUsed = Number(ws.giftBudgetTotal ?? 0) - Number(ws.giftBudgetRemaining ?? 0)
  const usagePercent = Number(ws.giftBudgetTotal) > 0
    ? Math.round((budgetUsed / Number(ws.giftBudgetTotal)) * 100)
    : 0

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SectionCard title="Total Budget">
          <p className="text-2xl font-semibold tabular-nums text-foreground">
            {formatPrice(ws.giftBudgetTotal ?? '0', currency)}
          </p>
        </SectionCard>
        <SectionCard title="Remaining">
          <p className="text-2xl font-semibold tabular-nums text-foreground">
            {formatPrice(ws.giftBudgetRemaining ?? '0', currency)}
          </p>
          {Number(ws.giftBudgetTotal) > 0 && (
            <div className="mt-2">
              <div className="h-2 rounded-full bg-muted">
                <div
                  className={cn('h-2 rounded-full', usagePercent > 80 ? 'bg-red-500' : usagePercent > 50 ? 'bg-amber-500' : 'bg-green-500')}
                  style={{ width: `${Math.min(usagePercent, 100)}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">{usagePercent}% used</p>
            </div>
          )}
        </SectionCard>
        <SectionCard title="Config">
          <div className="divide-y divide-border text-xs">
            <InfoRow label="Per employee" value={ws.giftBudgetPerEmployee ? formatPrice(ws.giftBudgetPerEmployee, currency) : 'Not set'} />
            <InfoRow label="Period" value={ws.giftBudgetPeriod ?? 'Not set'} />
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Usage History">
        {budgetUsage.length === 0 ? (
          <p className="text-sm text-muted-foreground">No budget usage recorded.</p>
        ) : (
          <div className="rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="px-4 py-2 font-medium text-muted-foreground">User</th>
                  <th className="px-4 py-2 font-medium text-muted-foreground">Period</th>
                  <th className="px-4 py-2 font-medium text-muted-foreground">Amount Used</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {budgetUsage.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/40">
                    <td className="px-4 py-2 text-foreground">{row.userName || '—'}</td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {row.month}/{row.year}
                    </td>
                    <td className="px-4 py-2 font-medium tabular-nums text-foreground">
                      {formatPrice(row.amountUsed, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  )
}

function PointsTab({
  ws,
  values,
  recentTx,
}: {
  ws: DetailData['workspace']
  values: DetailData['values']
  recentTx: DetailData['recentPointsTx']
}) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SectionCard title="Points Configuration">
          <div className="divide-y divide-border">
            <InfoRow label="Recognition mode" value={ws.recognitionMode ?? '—'} />
            <InfoRow label="Point value" value={ws.pointValue ? `${ws.pointValue} ${ws.currencyCode ?? 'NGN'}` : 'Not set'} />
            <InfoRow label="Monthly allowance" value={ws.monthlyPointsAllowance?.toString() ?? '0'} />
            <InfoRow label="Vote cost mode" value={ws.voteCostMode ?? '—'} />
            <InfoRow label="Max votes/recognition" value={ws.maxVotesPerRecognition?.toString() ?? 'Unlimited'} />
            <InfoRow label="Points expire" value={ws.pointsExpireMonths ? `${ws.pointsExpireMonths} months` : 'Never'} />
          </div>
        </SectionCard>

        <SectionCard title="Company Values">
          {values.length === 0 ? (
            <p className="text-sm text-muted-foreground">No values defined.</p>
          ) : (
            <div className="space-y-2">
              {values.map((v) => (
                <div key={v.id} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">
                  {v.emoji && <span className="text-lg">{v.emoji}</span>}
                  <div className="flex-1">
                    <p className="text-sm font-medium text-foreground">{v.name}</p>
                    {v.description && <p className="text-xs text-muted-foreground">{v.description}</p>}
                  </div>
                  {v.color && <span className="inline-block size-3 rounded-full border border-border" style={{ backgroundColor: v.color }} />}
                  {!v.isActive && (
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-gray-600">Inactive</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Recent Transactions">
        {recentTx.length === 0 ? (
          <p className="text-sm text-muted-foreground">No transactions yet.</p>
        ) : (
          <div className="rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="px-4 py-2 font-medium text-muted-foreground">Member</th>
                  <th className="px-4 py-2 font-medium text-muted-foreground">Type</th>
                  <th className="px-4 py-2 font-medium text-muted-foreground">Points</th>
                  <th className="px-4 py-2 font-medium text-muted-foreground">Balance</th>
                  <th className="hidden px-4 py-2 font-medium text-muted-foreground md:table-cell">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recentTx.map((tx) => (
                  <tr key={tx.id} className="hover:bg-muted/40">
                    <td className="px-4 py-2 text-foreground">{tx.memberName || '—'}</td>
                    <td className="px-4 py-2">
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {tx.type?.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className={cn('px-4 py-2 font-medium tabular-nums', tx.points > 0 ? 'text-green-700' : 'text-red-700')}>
                      {tx.points > 0 ? '+' : ''}{tx.points}
                    </td>
                    <td className="px-4 py-2 text-xs text-muted-foreground">{tx.balanceType}</td>
                    <td className="hidden px-4 py-2 text-xs tabular-nums text-muted-foreground md:table-cell">
                      {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  )
}

function StoreTab({
  products,
  redemptions,
}: {
  products: DetailData['storeProducts']
  redemptions: DetailData['redemptions']
}) {
  const statusColors: Record<string, string> = {
    pending_approval: 'bg-amber-100 text-amber-700',
    approved: 'bg-blue-100 text-blue-700',
    fulfilled: 'bg-green-100 text-green-700',
    rejected: 'bg-red-100 text-red-700',
    cancelled: 'bg-gray-100 text-gray-600',
  }

  return (
    <div className="space-y-6">
      <SectionCard title="Store Products">
        {products.length === 0 ? (
          <p className="text-sm text-muted-foreground">No store products.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => (
              <div key={p.id} className={cn('rounded-lg border border-border p-4', p.deletedAt && 'opacity-50')}>
                {p.imageUrl && (
                  <img src={p.imageUrl} alt="" className="mb-3 h-24 w-full rounded-lg object-cover" />
                )}
                <p className="text-sm font-medium text-foreground">{p.name}</p>
                {p.category && <p className="text-xs text-muted-foreground">{p.category}</p>}
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-sm font-semibold tabular-nums text-foreground">{p.pointsPrice} pts</span>
                  <div className="flex items-center gap-1.5">
                    {p.stockQuantity !== null && (
                      <span className="text-xs tabular-nums text-muted-foreground">Stock: {p.stockQuantity}</span>
                    )}
                    <span className={cn(
                      'rounded-full px-2 py-0.5 text-[10px] font-medium',
                      p.isActive && !p.deletedAt ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600',
                    )}>
                      {p.deletedAt ? 'Deleted' : p.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Recent Redemptions">
        {redemptions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No redemptions yet.</p>
        ) : (
          <div className="rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="px-4 py-2 font-medium text-muted-foreground">Member</th>
                  <th className="px-4 py-2 font-medium text-muted-foreground">Points</th>
                  <th className="px-4 py-2 font-medium text-muted-foreground">Status</th>
                  <th className="hidden px-4 py-2 font-medium text-muted-foreground md:table-cell">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {redemptions.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/40">
                    <td className="px-4 py-2 text-foreground">{r.memberName || '—'}</td>
                    <td className="px-4 py-2 font-medium tabular-nums text-foreground">{r.pointsSpent} pts</td>
                    <td className="px-4 py-2">
                      <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-medium', statusColors[r.status ?? ''] ?? 'bg-gray-100 text-gray-600')}>
                        {r.status?.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="hidden px-4 py-2 text-xs tabular-nums text-muted-foreground md:table-cell">
                      {r.createdAt ? new Date(r.createdAt).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  )
}

function MilestonesTab({
  milestones,
  ws,
}: {
  milestones: DetailData['milestones']
  ws: DetailData['workspace']
}) {
  const statusIcons: Record<string, typeof CheckCircle> = {
    pending: Clock,
    auto_posted: CheckCircle,
    notified: Mail,
    completed: CheckCircle,
    skipped: XCircle,
  }
  const statusColors: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-700',
    auto_posted: 'bg-green-100 text-green-700',
    notified: 'bg-blue-100 text-blue-700',
    completed: 'bg-green-100 text-green-700',
    skipped: 'bg-gray-100 text-gray-600',
  }

  return (
    <div className="space-y-6">
      <SectionCard title="Celebration Settings">
        <div className="divide-y divide-border">
          <InfoRow label="Auto-celebrate birthdays" value={ws.autoCelebrateBirthdays ? 'Yes' : 'No'} />
          <InfoRow label="Auto-celebrate anniversaries" value={ws.autoCelebrateAnniversaries ? 'Yes' : 'No'} />
          <InfoRow label="Celebration mode" value={ws.celebrationMode ?? '—'} />
        </div>
      </SectionCard>

      <SectionCard title="Milestone Events">
        {milestones.length === 0 ? (
          <p className="text-sm text-muted-foreground">No milestone events.</p>
        ) : (
          <div className="rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="px-4 py-2 font-medium text-muted-foreground">Member</th>
                  <th className="px-4 py-2 font-medium text-muted-foreground">Type</th>
                  <th className="px-4 py-2 font-medium text-muted-foreground">Date</th>
                  <th className="hidden px-4 py-2 font-medium text-muted-foreground md:table-cell">Years</th>
                  <th className="px-4 py-2 font-medium text-muted-foreground">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {milestones.map((m) => {
                  const Icon = statusIcons[m.status ?? ''] ?? Clock
                  return (
                    <tr key={m.id} className="hover:bg-muted/40">
                      <td className="px-4 py-2 text-foreground">{m.memberName || '—'}</td>
                      <td className="px-4 py-2">
                        <span className="flex items-center gap-1.5 text-xs">
                          {m.type === 'birthday' ? <Calendar className="size-3" /> : <Briefcase className="size-3" />}
                          {m.type?.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-xs tabular-nums text-muted-foreground">
                        {m.eventDate ? new Date(m.eventDate).toLocaleDateString() : '—'}
                      </td>
                      <td className="hidden px-4 py-2 text-xs tabular-nums text-muted-foreground md:table-cell">
                        {m.yearsOfService ?? '—'}
                      </td>
                      <td className="px-4 py-2">
                        <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium', statusColors[m.status ?? ''] ?? 'bg-gray-100 text-gray-600')}>
                          <Icon className="size-3" />
                          {m.status?.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  )
}

function IntegrationsTab({ integrations }: { integrations: DetailData['integrations'] }) {
  const typeIcons: Record<string, string> = {
    slack: 'Slack',
    microsoft_teams: 'Microsoft Teams',
    whatsapp: 'WhatsApp',
  }

  return (
    <div>
      {integrations.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl bg-muted/40 py-16 text-center">
          <Plug className="size-8 text-muted-foreground/40" />
          <p className="mt-3 text-sm text-muted-foreground">No integrations connected.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {integrations.map((intg) => (
            <div key={intg.id} className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">
                  {typeIcons[intg.type ?? ''] ?? intg.type}
                </h3>
                <span className={cn(
                  'rounded-full px-2 py-0.5 text-[10px] font-medium',
                  intg.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600',
                )}>
                  {intg.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div className="mt-3 divide-y divide-border text-xs">
                {intg.externalTeamId && <InfoRow label="Team ID" value={intg.externalTeamId} />}
                <InfoRow label="Connected by" value={intg.connectedByName || '—'} />
                <InfoRow label="Connected" value={intg.createdAt ? new Date(intg.createdAt).toLocaleDateString() : '—'} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function DonationsTab({
  charities: charitiesList,
  donations: donationsList,
}: {
  charities: DetailData['charities']
  donations: DetailData['donations']
}) {
  const statusColors: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-700',
    completed: 'bg-green-100 text-green-700',
    failed: 'bg-red-100 text-red-700',
    refunded: 'bg-gray-100 text-gray-600',
  }

  const charityMap = new Map(charitiesList.map((c) => [c.id, c]))

  return (
    <div className="space-y-6">
      <SectionCard title="Linked Charities">
        {charitiesList.length === 0 ? (
          <p className="text-sm text-muted-foreground">No charities linked.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {charitiesList.map((c) => (
              <div key={c.id} className="flex items-center gap-3 rounded-lg border border-border p-3">
                {c.logoUrl ? (
                  <img src={c.logoUrl} alt="" className="size-8 rounded-lg object-cover" />
                ) : (
                  <div className="flex size-8 items-center justify-center rounded-lg bg-muted">
                    <Heart className="size-4 text-muted-foreground" />
                  </div>
                )}
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">{c.name}</p>
                  {c.countryCode && <p className="text-xs text-muted-foreground">{c.countryCode}</p>}
                </div>
                <span className={cn(
                  'rounded-full px-2 py-0.5 text-[10px] font-medium',
                  c.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600',
                )}>
                  {c.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Recent Donations">
        {donationsList.length === 0 ? (
          <p className="text-sm text-muted-foreground">No donations yet.</p>
        ) : (
          <div className="rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="px-4 py-2 font-medium text-muted-foreground">Donor</th>
                  <th className="px-4 py-2 font-medium text-muted-foreground">Charity</th>
                  <th className="px-4 py-2 font-medium text-muted-foreground">Amount</th>
                  <th className="px-4 py-2 font-medium text-muted-foreground">Status</th>
                  <th className="hidden px-4 py-2 font-medium text-muted-foreground md:table-cell">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {donationsList.map((d) => (
                  <tr key={d.id} className="hover:bg-muted/40">
                    <td className="px-4 py-2 text-foreground">{d.donorName || '—'}</td>
                    <td className="px-4 py-2 text-foreground">
                      {charityMap.get(d.charityId)?.name ?? '—'}
                    </td>
                    <td className="px-4 py-2 font-medium tabular-nums text-foreground">
                      {formatPrice(d.amount, d.currencyCode)}
                    </td>
                    <td className="px-4 py-2">
                      <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-medium', statusColors[d.status ?? ''] ?? 'bg-gray-100 text-gray-600')}>
                        {d.status}
                      </span>
                    </td>
                    <td className="hidden px-4 py-2 text-xs tabular-nums text-muted-foreground md:table-cell">
                      {d.createdAt ? new Date(d.createdAt).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  )
}
