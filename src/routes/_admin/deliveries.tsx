import { createFileRoute } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import {
  Search,
  ChevronDown,
  ChevronUp,
  Package,
  Truck,
  MapPin,
  Clock,
  Hash,
  FileText,
  AlertTriangle,
  CheckCircle,
  XCircle,
  ArrowRight,
  Calendar,
  User,
  Building2,
  History,
} from 'lucide-react'
import {
  getAdminDeliveries,
  getAdminDeliveryDetail,
  updateDeliveryStatus,
  updateDeliveryDetails,
  getDeliveryPartners,
  upsertDeliveryPartner,
  deleteDeliveryPartner,
} from '@/lib/admin-delivery.functions'
import { cn, formatRelativeDate } from '@/lib/utils'
import { RequireRole, useHasRole } from '@/components/admin/require-role'
import { toast } from '@/components/ui/sonner'

export const Route = createFileRoute('/_admin/deliveries')({
  loader: () => getAdminDeliveries({ data: {} }),
  component: DeliveriesPage,
})

type DeliveryRow = Awaited<
  ReturnType<typeof getAdminDeliveries>
>['deliveries'][number]
type DeliveryDetail = Awaited<ReturnType<typeof getAdminDeliveryDetail>>
type Partner = Awaited<ReturnType<typeof getDeliveryPartners>>[number]
type Address = Partial<
  Record<'name' | 'line1' | 'line2' | 'city' | 'state' | 'postalCode' | 'country' | 'phone', string>
>

const DELIVERY_STATUS_COLORS: Record<string, string> = {
  ordered: 'bg-yellow-100 text-yellow-800',
  in_production: 'bg-blue-100 text-blue-800',
  shipped: 'bg-purple-100 text-purple-800',
  delivered: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
}

function DeliveryStatusBadge({ status }: { status: string | null }) {
  const s = status ?? 'ordered'
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize',
        DELIVERY_STATUS_COLORS[s] ?? 'bg-muted text-muted-foreground',
      )}
    >
      {s.replace(/_/g, ' ')}
    </span>
  )
}

