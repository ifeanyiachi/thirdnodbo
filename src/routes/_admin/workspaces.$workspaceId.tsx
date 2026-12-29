import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowLeft, Building2, Search, Mail, Calendar, Plug, Heart, Crown, Shield, User, Clock, CheckCircle, XCircle, Briefcase, Pencil } from 'lucide-react'
import {
  getAdminWorkspaceDetail,
  updateWorkspaceSubscription,
} from '@/lib/admin-workspaces.functions'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CountBadge } from '@/components/admin/count-badge'
import { cn } from '@/lib/utils'
import { formatPrice } from '@/lib/utils'
import { useHasRole } from '@/components/admin/require-role'
import { filterClass, fieldClass } from '@/components/ui/input'
import { Page, EmptyState, PageHeader } from '@/components/admin/page'
import { Modal, PanelActions, PanelError } from '@/components/admin/panel'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/_admin/workspaces/$workspaceId')({
  loader: ({ params }) =>
    getAdminWorkspaceDetail({ data: { workspaceId: params.workspaceId } }),
  component: WorkspaceDetailPage,
})

type DetailData = NonNullable<Awaited<ReturnType<typeof getAdminWorkspaceDetail>>>

type SubscriptionForm = {
  plan: NonNullable<Parameters<typeof updateWorkspaceSubscription>[0]['data']['subscriptionPlan']>
  status: NonNullable<Parameters<typeof updateWorkspaceSubscription>[0]['data']['subscriptionStatus']>
  maxSeats: string
}

function WorkspaceDetailPage() {
  const data = Route.useLoaderData() as DetailData
  const [ws, setWs] = useState(data.workspace)
  const canEdit = useHasRole('admin')

  const handleSubscriptionSave = async (changes: SubscriptionForm) => {
    const maxSeats = changes.maxSeats ? Number(changes.maxSeats) : null
    await updateWorkspaceSubscription({
      data: {
        workspaceId: ws.id,
        subscriptionPlan: changes.plan,
        subscriptionStatus: changes.status,
        maxSeats,
      },
    })
    setWs((prev) => ({ ...prev, subscriptionPlan: changes.plan, subscriptionStatus: changes.status, maxSeats }))
  }

  const activeMembers = data.members.filter((m) => m.status === 'active')
  const pendingInvites = data.invitations.filter((i) => i.status === 'pending')
  const activeStoreProducts = data.storeProducts.filter((p) => !p.deletedAt && p.isActive)

  return (
    <Page>
      <PageHeader
        back={
          <Link to="/workspaces" className="inline-flex items-center gap-1.5 hover:text-foreground">
            <ArrowLeft className="size-3.5" />
            Workspaces
          </Link>
        }
        title={
          <>
            {ws.logoUrl ? (
              <img src={ws.logoUrl} alt="" className="size-10 rounded-lg object-cover ring-1 ring-border" />
            ) : (
              <span
                className="flex size-10 items-center justify-center rounded-lg bg-muted ring-1 ring-border"
                style={ws.brandColor ? { backgroundColor: ws.brandColor + '20' } : undefined}
              >
                <Building2 className="size-5 text-muted-foreground" />
              </span>
            )}
            {ws.name}
          </>
        }
        description={`/${ws.slug} · Owner: ${ws.ownerName || ws.ownerEmail}`}
      />

      <div className="mt-6">
        <Tabs defaultValue="overview">
          <TabsList variant="line">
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
            <OverviewTab ws={ws} memberCount={activeMembers.length} canEdit={canEdit} onSubscriptionSave={handleSubscriptionSave} />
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
    </Page>
  )
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between py-1.5">
      <span className="text-caption text-muted-foreground">{label}</span>
      <span className="text-caption font-medium text-foreground">{value}</span>
    </div>
  )
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="mb-3 text-body font-semibold text-foreground">{title}</h3>
      {children}
    </div>
  )
}

