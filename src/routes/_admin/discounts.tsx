import { createFileRoute } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import {
  Search,
  Percent,
  Plus,
  X,
  ChevronDown,
  ChevronUp,
  Trash2,
  ToggleLeft,
  ToggleRight,
  Users,
  ShoppingCart,
  Copy,
  Check,
} from 'lucide-react'
import {
  getAdminDiscounts,
  getAdminDiscountDetail,
  upsertAdminDiscount,
  deleteAdminDiscount,
  toggleAdminDiscountActive,
} from '@/lib/admin-discounts.functions'
import { cn } from '@/lib/utils'
import { RequireRole } from '@/components/admin/require-role'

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
  active: 'bg-green-100 text-green-700',
  inactive: 'bg-gray-100 text-gray-600',
  expired: 'bg-red-100 text-red-700',
  scheduled: 'bg-blue-100 text-blue-700',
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

  const [expandedId, setExpandedId] = useState<string | null>(null)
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
      if (expandedId === id) setExpandedId(null)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete')
    }
  }

  const handleToggle = async (id: string, isActive: boolean) => {
    try {
      await toggleAdminDiscountActive({ data: { id, isActive } })
      setItems((prev) =>
        prev.map((d) => (d.id === id ? { ...d, isActive } : d)),
      )
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to toggle')
    }
  }

  const toggleExpand = async (id: string) => {
    if (expandedId === id) {
      setExpandedId(null)
      setDetail(null)
      return
    }
    setExpandedId(id)
    setLoadingDetail(true)
    try {
      const result = await getAdminDiscountDetail({ data: { discountId: id } })
      setDetail(result)
    } finally {
      setLoadingDetail(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-8 pb-8 pt-7">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Discounts</h1>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {total}
          </span>
        </div>
        <RequireRole>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background transition-colors hover:bg-foreground/90"
          >
            <Plus className="size-4" />
            Add Discount
          </button>
        </RequireRole>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <form onSubmit={handleSearch} className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code or description..."
            className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          />
        </form>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            fetchDiscounts({ status: e.target.value })
          }}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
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
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        >
          <option value="all">All types</option>
          <option value="percentage">Percentage</option>
          <option value="fixed_amount">Fixed amount</option>
        </select>
      </div>

      {showForm && (
        <DiscountForm
          form={form}
          setForm={setForm}
          saving={saving}
          error={error}
          onSave={handleSave}
          onCancel={() => setShowForm(false)}
        />
      )}

      <div className="mt-5 space-y-1">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl bg-muted/40 py-16 text-center">
            <Percent className="size-8 text-muted-foreground/40" />
            <p className="mt-3 text-sm text-muted-foreground">No discount codes found.</p>
          </div>
        ) : (
          items.map((d) => (
            <DiscountRowItem
              key={d.id}
              discount={d}
              expanded={expandedId === d.id}
              detail={expandedId === d.id ? detail : null}
              loadingDetail={expandedId === d.id && loadingDetail}
              onToggleExpand={() => toggleExpand(d.id)}
              onEdit={() => openEdit(d)}
              onDelete={() => handleDelete(d.id)}
              onToggleActive={(active) => handleToggle(d.id, active)}
            />
          ))
        )}
      </div>

      {hasMore && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => fetchDiscounts({ append: true, offset: nextOffset ?? 0 })}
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

