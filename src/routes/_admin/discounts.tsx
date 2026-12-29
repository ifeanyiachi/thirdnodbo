import { createFileRoute } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import { Percent, Plus, Trash2, ToggleLeft, ToggleRight, ShoppingCart, Copy, Check } from 'lucide-react'
import {
  getAdminDiscounts,
  getAdminDiscountDetail,
  upsertAdminDiscount,
  deleteAdminDiscount,
  toggleAdminDiscountActive,
} from '@/lib/admin-discounts.functions'
import { cn } from '@/lib/utils'
import { RequireRole } from '@/components/admin/require-role'
import { Button } from '@/components/ui/button'
import { fieldClass, filterClass } from '@/components/ui/input'
import { Page, PageHeader, Toolbar, SearchField, EmptyState, LoadMore, DataTable, THead, Th, TBody, Td, OpenRow, OpenCell } from '@/components/admin/page'
import { SidePanel, PanelActions, PanelError } from '@/components/admin/panel'
import { toast } from '@/components/ui/sonner'

export const Route = createFileRoute('/_admin/discounts')({
  loader: () => getAdminDiscounts({ data: {} }),
  component: DiscountsPage,
})

type DiscountRow = Awaited<ReturnType<typeof getAdminDiscounts>>['items'][number]
type DiscountDetail = Awaited<ReturnType<typeof getAdminDiscountDetail>>

type FormState = {
  id?: string
  code: string
  description: string
  discountType: 'percentage' | 'fixed_amount'
  discountValue: string
  minOrderAmount: string
  maxDiscountAmount: string
  usageLimitTotal: string
  usageLimitPerUser: string
  isActive: boolean
  startsAt: string
  expiresAt: string
}

const EMPTY_FORM: FormState = {
  code: '',
  description: '',
  discountType: 'percentage',
  discountValue: '',
  minOrderAmount: '',
  maxDiscountAmount: '',
  usageLimitTotal: '',
  usageLimitPerUser: '1',
  isActive: true,
  startsAt: '',
  expiresAt: '',
}