function OverviewTab({
  ws,
  memberCount,
  canEdit,
  onSubscriptionSave,
}: {
  ws: DetailData['workspace']
  memberCount: number
  canEdit: boolean
  onSubscriptionSave: (changes: SubscriptionForm) => Promise<void>
}) {
  const saved = (): SubscriptionForm => ({
    plan: ws.subscriptionPlan ?? 'free',
    status: ws.subscriptionStatus ?? 'active',
    maxSeats: ws.maxSeats?.toString() ?? '',
  })
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSave() {
    setSaving(true)
    setError('')
    try {
      await onSubscriptionSave(form)
      setEditing(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the subscription')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <SectionCard title="Subscription & Seats">
        <div className="divide-y divide-border">
          <InfoRow label="Plan" value={<span className="capitalize">{ws.subscriptionPlan ?? 'free'}</span>} />
          <InfoRow label="Status" value={<span className="capitalize">{(ws.subscriptionStatus ?? 'active').replace('_', ' ')}</span>} />
          <InfoRow label="Max seats" value={ws.maxSeats ?? 'Unlimited'} />
          <InfoRow label="Active members" value={`${memberCount}${ws.maxSeats ? ` / ${ws.maxSeats}` : ''}`} />
        </div>
        {canEdit && (
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => {
              setForm(saved())
              setError('')
              setEditing(true)
            }}
          >
            <Pencil />
            Edit subscription
          </Button>
        )}
        <Modal
          open={editing}
          onClose={() => setEditing(false)}
          busy={saving}
          title="Edit subscription"
          description={ws.name}
          footer={<PanelActions onCancel={() => setEditing(false)} onSave={handleSave} saving={saving} />}
        >
          <PanelError>{error}</PanelError>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="block font-medium text-foreground">Plan</span>
              <select
                value={form.plan}
                onChange={(e) => setForm({ ...form, plan: e.target.value as SubscriptionForm['plan'] })}
                className={fieldClass}
              >
                <option value="free">Free</option>
                <option value="basic">Basic</option>
                <option value="premium">Premium</option>
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="block font-medium text-foreground">Status</span>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as SubscriptionForm['status'] })}
                className={fieldClass}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="past_due">Past due</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
            <label className="space-y-1.5 sm:col-span-2">
              <span className="block font-medium text-foreground">Max seats</span>
              <input
                type="number"
                min="0"
                value={form.maxSeats}
                onChange={(e) => setForm({ ...form, maxSeats: e.target.value })}
                placeholder="Unlimited"
                className={fieldClass}
              />
            </label>
          </div>
        </Modal>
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
            className={fieldClass}
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className={filterClass}
        >
          <option value="all">All roles</option>
          <option value="workspace_admin">Admin</option>
          <option value="manager">Manager</option>
          <option value="member">Member</option>
        </select>
        <span className="text-caption text-muted-foreground">{filtered.length} members</span>
      </div>

      <div className="rounded-lg border border-border bg-card">
        <table className="w-full text-body">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-left">
              <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Member</th>
              <th className="hidden md:table-cell px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Role</th>
              <th className="hidden lg:table-cell px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Department</th>
              <th className="hidden lg:table-cell px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Points</th>
              <th className="hidden xl:table-cell px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Budget Used</th>
              <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Status</th>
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
                      <p className="text-body font-medium text-foreground">{m.userName || '—'}</p>
                      <p className="text-caption text-muted-foreground">{m.userEmail}</p>
                    </div>
                  </div>
                </td>
                <td className="hidden px-4 py-2.5 md:table-cell">
                  <RoleBadge role={m.role ?? 'member'} />
                </td>
                <td className="hidden px-4 py-2.5 text-caption text-muted-foreground lg:table-cell">
                  {m.department || '—'}
                  {m.jobTitle && <span className="block text-micro text-muted-foreground/60">{m.jobTitle}</span>}
                </td>
                <td className="hidden px-4 py-2.5 lg:table-cell">
                  <div className="text-caption tabular-nums">
                    <span className="text-foreground">{m.pointsRedeemableBalance ?? 0}</span>
                    <span className="text-muted-foreground"> redeem</span>
                    <span className="mx-1 text-muted-foreground/40">|</span>
                    <span className="text-foreground">{m.pointsAllowanceRemaining ?? 0}</span>
                    <span className="text-muted-foreground"> allow</span>
                  </div>
                </td>
                <td className="hidden px-4 py-2.5 text-caption tabular-nums text-muted-foreground xl:table-cell">
                  {formatPrice(m.giftBudgetUsed ?? '0', currencyCode)}
                </td>
                <td className="px-4 py-2.5">
                  <span className={cn(
                    'rounded-full px-2 py-0.5 text-micro font-medium',
                    m.status === 'active' ? 'bg-success-soft text-success-strong' : 'bg-muted text-muted-foreground',
                  )}>
                    {m.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="py-8 text-center text-body text-muted-foreground">No members found.</div>
        )}
      </div>
    </div>
  )
}