function DiscountForm({
  form,
  setForm,
  saving,
  error,
  onSave,
  onCancel,
}: {
  form: FormState
  setForm: React.Dispatch<React.SetStateAction<FormState>>
  saving: boolean
  error: string
  onSave: () => void
  onCancel: () => void
}) {
  const inputClass =
    'h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50'

  return (
    <div className="mt-5 rounded-xl border border-border bg-card p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">
          {form.id ? 'Edit Discount Code' : 'New Discount Code'}
        </h2>
        <button type="button" onClick={onCancel} className="text-muted-foreground hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Code *</span>
          <input
            type="text"
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            placeholder="e.g. SAVE20"
            className={cn(inputClass, 'font-mono tracking-wider uppercase')}
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Type *</span>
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
          <span className="text-xs font-medium text-muted-foreground">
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

        <label className="space-y-1 sm:col-span-2 lg:col-span-3">
          <span className="text-xs font-medium text-muted-foreground">Description</span>
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Internal note about this discount"
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Min Order Amount</span>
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
          <span className="text-xs font-medium text-muted-foreground">Max Discount Amount</span>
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

        <div />

        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Total Usage Limit</span>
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
          <span className="text-xs font-medium text-muted-foreground">Per-User Limit</span>
          <input
            type="number"
            min="0"
            value={form.usageLimitPerUser}
            onChange={(e) => setForm((f) => ({ ...f, usageLimitPerUser: e.target.value }))}
            placeholder="1"
            className={inputClass}
          />
        </label>

        <div />

        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Starts At</span>
          <input
            type="datetime-local"
            value={form.startsAt}
            onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))}
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Expires At</span>
          <input
            type="datetime-local"
            value={form.expiresAt}
            onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
            className={inputClass}
          />
        </label>

        <div className="flex items-end">
          <label className="flex items-center gap-2 pb-2">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
              className="size-4 rounded border-border"
            />
            <span className="text-sm text-foreground">Active</span>
          </label>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-3">
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="rounded-lg bg-foreground px-5 py-2 text-sm font-medium text-background transition-colors hover:bg-foreground/90 disabled:opacity-50"
        >
          {saving ? 'Saving...' : form.id ? 'Update' : 'Create'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-border px-5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

function DiscountRowItem({
  discount: d,
  expanded,
  detail,
  loadingDetail,
  onToggleExpand,
  onEdit,
  onDelete,
  onToggleActive,
}: {
  discount: DiscountRow
  expanded: boolean
  detail: DiscountDetail | null
  loadingDetail: boolean
  onToggleExpand: () => void
  onEdit: () => void
  onDelete: () => void
  onToggleActive: (active: boolean) => void
}) {
  const [copied, setCopied] = useState(false)
  const status = getEffectiveStatus(d)
  const isPercent = d.discountType === 'percentage'
  const usageFraction = d.usageLimitTotal
    ? `${d.usageCount ?? 0}/${d.usageLimitTotal}`
    : `${d.usageCount ?? 0}`

  const copyCode = () => {
    navigator.clipboard.writeText(d.code)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="relative flex w-full items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/40">
        {/* Covers the row, so the copy button can sit on top instead of inside it. */}
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={expanded}
          aria-label={`Details for ${d.code}`}
          className="absolute inset-0 rounded-xl"
        />
        <div className="flex size-9 items-center justify-center rounded-lg bg-muted">
          <Percent className="size-4 text-muted-foreground" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-semibold tracking-wider text-foreground">{d.code}</span>
            <button
              type="button"
              onClick={copyCode}
              aria-label={copied ? 'Copied' : `Copy ${d.code}`}
              className="relative text-muted-foreground hover:text-foreground"
            >
              {copied ? <Check className="size-3 text-green-600" /> : <Copy className="size-3" />}
            </button>
          </div>
          {d.description && (
            <p className="truncate text-xs text-muted-foreground">{d.description}</p>
          )}
        </div>

        <span className="text-sm font-semibold tabular-nums text-foreground">
          {isPercent ? `${d.discountValue}%` : `${d.discountValue}`}
        </span>

        <span className="hidden items-center gap-1 text-xs tabular-nums text-muted-foreground md:flex">
          <Users className="size-3" />
          {usageFraction}
        </span>

        <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize', STATUS_COLORS[status])}>
          {status}
        </span>

        {expanded ? (
          <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        )}
      </div>

      {expanded && (
        <div className="border-t border-border px-5 py-4">
          {loadingDetail ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : detail ? (
            <DiscountDetailPanel
              detail={detail}
              onEdit={onEdit}
              onDelete={onDelete}
              onToggleActive={onToggleActive}
            />
          ) : null}
        </div>
      )}
    </div>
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
          <button
            type="button"
            onClick={onEdit}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => onToggleActive(!d.isActive)}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            {d.isActive ? <ToggleRight className="size-3" /> : <ToggleLeft className="size-3" />}
            {d.isActive ? 'Deactivate' : 'Activate'}
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1 rounded-lg border border-destructive/30 px-3 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10"
          >
            <Trash2 className="size-3" />
            Delete
          </button>
        </div>
      </RequireRole>

      {detail.usage.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-foreground">Usage History</h3>
          <div className="rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="px-4 py-2 font-medium text-muted-foreground">User</th>
                  <th className="hidden px-4 py-2 font-medium text-muted-foreground md:table-cell">Order</th>
                  <th className="px-4 py-2 font-medium text-muted-foreground">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {detail.usage.map((u) => (
                  <tr key={u.id} className="hover:bg-muted/40">
                    <td className="px-4 py-2">
                      <p className="text-sm text-foreground">{u.userName || '—'}</p>
                      <p className="text-xs text-muted-foreground">{u.userEmail}</p>
                    </td>
                    <td className="hidden px-4 py-2 md:table-cell">
                      {u.orderNumber ? (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <ShoppingCart className="size-3" />
                          {u.orderNumber}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-xs tabular-nums text-muted-foreground">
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
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-sm font-medium text-foreground">{value}</p>
    </div>
  )
}