function toDatetimeLocal(d: Date | string | null | undefined): string {
  if (!d) return ''
  const date = new Date(d)
  if (isNaN(date.getTime())) return ''
  const pad = (n: number) => n.toString().padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function getEffectiveStatus(d: DiscountRow): string {
  if (!d.isActive) return 'inactive'
  if (d.expiresAt && new Date(d.expiresAt) < new Date()) return 'expired'
  if (d.startsAt && new Date(d.startsAt) > new Date()) return 'scheduled'
  return 'active'
}

const STATUS_COLORS: Record<string, string> = {
  active: 'bg-success-soft text-success-strong',
  inactive: 'bg-muted text-muted-foreground',
  expired: 'bg-destructive-soft text-destructive-strong',
  scheduled: 'bg-info-soft text-info-strong',
}

function DiscountsPage() {
  const initialData = Route.useLoaderData()

  const [items, setItems] = useState<DiscountRow[]>(initialData.items)
  const [total, setTotal] = useState(initialData.total)
  const [hasMore, setHasMore] = useState(initialData.hasMore)
  const [nextOffset, setNextOffset] = useState(initialData.nextOffset)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [loading, setLoading] = useState(false)

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const [openId, setOpenId] = useState<string | null>(null)
  const [detail, setDetail] = useState<DiscountDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  const fetchDiscounts = useCallback(
    async (opts?: { append?: boolean; offset?: number; status?: string; type?: string }) => {
      setLoading(true)
      try {
        const result = await getAdminDiscounts({
          data: {
            search: search.trim() || undefined,
            status: (opts?.status ?? statusFilter) !== 'all' ? (opts?.status ?? statusFilter) : undefined,
            type: (opts?.type ?? typeFilter) !== 'all' ? (opts?.type ?? typeFilter) : undefined,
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
    [search, statusFilter, typeFilter],
  )

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    fetchDiscounts()
  }

  const openCreate = () => {
    setForm(EMPTY_FORM)
    setError('')
    setShowForm(true)
  }

  const openEdit = (d: DiscountRow) => {
    setForm({
      id: d.id,
      code: d.code,
      description: d.description ?? '',
      discountType: d.discountType,
      discountValue: d.discountValue,
      minOrderAmount: d.minOrderAmount ?? '',
      maxDiscountAmount: d.maxDiscountAmount ?? '',
      usageLimitTotal: d.usageLimitTotal?.toString() ?? '',
      usageLimitPerUser: d.usageLimitPerUser?.toString() ?? '1',
      isActive: d.isActive ?? true,
      startsAt: toDatetimeLocal(d.startsAt),
      expiresAt: toDatetimeLocal(d.expiresAt),
    })
    setError('')
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!form.code.trim()) {
      setError('Code is required')
      return
    }
    if (!form.discountValue || Number(form.discountValue) <= 0) {
      setError('Discount value must be greater than 0')
      return
    }
    if (form.discountType === 'percentage' && Number(form.discountValue) > 100) {
      setError('Percentage discount cannot exceed 100%')
      return
    }

    setSaving(true)
    setError('')
    try {
      await upsertAdminDiscount({
        data: {
          id: form.id,
          code: form.code,
          description: form.description || undefined,
          discountType: form.discountType,
          discountValue: form.discountValue,
          minOrderAmount: form.minOrderAmount || undefined,
          maxDiscountAmount: form.maxDiscountAmount || undefined,
          usageLimitTotal: form.usageLimitTotal ? Number(form.usageLimitTotal) : null,
          usageLimitPerUser: form.usageLimitPerUser ? Number(form.usageLimitPerUser) : null,
          isActive: form.isActive,
          startsAt: form.startsAt || null,
          expiresAt: form.expiresAt || null,
        },
      })
      setShowForm(false)
      fetchDiscounts()
      if (form.id && form.id === openId) void open(form.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this discount code? This cannot be undone.')) return
    try {
      await deleteAdminDiscount({ data: { id } })
      fetchDiscounts()
      if (openId === id) close()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete')
    }
  }

  const handleToggle = async (id: string, isActive: boolean) => {
    try {
      await toggleAdminDiscountActive({ data: { id, isActive } })
      setItems((prev) =>
        prev.map((d) => (d.id === id ? { ...d, isActive } : d)),
      )
      setDetail((prev) => (prev?.discount.id === id ? { ...prev, discount: { ...prev.discount, isActive } } : prev))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to toggle')
    }
  }

  const close = () => {
    setOpenId(null)
    setDetail(null)
  }

  const open = async (id: string) => {
    setDetail(null)
    setOpenId(id)
    setLoadingDetail(true)
    try {
      const result = await getAdminDiscountDetail({ data: { discountId: id } })
      setDetail(result)
    } finally {
      setLoadingDetail(false)
    }
  }

  const openDiscount = items.find((d) => d.id === openId)

  return (
    <Page>
      <PageHeader
        title="Discounts"
        count={total}
        actions={<RequireRole>
          <Button
            type="button"
            onClick={openCreate}
            variant="brand"
          >
            <Plus className="size-4" />
            Add discount
          </Button>
        </RequireRole>}
      />

      <Toolbar>
        <SearchField value={search} onChange={setSearch} onSubmit={handleSearch} placeholder="Search code or description..." />

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            fetchDiscounts({ status: e.target.value })
          }}
          className={filterClass}
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="expired">Expired</option>
          <option value="scheduled">Scheduled</option>
        </select>

        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value)
            fetchDiscounts({ type: e.target.value })
          }}
          className={filterClass}
        >
          <option value="all">All types</option>
          <option value="percentage">Percentage</option>
          <option value="fixed_amount">Fixed amount</option>
        </select>
      </Toolbar>

      <DiscountForm
        open={showForm}
        form={form}
        setForm={setForm}
        saving={saving}
        error={error}
        onSave={handleSave}
        onCancel={() => setShowForm(false)}
      />

      {items.length === 0 ? (
        <EmptyState icon={Percent} title="No discount codes found" />
      ) : (
        <DataTable>
          <THead>
            <Th>Code</Th>
            <Th>Value</Th>
            <Th>Status</Th>
            <Th className="hidden md:table-cell">Used</Th>
            <Th className="hidden lg:table-cell">Expires</Th>
            <Th><span className="sr-only">Open</span></Th>
          </THead>
          <TBody>
            {items.map((d) => {
              const status = getEffectiveStatus(d)
              return (
                <OpenRow key={d.id} selected={openId === d.id} onOpen={() => open(d.id)}>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-semibold text-foreground">{d.code}</span>
                      <CopyCode code={d.code} />
                    </div>
                    {d.description && <p className="max-w-xs truncate text-caption text-muted-foreground">{d.description}</p>}
                  </Td>
                  <Td className="font-medium tabular-nums">
                    {d.discountType === 'percentage' ? `${d.discountValue}%` : d.discountValue}
                  </Td>
                  <Td>
                    <span className={cn('rounded-full px-2 py-0.5 text-micro font-semibold capitalize', STATUS_COLORS[status])}>
                      {status}
                    </span>
                  </Td>
                  <Td className="hidden tabular-nums text-muted-foreground md:table-cell">
                    {d.usageLimitTotal ? `${d.usageCount ?? 0} of ${d.usageLimitTotal}` : d.usageCount ?? 0}
                  </Td>
                  <Td className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                    {d.expiresAt ? new Date(d.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Never'}
                  </Td>
                  <OpenCell label={`Open ${d.code}`} onOpen={() => open(d.id)} />
                </OpenRow>
              )
            })}
          </TBody>
        </DataTable>
      )}

      <SidePanel
        open={openId !== null}
        onClose={close}
        closeOnOutsideClick
        title={<span className="font-mono">{openDiscount?.code ?? 'Discount'}</span>}
        description={openDiscount?.description}
      >
        {loadingDetail || !detail ? (
          <p className="text-muted-foreground">Loading...</p>
        ) : (
          <DiscountDetailPanel
            detail={detail}
            onEdit={() => openDiscount && openEdit(openDiscount)}
            onDelete={() => handleDelete(detail.discount.id)}
            onToggleActive={(active) => handleToggle(detail.discount.id, active)}
          />
        )}
      </SidePanel>

      {hasMore && <LoadMore loading={loading} onClick={() => fetchDiscounts({ append: true, offset: nextOffset ?? 0 })} />}
    </Page>
  )
}

function DiscountForm({
  open,
  form,
  setForm,
  saving,
  error,
  onSave,
  onCancel,
}: {
  open: boolean
  form: FormState
  setForm: React.Dispatch<React.SetStateAction<FormState>>
  saving: boolean
  error: string
  onSave: () => void
  onCancel: () => void
}) {
  const inputClass =
    fieldClass

  return (
    <SidePanel
      open={open}
      onClose={onCancel}
      busy={saving}
      title={form.id ? 'Edit discount' : 'New discount'}
      footer={<PanelActions onCancel={onCancel} onSave={onSave} saving={saving} label={form.id ? 'Save' : 'Create discount'} />}
    >
      <PanelError>{error}</PanelError>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="space-y-1 sm:col-span-2">
          <span className="block text-body font-medium text-foreground">Code *</span>
          <input
            type="text"
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            placeholder="e.g. SAVE20"
            className={cn(inputClass, 'font-mono tracking-wider uppercase')}
          />
        </label>

        <label className="space-y-1">
          <span className="block text-body font-medium text-foreground">Type *</span>
          <select
            value={form.discountType}
            onChange={(e) => setForm((f) => ({ ...f, discountType: e.target.value as FormState['discountType'] }))}
            className={inputClass}
          >
            <option value="percentage">Percentage (%)</option>
            <option value="fixed_amount">Fixed Amount</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-body font-medium text-foreground">
            Value * {form.discountType === 'percentage' ? '(%)' : '(amount)'}
          </span>
          <input
            type="number"
            step="0.01"
            min="0"
            max={form.discountType === 'percentage' ? '100' : undefined}
            value={form.discountValue}
            onChange={(e) => setForm((f) => ({ ...f, discountValue: e.target.value }))}
            placeholder={form.discountType === 'percentage' ? '10' : '500'}
            className={inputClass}
          />
        </label>

        <label className="space-y-1 sm:col-span-2">
          <span className="block text-body font-medium text-foreground">Description</span>
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Internal note about this discount"
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="block text-body font-medium text-foreground">Min Order Amount</span>
          <input
            type="number"
            step="0.01"
            min="0"
            value={form.minOrderAmount}
            onChange={(e) => setForm((f) => ({ ...f, minOrderAmount: e.target.value }))}
            placeholder="No minimum"
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="block text-body font-medium text-foreground">Max Discount Amount</span>
          <input
            type="number"
            step="0.01"
            min="0"
            value={form.maxDiscountAmount}
            onChange={(e) => setForm((f) => ({ ...f, maxDiscountAmount: e.target.value }))}
            placeholder="No cap"
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="block text-body font-medium text-foreground">Total Usage Limit</span>
          <input
            type="number"
            min="0"
            value={form.usageLimitTotal}
            onChange={(e) => setForm((f) => ({ ...f, usageLimitTotal: e.target.value }))}
            placeholder="Unlimited"
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="block text-body font-medium text-foreground">Per-User Limit</span>
          <input
            type="number"
            min="0"
            value={form.usageLimitPerUser}
            onChange={(e) => setForm((f) => ({ ...f, usageLimitPerUser: e.target.value }))}
            placeholder="1"
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="block text-body font-medium text-foreground">Starts At</span>
          <input
            type="datetime-local"
            value={form.startsAt}
            onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))}
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="block text-body font-medium text-foreground">Expires At</span>
          <input
            type="datetime-local"
            value={form.expiresAt}
            onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
            className={inputClass}
          />
        </label>

        <div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
              className="size-4 accent-brand"
            />
            <span className="text-body text-foreground">Active</span>
          </label>
        </div>
      </div>

    </SidePanel>
  )
}