function RoleBadge({ role }: { role: string }) {
  const styles: Record<string, string> = {
    workspace_admin: 'bg-contributor-soft text-contributor-strong',
    manager: 'bg-info-soft text-info-strong',
    member: 'bg-muted text-muted-foreground',
  }
  const icons: Record<string, typeof Shield> = {
    workspace_admin: Crown,
    manager: Shield,
    member: User,
  }
  const Icon = icons[role] ?? User
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-micro font-semibold', styles[role] ?? 'bg-muted text-muted-foreground')}>
      <Icon className="size-3" />
      {role.replace('_', ' ')}
    </span>
  )
}

function InvitationsTab({ invitations }: { invitations: DetailData['invitations'] }) {
  const statusColors: Record<string, string> = {
    pending: 'bg-warning-soft text-warning-strong',
    accepted: 'bg-success-soft text-success-strong',
    declined: 'bg-destructive-soft text-destructive-strong',
    expired: 'bg-muted text-muted-foreground',
  }

  return (
    <div className="rounded-lg border border-border bg-card">
      <table className="w-full text-body">
        <thead>
          <tr className="border-b border-border bg-muted/40 text-left">
            <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Email</th>
            <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Role</th>
            <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Status</th>
            <th className="hidden md:table-cell px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Invited By</th>
            <th className="hidden lg:table-cell px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Expires</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {invitations.map((inv) => (
            <tr key={inv.id} className="hover:bg-muted/40">
              <td className="px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Mail className="size-3.5 text-muted-foreground" />
                  <span className="text-body text-foreground">{inv.email}</span>
                </div>
              </td>
              <td className="px-4 py-2.5">
                <RoleBadge role={inv.role ?? 'member'} />
              </td>
              <td className="px-4 py-2.5">
                <span className={cn('rounded-full px-2 py-0.5 text-micro font-medium', statusColors[inv.status ?? ''] ?? 'bg-muted text-muted-foreground')}>
                  {inv.status}
                </span>
              </td>
              <td className="hidden px-4 py-2.5 text-caption text-muted-foreground md:table-cell">
                {inv.invitedByName || '—'}
              </td>
              <td className="hidden px-4 py-2.5 text-caption tabular-nums text-muted-foreground lg:table-cell">
                {inv.expiresAt ? new Date(inv.expiresAt).toLocaleDateString('en-US') : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {invitations.length === 0 && (
        <div className="py-8 text-center text-body text-muted-foreground">No invitations.</div>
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
          <p className="text-title-lg tabular-nums text-foreground">
            {formatPrice(ws.giftBudgetTotal ?? '0', currency)}
          </p>
        </SectionCard>
        <SectionCard title="Remaining">
          <p className="text-title-lg tabular-nums text-foreground">
            {formatPrice(ws.giftBudgetRemaining ?? '0', currency)}
          </p>
          {Number(ws.giftBudgetTotal) > 0 && (
            <div className="mt-2">
              <div className="h-2 rounded-full bg-muted">
                <div
                  className={cn('h-2 rounded-full', usagePercent > 80 ? 'bg-destructive' : usagePercent > 50 ? 'bg-warning' : 'bg-success')}
                  style={{ width: `${Math.min(usagePercent, 100)}%` }}
                />
              </div>
              <p className="mt-1 text-micro text-muted-foreground">{usagePercent}% used</p>
            </div>
          )}
        </SectionCard>
        <SectionCard title="Config">
          <div className="divide-y divide-border text-caption">
            <InfoRow label="Per employee" value={ws.giftBudgetPerEmployee ? formatPrice(ws.giftBudgetPerEmployee, currency) : 'Not set'} />
            <InfoRow label="Period" value={ws.giftBudgetPeriod ?? 'Not set'} />
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Usage History">
        {budgetUsage.length === 0 ? (
          <p className="text-body text-muted-foreground">No budget usage recorded.</p>
        ) : (
          <div className="rounded-lg border border-border">
            <table className="w-full text-body">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left">
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">User</th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Period</th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Amount Used</th>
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
            <p className="text-body text-muted-foreground">No values defined.</p>
          ) : (
            <div className="space-y-2">
              {values.map((v) => (
                <div key={v.id} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">
                  {v.emoji && <span className="text-title-sm">{v.emoji}</span>}
                  <div className="flex-1">
                    <p className="text-body font-medium text-foreground">{v.name}</p>
                    {v.description && <p className="text-caption text-muted-foreground">{v.description}</p>}
                  </div>
                  {v.color && <span className="inline-block size-3 rounded-full border border-border" style={{ backgroundColor: v.color }} />}
                  {!v.isActive && (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-micro text-muted-foreground">Inactive</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Recent Transactions">
        {recentTx.length === 0 ? (
          <p className="text-body text-muted-foreground">No transactions yet.</p>
        ) : (
          <div className="rounded-lg border border-border">
            <table className="w-full text-body">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left">
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Member</th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Type</th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Points</th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Balance</th>
                  <th className="hidden md:table-cell px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recentTx.map((tx) => (
                  <tr key={tx.id} className="hover:bg-muted/40">
                    <td className="px-4 py-2 text-foreground">{tx.memberName || '—'}</td>
                    <td className="px-4 py-2">
                      <span className="rounded-full bg-muted px-2 py-0.5 text-micro font-medium text-muted-foreground">
                        {tx.type?.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className={cn('px-4 py-2 font-medium tabular-nums', tx.points > 0 ? 'text-success-strong' : 'text-destructive-strong')}>
                      {tx.points > 0 ? '+' : ''}{tx.points}
                    </td>
                    <td className="px-4 py-2 text-caption text-muted-foreground">{tx.balanceType}</td>
                    <td className="hidden px-4 py-2 text-caption tabular-nums text-muted-foreground md:table-cell">
                      {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString('en-US') : '—'}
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
    pending_approval: 'bg-warning-soft text-warning-strong',
    approved: 'bg-info-soft text-info-strong',
    fulfilled: 'bg-success-soft text-success-strong',
    rejected: 'bg-destructive-soft text-destructive-strong',
    cancelled: 'bg-muted text-muted-foreground',
  }

  return (
    <div className="space-y-6">
      <SectionCard title="Store Products">
        {products.length === 0 ? (
          <p className="text-body text-muted-foreground">No store products.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => (
              <div key={p.id} className={cn('rounded-lg border border-border p-4', p.deletedAt && 'opacity-50')}>
                {p.imageUrl && (
                  <img src={p.imageUrl} alt="" className="mb-3 h-24 w-full rounded-lg object-cover" />
                )}
                <p className="text-body font-medium text-foreground">{p.name}</p>
                {p.category && <p className="text-caption text-muted-foreground">{p.category}</p>}
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-body font-semibold tabular-nums text-foreground">{p.pointsPrice} pts</span>
                  <div className="flex items-center gap-1.5">
                    {p.stockQuantity !== null && (
                      <span className="text-caption tabular-nums text-muted-foreground">Stock: {p.stockQuantity}</span>
                    )}
                    <span className={cn(
                      'rounded-full px-2 py-0.5 text-micro font-medium',
                      p.isActive && !p.deletedAt ? 'bg-success-soft text-success-strong' : 'bg-muted text-muted-foreground',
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
          <p className="text-body text-muted-foreground">No redemptions yet.</p>
        ) : (
          <div className="rounded-lg border border-border">
            <table className="w-full text-body">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left">
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Member</th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Points</th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Status</th>
                  <th className="hidden md:table-cell px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {redemptions.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/40">
                    <td className="px-4 py-2 text-foreground">{r.memberName || '—'}</td>
                    <td className="px-4 py-2 font-medium tabular-nums text-foreground">{r.pointsSpent} pts</td>
                    <td className="px-4 py-2">
                      <span className={cn('rounded-full px-2 py-0.5 text-micro font-medium', statusColors[r.status ?? ''] ?? 'bg-muted text-muted-foreground')}>
                        {r.status?.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="hidden px-4 py-2 text-caption tabular-nums text-muted-foreground md:table-cell">
                      {r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-US') : '—'}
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
    pending: 'bg-warning-soft text-warning-strong',
    auto_posted: 'bg-success-soft text-success-strong',
    notified: 'bg-info-soft text-info-strong',
    completed: 'bg-success-soft text-success-strong',
    skipped: 'bg-muted text-muted-foreground',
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
          <p className="text-body text-muted-foreground">No milestone events.</p>
        ) : (
          <div className="rounded-lg border border-border">
            <table className="w-full text-body">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left">
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Member</th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Type</th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Date</th>
                  <th className="hidden md:table-cell px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Years</th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {milestones.map((m) => {
                  const Icon = statusIcons[m.status ?? ''] ?? Clock
                  return (
                    <tr key={m.id} className="hover:bg-muted/40">
                      <td className="px-4 py-2 text-foreground">{m.memberName || '—'}</td>
                      <td className="px-4 py-2">
                        <span className="flex items-center gap-1.5 text-caption">
                          {m.type === 'birthday' ? <Calendar className="size-3" /> : <Briefcase className="size-3" />}
                          {m.type?.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-caption tabular-nums text-muted-foreground">
                        {m.eventDate ? new Date(m.eventDate).toLocaleDateString('en-US') : '—'}
                      </td>
                      <td className="hidden px-4 py-2 text-caption tabular-nums text-muted-foreground md:table-cell">
                        {m.yearsOfService ?? '—'}
                      </td>
                      <td className="px-4 py-2">
                        <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-micro font-medium', statusColors[m.status ?? ''] ?? 'bg-muted text-muted-foreground')}>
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
        <EmptyState icon={Plug} title="No integrations connected" />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {integrations.map((intg) => (
            <div key={intg.id} className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-body font-semibold text-foreground">
                  {typeIcons[intg.type ?? ''] ?? intg.type}
                </h3>
                <span className={cn(
                  'rounded-full px-2 py-0.5 text-micro font-medium',
                  intg.isActive ? 'bg-success-soft text-success-strong' : 'bg-muted text-muted-foreground',
                )}>
                  {intg.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div className="mt-3 divide-y divide-border text-caption">
                {intg.externalTeamId && <InfoRow label="Team ID" value={intg.externalTeamId} />}
                <InfoRow label="Connected by" value={intg.connectedByName || '—'} />
                <InfoRow label="Connected" value={intg.createdAt ? new Date(intg.createdAt).toLocaleDateString('en-US') : '—'} />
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
    pending: 'bg-warning-soft text-warning-strong',
    completed: 'bg-success-soft text-success-strong',
    failed: 'bg-destructive-soft text-destructive-strong',
    refunded: 'bg-muted text-muted-foreground',
  }

  const charityMap = new Map(charitiesList.map((c) => [c.id, c]))

  return (
    <div className="space-y-6">
      <SectionCard title="Linked Charities">
        {charitiesList.length === 0 ? (
          <p className="text-body text-muted-foreground">No charities linked.</p>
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
                  <p className="text-body font-medium text-foreground">{c.name}</p>
                  {c.countryCode && <p className="text-caption text-muted-foreground">{c.countryCode}</p>}
                </div>
                <span className={cn(
                  'rounded-full px-2 py-0.5 text-micro font-medium',
                  c.isActive ? 'bg-success-soft text-success-strong' : 'bg-muted text-muted-foreground',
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
          <p className="text-body text-muted-foreground">No donations yet.</p>
        ) : (
          <div className="rounded-lg border border-border">
            <table className="w-full text-body">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left">
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Donor</th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Charity</th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Amount</th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Status</th>
                  <th className="hidden md:table-cell px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Date</th>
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
                      <span className={cn('rounded-full px-2 py-0.5 text-micro font-medium', statusColors[d.status ?? ''] ?? 'bg-muted text-muted-foreground')}>
                        {d.status}
                      </span>
                    </td>
                    <td className="hidden px-4 py-2 text-caption tabular-nums text-muted-foreground md:table-cell">
                      {d.createdAt ? new Date(d.createdAt).toLocaleDateString('en-US') : '—'}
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