function DeliveriesPage() {
  const initialData = Route.useLoaderData()

  const [deliveriesList, setDeliveriesList] = useState<DeliveryRow[]>(
    initialData.deliveries,
  )
  const [total, setTotal] = useState(initialData.total)
  const [page, setPage] = useState(initialData.page)
  const [totalPages, setTotalPages] = useState(initialData.totalPages)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<DeliveryDetail | null>(null)
  const [partners, setPartners] = useState<Partner[] | null>(null)
  const [showPartners, setShowPartners] = useState(false)

  const fetchDeliveries = useCallback(
    async (opts?: { page?: number; status?: string }) => {
      setLoading(true)
      try {
        const result = await getAdminDeliveries({
          data: {
            page: opts?.page ?? 1,
            status:
              (opts?.status ?? statusFilter) !== 'all'
                ? (opts?.status ?? statusFilter)
                : undefined,
            search: search.trim() || undefined,
          },
        })
        setDeliveriesList(result.deliveries)
        setTotal(result.total)
        setPage(result.page)
        setTotalPages(result.totalPages)
      } finally {
        setLoading(false)
      }
    },
    [search, statusFilter],
  )

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setExpandedId(null)
    setDetail(null)
    fetchDeliveries({ page: 1 })
  }

  const handleStatusFilterChange = (value: string) => {
    setStatusFilter(value)
    setExpandedId(null)
    setDetail(null)
    fetchDeliveries({ status: value, page: 1 })
  }

  const toggleExpand = async (deliveryId: string) => {
    if (expandedId === deliveryId) {
      setExpandedId(null)
      setDetail(null)
      return
    }
    setExpandedId(deliveryId)
    const d = await getAdminDeliveryDetail({ data: { deliveryId } })
    setDetail(d)
  }

  const handleStatusChange = async (
    deliveryId: string,
    status: string,
    note?: string,
  ) => {
    await updateDeliveryStatus({ data: { deliveryId, status, note } })
    setDeliveriesList((prev) =>
      prev.map((d) =>
        d.id === deliveryId ? { ...d, status: status as DeliveryRow['status'] } : d,
      ),
    )
    if (detail?.delivery.id === deliveryId) {
      const refreshed = await getAdminDeliveryDetail({ data: { deliveryId } })
      setDetail(refreshed)
    }
  }

  const handleDetailsUpdate = async (
    deliveryId: string,
    updates: {
      trackingNumber?: string
      deliveryPartnerId?: string | null
      adminNotes?: string
      estimatedDeliveryDate?: string | null
    },
  ) => {
    await updateDeliveryDetails({ data: { deliveryId, ...updates } })
    const refreshed = await getAdminDeliveryDetail({ data: { deliveryId } })
    setDetail(refreshed)
    if (updates.trackingNumber !== undefined) {
      setDeliveriesList((prev) =>
        prev.map((d) =>
          d.id === deliveryId
            ? { ...d, trackingNumber: updates.trackingNumber ?? null }
            : d,
        ),
      )
    }
  }

  const loadPartners = async () => {
    if (!partners) {
      const p = await getDeliveryPartners()
      setPartners(p)
    }
    setShowPartners(true)
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-8 pb-8 pt-7">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Deliveries
          </h1>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {total}
          </span>
        </div>
        <button
          type="button"
          onClick={loadPartners}
          className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
        >
          <Building2 className="size-3.5" />
          Partners
        </button>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <form onSubmit={handleSearch} className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search recipient, tracking, order..."
            className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          />
        </form>

        <select
          value={statusFilter}
          onChange={(e) => handleStatusFilterChange(e.target.value)}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        >
          <option value="all">All statuses</option>
          <option value="ordered">Ordered</option>
          <option value="in_production">In Production</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      <div className="mt-5 space-y-1">
        {deliveriesList.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl bg-muted/40 py-16 text-center">
            <Truck className="size-8 text-muted-foreground/40" />
            <p className="mt-3 text-sm text-muted-foreground">
              No deliveries found.
            </p>
          </div>
        ) : (
          deliveriesList.map((delivery) => (
            <div key={delivery.id}>
              <DeliveryRowItem
                delivery={delivery}
                expanded={expandedId === delivery.id}
                onToggle={() => toggleExpand(delivery.id)}
              />
              {expandedId === delivery.id && detail && (
                <DeliveryDetailPanel
                  detail={detail}
                  onStatusChange={handleStatusChange}
                  onDetailsUpdate={handleDetailsUpdate}
                  partners={partners}
                  onLoadPartners={async () => {
                    const p = await getDeliveryPartners()
                    setPartners(p)
                    return p
                  }}
                />
              )}
            </div>
          ))
        )}
      </div>

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-4">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => {
              setExpandedId(null)
              setDetail(null)
              fetchDeliveries({ page: page - 1 })
            }}
            className="rounded-full border border-border bg-background px-4 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            Previous
          </button>
          <span className="text-xs tabular-nums text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => {
              setExpandedId(null)
              setDetail(null)
              fetchDeliveries({ page: page + 1 })
            }}
            className="rounded-full border border-border bg-background px-4 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}

      {showPartners && (
        <PartnersPanel
          partners={partners ?? []}
          onClose={() => setShowPartners(false)}
          onRefresh={async () => {
            const p = await getDeliveryPartners()
            setPartners(p)
          }}
        />
      )}
    </div>
  )
}

function DeliveryRowItem({
  delivery,
  expanded,
  onToggle,
}: {
  delivery: DeliveryRow
  expanded: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        'flex w-full items-center gap-4 rounded-xl border px-5 py-3.5 text-left transition-colors',
        expanded
          ? 'border-ring bg-muted/60'
          : 'border-border bg-card hover:bg-muted/40',
      )}
    >
      <div className="flex size-9 items-center justify-center rounded-full bg-muted ring-1 ring-border">
        <Truck className="size-4 text-muted-foreground" />
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {delivery.recipientName}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          Order: {delivery.orderNumber ?? delivery.orderId.slice(0, 8)}
          {delivery.partnerName && (
            <span> &middot; {delivery.partnerName}</span>
          )}
        </p>
      </div>

      <div className="hidden items-center gap-2 sm:flex">
        {delivery.trackingNumber && (
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            {delivery.trackingNumber}
          </span>
        )}
        <DeliveryStatusBadge status={delivery.status} />
      </div>

      <span className="hidden text-[11px] tabular-nums text-muted-foreground lg:block">
        {formatRelativeDate(delivery.createdAt)}
      </span>

      {expanded ? (
        <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
      ) : (
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      )}
    </button>
  )
}