function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)

  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(code)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
      aria-label={copied ? 'Copied' : `Copy ${code}`}
      className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {copied ? <Check className="size-3.5 text-success-strong" /> : <Copy className="size-3.5" />}
    </button>
  )
}

function DiscountDetailPanel({
  detail,
  onEdit,
  onDelete,
  onToggleActive,
}: {
  detail: DiscountDetail
  onEdit: () => void
  onDelete: () => void
  onToggleActive: (active: boolean) => void
}) {
  const d = detail.discount
  const isPercent = d.discountType === 'percentage'

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <InfoBlock label="Type" value={isPercent ? 'Percentage' : 'Fixed Amount'} />
        <InfoBlock label="Value" value={isPercent ? `${d.discountValue}%` : d.discountValue} />
        <InfoBlock label="Min Order" value={d.minOrderAmount ?? 'None'} />
        <InfoBlock label="Max Discount" value={d.maxDiscountAmount ?? 'No cap'} />
        <InfoBlock label="Total Limit" value={d.usageLimitTotal?.toString() ?? 'Unlimited'} />
        <InfoBlock label="Per-User Limit" value={d.usageLimitPerUser?.toString() ?? 'Unlimited'} />
        <InfoBlock label="Times Used" value={(d.usageCount ?? 0).toString()} />
        <InfoBlock label="Active" value={d.isActive ? 'Yes' : 'No'} />
        <InfoBlock
          label="Starts"
          value={d.startsAt ? new Date(d.startsAt).toLocaleString() : 'Immediately'}
        />
        <InfoBlock
          label="Expires"
          value={d.expiresAt ? new Date(d.expiresAt).toLocaleString() : 'Never'}
        />
        <InfoBlock
          label="Created"
          value={d.createdAt ? new Date(d.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
        />
      </div>

      <RequireRole>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={onEdit}
            variant="outline" size="sm"
          >
            Edit
          </Button>
          <Button
            type="button"
            onClick={() => onToggleActive(!d.isActive)}
            variant="outline" size="sm"
          >
            {d.isActive ? <ToggleRight className="size-3" /> : <ToggleLeft className="size-3" />}
            {d.isActive ? 'Deactivate' : 'Activate'}
          </Button>
          <Button
            type="button"
            onClick={onDelete}
            variant="destructive" size="sm"
          >
            <Trash2 className="size-3" />
            Delete
          </Button>
        </div>
      </RequireRole>

      {detail.usage.length > 0 && (
        <div>
          <h3 className="mb-2 text-body font-semibold text-foreground">Usage History</h3>
          <div className="rounded-lg border border-border">
            <table className="w-full text-body">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left">
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">User</th>
                  <th className="hidden md:table-cell px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Order</th>
                  <th className="px-4 py-2.5 text-left text-eyebrow uppercase text-muted-foreground">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {detail.usage.map((u) => (
                  <tr key={u.id} className="hover:bg-muted/40">
                    <td className="px-4 py-2">
                      <p className="text-body text-foreground">{u.userName || '—'}</p>
                      <p className="text-caption text-muted-foreground">{u.userEmail}</p>
                    </td>
                    <td className="hidden px-4 py-2 md:table-cell">
                      {u.orderNumber ? (
                        <span className="inline-flex items-center gap-1 text-caption text-muted-foreground">
                          <ShoppingCart className="size-3" />
                          {u.orderNumber}
                        </span>
                      ) : (
                        <span className="text-caption text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-caption tabular-nums text-muted-foreground">
                      {u.createdAt ? new Date(u.createdAt).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

function InfoBlock({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-micro text-muted-foreground">{label}</p>
      <p className="text-body font-medium text-foreground">{value}</p>
    </div>
  )
}