function DeliveryDetailPanel({
  detail,
  onStatusChange,
  onDetailsUpdate,
  partners,
  onLoadPartners,
}: {
  detail: DeliveryDetail
  onStatusChange: (
    deliveryId: string,
    status: string,
    note?: string,
  ) => Promise<void>
  onDetailsUpdate: (
    deliveryId: string,
    updates: {
      trackingNumber?: string
      deliveryPartnerId?: string | null
      adminNotes?: string
      estimatedDeliveryDate?: string | null
    },
  ) => Promise<void>
  partners: Partner[] | null
  onLoadPartners: () => Promise<Partner[]>
}) {
  const { delivery, history, allowedTransitions } = detail
  const canEdit = useHasRole('admin')

  return (
    <div className="mb-2 ml-5 rounded-b-xl border border-t-0 border-border bg-card px-6 py-5">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-5">
          <DeliverySummarySection delivery={delivery} />
          <DeliveryAddressSection
            address={delivery.deliveryAddress as Address | null}
          />
          <TrackingSection
            delivery={delivery}
            partners={partners}
            onLoadPartners={onLoadPartners}
            onUpdate={onDetailsUpdate}
          />
        </div>

        <div className="space-y-5">
          <StatusActionsSection
            delivery={delivery}
            allowedTransitions={canEdit ? allowedTransitions : []}
            onStatusChange={onStatusChange}
          />
          <StatusHistorySection history={history} />
          <AdminNotesSection delivery={delivery} onUpdate={onDetailsUpdate} />
        </div>
      </div>
    </div>
  )
}

function DeliverySummarySection({
  delivery,
}: {
  delivery: DeliveryDetail['delivery']
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">
        Delivery Summary
      </h3>
      <div className="mt-2 space-y-1.5 text-sm">
        <InfoRow
          icon={User}
          label="Recipient"
          value={delivery.recipientName}
        />
        <InfoRow
          icon={Hash}
          label="Order"
          value={delivery.orderNumber ?? delivery.orderId}
        />
        {delivery.partnerName && (
          <InfoRow
            icon={Building2}
            label="Partner"
            value={delivery.partnerName}
          />
        )}
        {delivery.assignedToName && (
          <InfoRow
            icon={User}
            label="Assigned to"
            value={delivery.assignedToName}
          />
        )}
        <InfoRow
          icon={Clock}
          label="Created"
          value={
            delivery.createdAt
              ? new Date(delivery.createdAt).toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })
              : '—'
          }
        />
        {delivery.estimatedDeliveryDate && (
          <InfoRow
            icon={Calendar}
            label="Est. delivery"
            value={new Date(
              delivery.estimatedDeliveryDate,
            ).toLocaleDateString('en-US', {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          />
        )}
        {delivery.actualDeliveryDate && (
          <InfoRow
            icon={CheckCircle}
            label="Delivered"
            value={new Date(
              delivery.actualDeliveryDate,
            ).toLocaleDateString('en-US', {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          />
        )}
      </div>
    </div>
  )
}

function DeliveryAddressSection({
  address,
}: {
  address: Address | null
}) {
  if (!address) return null

  return (
    <div>
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <MapPin className="size-3.5" />
        Delivery Address
      </h3>
      <div className="mt-2 rounded-lg bg-muted/50 p-3 text-xs text-foreground">
        {address.name && <p className="font-medium">{address.name}</p>}
        {address.line1 && <p>{address.line1}</p>}
        {address.line2 && <p>{address.line2}</p>}
        <p>
          {[address.city, address.state, address.postalCode]
            .filter(Boolean)
            .join(', ')}
        </p>
        {address.country && <p>{address.country}</p>}
        {address.phone && (
          <p className="mt-1 text-muted-foreground">{address.phone}</p>
        )}
      </div>
    </div>
  )
}

function TrackingSection({
  delivery,
  partners,
  onLoadPartners,
  onUpdate,
}: {
  delivery: DeliveryDetail['delivery']
  partners: Partner[] | null
  onLoadPartners: () => Promise<Partner[]>
  onUpdate: (
    deliveryId: string,
    updates: {
      trackingNumber?: string
      deliveryPartnerId?: string | null
      estimatedDeliveryDate?: string | null
    },
  ) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [trackingNumber, setTrackingNumber] = useState(
    delivery.trackingNumber ?? '',
  )
  const [partnerId, setPartnerId] = useState(
    delivery.deliveryPartnerId ?? '',
  )
  const [estDate, setEstDate] = useState(
    delivery.estimatedDeliveryDate
      ? new Date(delivery.estimatedDeliveryDate).toISOString().slice(0, 10)
      : '',
  )
  const [saving, setSaving] = useState(false)
  const [localPartners, setLocalPartners] = useState(partners)

  const handleEdit = async () => {
    if (!localPartners && !partners) {
      const p = await onLoadPartners()
      setLocalPartners(p)
    } else if (partners && !localPartners) {
      setLocalPartners(partners)
    }
    setEditing(true)
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await onUpdate(delivery.id, {
        trackingNumber,
        deliveryPartnerId: partnerId || null,
        estimatedDeliveryDate: estDate || null,
      })
      setEditing(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the tracking details')
    } finally {
      setSaving(false)
    }
  }

  const activePartners = (localPartners ?? partners ?? []).filter(
    (p) => p.isActive,
  )

  return (
    <div>
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <Truck className="size-3.5" />
        Tracking & Partner
      </h3>

      {!editing ? (
        <div className="mt-2">
          <div className="space-y-1 text-xs">
            {delivery.trackingNumber ? (
              <p className="text-foreground">
                <span className="text-muted-foreground">Tracking:</span>{' '}
                <span className="font-mono">{delivery.trackingNumber}</span>
              </p>
            ) : (
              <p className="text-muted-foreground">No tracking number</p>
            )}
          </div>
          {delivery.status !== 'delivered' && delivery.status !== 'failed' && (
            <RequireRole>
              <button
                type="button"
                onClick={handleEdit}
                className="mt-2 rounded-md border border-border px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
              >
                Edit Tracking
              </button>
            </RequireRole>
          )}
        </div>
      ) : (
        <div className="mt-2 space-y-2 rounded-lg bg-muted/50 p-3">
          <div>
            <label className="text-[11px] text-muted-foreground">
              Tracking Number
            </label>
            <input
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              placeholder="Enter tracking number"
              className="mt-0.5 h-7 w-full rounded-md border border-border bg-background px-2 text-xs font-mono text-foreground"
            />
          </div>
          <div>
            <label className="text-[11px] text-muted-foreground">
              Delivery Partner
            </label>
            <select
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
              className="mt-0.5 h-7 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground"
            >
              <option value="">No partner</option>
              {activePartners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] text-muted-foreground">
              Estimated Delivery Date
            </label>
            <input
              type="date"
              value={estDate}
              onChange={(e) => setEstDate(e.target.value)}
              className="mt-0.5 h-7 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="rounded-md bg-foreground px-3 py-1 text-[11px] font-medium text-background transition-colors hover:bg-foreground/90 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-md border border-border px-3 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function StatusActionsSection({
  delivery,
  allowedTransitions,
  onStatusChange,
}: {
  delivery: DeliveryDetail['delivery']
  allowedTransitions: string[]
  onStatusChange: (
    deliveryId: string,
    status: string,
    note?: string,
  ) => Promise<void>
}) {
  const [acting, setActing] = useState(false)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [statusNote, setStatusNote] = useState('')

  const handleTransition = async (status: string) => {
    setActing(true)
    try {
      await onStatusChange(delivery.id, status, statusNote.trim() || undefined)
      setConfirming(null)
      setStatusNote('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not change the status')
    } finally {
      setActing(false)
    }
  }

  const STATUS_ICONS: Record<string, typeof CheckCircle> = {
    in_production: Package,
    shipped: Truck,
    delivered: CheckCircle,
    failed: XCircle,
  }

  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">
        Delivery Status
      </h3>
      <div className="mt-2">
        <DeliveryStatusBadge status={delivery.status} />

        {allowedTransitions.length > 0 && (
          <div className="mt-3 space-y-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">
              Transition to:
            </p>
            {allowedTransitions.map((status) => {
              const Icon = STATUS_ICONS[status] ?? ArrowRight
              const isDanger = status === 'failed'

              if (confirming === status) {
                return (
                  <div
                    key={status}
                    className={cn(
                      'space-y-2 rounded-lg border p-2',
                      isDanger
                        ? 'border-red-200 bg-red-50'
                        : 'border-amber-200 bg-amber-50',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle
                        className={cn(
                          'size-3.5',
                          isDanger ? 'text-red-600' : 'text-amber-600',
                        )}
                      />
                      <span className="flex-1 text-[11px] text-foreground">
                        {isDanger
                          ? 'Mark as failed?'
                          : `Move to ${status.replace(/_/g, ' ')}?`}
                      </span>
                    </div>
                    <input
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="Optional note..."
                      className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => handleTransition(status)}
                        className={cn(
                          'rounded-md px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-50',
                          isDanger
                            ? 'bg-red-600 hover:bg-red-700'
                            : 'bg-blue-600 hover:bg-blue-700',
                        )}
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirming(null)
                          setStatusNote('')
                        }}
                        className="rounded-md border border-border px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )
              }

              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setConfirming(status)}
                  disabled={acting}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors disabled:opacity-50',
                    isDanger
                      ? 'border-red-200 text-red-700 hover:bg-red-50'
                      : 'border-border text-foreground hover:bg-muted',
                  )}
                >
                  <Icon className="size-3.5" />
                  <span className="capitalize">
                    {status.replace(/_/g, ' ')}
                  </span>
                  <ArrowRight className="ml-auto size-3 text-muted-foreground" />
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function StatusHistorySection({
  history,
}: {
  history: DeliveryDetail['history']
}) {
  if (history.length === 0) return null

  return (
    <div>
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <History className="size-3.5" />
        Status History
      </h3>
      <div className="mt-2 space-y-1">
        {history.map((entry) => (
          <div
            key={entry.id}
            className="flex items-start gap-2 rounded-lg border border-border p-2"
          >
            <div className="mt-0.5">
              <DeliveryStatusBadge status={entry.status} />
            </div>
            <div className="min-w-0 flex-1">
              {entry.note && (
                <p className="text-xs text-foreground">{entry.note}</p>
              )}
              <p className="text-[10px] text-muted-foreground">
                {entry.changedByName ?? 'System'} &middot;{' '}
                {entry.createdAt
                  ? formatRelativeDate(entry.createdAt)
                  : '—'}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function AdminNotesSection({
  delivery,
  onUpdate,
}: {
  delivery: DeliveryDetail['delivery']
  onUpdate: (
    deliveryId: string,
    updates: { adminNotes?: string },
  ) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [notes, setNotes] = useState(delivery.adminNotes ?? '')
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    setSaving(true)
    try {
      await onUpdate(delivery.id, { adminNotes: notes })
      setEditing(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the note')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <FileText className="size-3.5" />
        Admin Notes
      </h3>
      {!editing ? (
        <div className="mt-2">
          {delivery.adminNotes ? (
            <p className="rounded-lg bg-muted/50 p-3 text-xs whitespace-pre-wrap text-foreground">
              {delivery.adminNotes}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">No admin notes.</p>
          )}
          <RequireRole>
            <button
              type="button"
              onClick={() => {
                setNotes(delivery.adminNotes ?? '')
                setEditing(true)
              }}
              className="mt-2 rounded-md border border-border px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
            >
              {delivery.adminNotes ? 'Edit' : 'Add Note'}
            </button>
          </RequireRole>
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={4}
            placeholder="Add admin notes about this delivery..."
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="rounded-md bg-foreground px-3 py-1 text-[11px] font-medium text-background transition-colors hover:bg-foreground/90 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-md border border-border px-3 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function PartnersPanel({
  partners,
  onClose,
  onRefresh,
}: {
  partners: Partner[]
  onClose: () => void
  onRefresh: () => Promise<void>
}) {
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [saving, setSaving] = useState(false)

  const resetForm = () => {
    setName('')
    setEmail('')
    setPhone('')
    setAdding(false)
    setEditingId(null)
  }

  const startEdit = (partner: Partner) => {
    setEditingId(partner.id)
    setName(partner.name)
    setEmail(partner.contactEmail ?? '')
    setPhone(partner.contactPhone ?? '')
    setAdding(false)
  }

  const handleSave = async (id?: string) => {
    if (!name.trim()) return
    setSaving(true)
    try {
      await upsertDeliveryPartner({
        data: {
          id,
          name: name.trim(),
          contactEmail: email.trim() || undefined,
          contactPhone: phone.trim() || undefined,
        },
      })
      await onRefresh()
      resetForm()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the partner')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (partner: Partner) => {
    await upsertDeliveryPartner({
      data: {
        id: partner.id,
        name: partner.name,
        isActive: !partner.isActive,
      },
    })
    await onRefresh()
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteDeliveryPartner({ data: { id } })
      await onRefresh()
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="mx-4 max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-lg">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">
            Delivery Partners
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground hover:bg-muted"
          >
            Close
          </button>
        </div>

        <div className="mt-4 space-y-2">
          {partners.map((partner) => (
            <div
              key={partner.id}
              className="rounded-lg border border-border p-3"
            >
              {editingId === partner.id ? (
                <PartnerForm
                  name={name}
                  email={email}
                  phone={phone}
                  onNameChange={setName}
                  onEmailChange={setEmail}
                  onPhoneChange={setPhone}
                  saving={saving}
                  onSave={() => handleSave(partner.id)}
                  onCancel={resetForm}
                />
              ) : (
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {partner.name}
                      {!partner.isActive && (
                        <span className="ml-2 rounded-full bg-gray-200 px-1.5 py-0.5 text-[10px] font-medium text-gray-600">
                          Inactive
                        </span>
                      )}
                    </p>
                    <div className="mt-0.5 flex gap-3 text-[11px] text-muted-foreground">
                      {partner.contactEmail && (
                        <span>{partner.contactEmail}</span>
                      )}
                      {partner.contactPhone && (
                        <span>{partner.contactPhone}</span>
                      )}
                    </div>
                  </div>
                  <RequireRole>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(partner)}
                        className={cn(
                          'rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                          partner.isActive
                            ? 'text-amber-700 hover:bg-amber-50'
                            : 'text-green-700 hover:bg-green-50',
                        )}
                      >
                        {partner.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(partner)}
                        className="rounded-md px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(partner.id)}
                        className="rounded-md px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </div>
                  </RequireRole>
                </div>
              )}
            </div>
          ))}

          {partners.length === 0 && !adding && (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No delivery partners yet.
            </p>
          )}
        </div>

        {adding ? (
          <div className="mt-3 rounded-lg border border-border p-3">
            <PartnerForm
              name={name}
              email={email}
              phone={phone}
              onNameChange={setName}
              onEmailChange={setEmail}
              onPhoneChange={setPhone}
              saving={saving}
              onSave={() => handleSave()}
              onCancel={resetForm}
            />
          </div>
        ) : (
          <RequireRole>
            <button
              type="button"
              onClick={() => {
                resetForm()
                setAdding(true)
              }}
              className="mt-3 w-full rounded-lg border border-dashed border-border py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted"
            >
              + Add Partner
            </button>
          </RequireRole>
        )}
      </div>
    </div>
  )
}

function PartnerForm({
  name,
  email,
  phone,
  onNameChange,
  onEmailChange,
  onPhoneChange,
  saving,
  onSave,
  onCancel,
}: {
  name: string
  email: string
  phone: string
  onNameChange: (v: string) => void
  onEmailChange: (v: string) => void
  onPhoneChange: (v: string) => void
  saving: boolean
  onSave: () => void
  onCancel: () => void
}) {
  return (
    <div className="space-y-2">
      <input
        value={name}
        onChange={(e) => onNameChange(e.target.value)}
        placeholder="Partner name *"
        className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground"
      />
      <div className="flex gap-2">
        <input
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder="Email"
          className="h-7 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground"
        />
        <input
          value={phone}
          onChange={(e) => onPhoneChange(e.target.value)}
          placeholder="Phone"
          className="h-7 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground"
        />
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={saving || !name.trim()}
          onClick={onSave}
          className="rounded-md bg-foreground px-3 py-1 text-[11px] font-medium text-background transition-colors hover:bg-foreground/90 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-border px-3 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Hash
  label: string
  value: string
}) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="size-3.5 text-muted-foreground" />
      <span className="text-xs text-muted-foreground">{label}:</span>
      <span className="text-xs text-foreground">{value}</span>
    </div>
  )
}
