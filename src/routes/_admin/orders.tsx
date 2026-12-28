import { createFileRoute } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import {
  Search,
  ChevronDown,
  ChevronUp,
  Package,
  CreditCard,
  Truck,
  MapPin,
  Clock,
  Hash,
  FileText,
  AlertTriangle,
  CheckCircle,
  XCircle,
  ArrowRight,
  RotateCcw,
} from 'lucide-react'
import {
  getAdminOrders,
  getAdminOrderDetail,
  updateOrderStatus,
  updateOrderItemFulfillment,
  cancelOrder,
  initiateRefund,
  updateOrderNotes,
} from '@/lib/admin-orders.functions'
import { cn, formatRelativeDate, formatPrice } from '@/lib/utils'
import { RequireRole, useHasRole } from '@/components/admin/require-role'
import { withCode } from '@/components/admin/confirm-code'
import { toast } from '@/components/ui/sonner'

export const Route = createFileRoute('/_admin/orders')({
  loader: () => getAdminOrders({ data: {} }),
  component: OrdersPage,
})

type OrderRow = Awaited<ReturnType<typeof getAdminOrders>>['orders'][number]
type OrderDetail = Awaited<ReturnType<typeof getAdminOrderDetail>>
type Address = Partial<
  Record<'name' | 'address' | 'line1' | 'line2' | 'city' | 'area' | 'state' | 'postalCode' | 'country' | 'phone', string>
>

function OrdersPage() {
  const initialData = Route.useLoaderData()

  const [ordersList, setOrdersList] = useState<OrderRow[]>(initialData.orders)
  const [total, setTotal] = useState(initialData.total)
  const [page, setPage] = useState(initialData.page)
  const [totalPages, setTotalPages] = useState(initialData.totalPages)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<OrderDetail | null>(null)

  const fetchOrders = useCallback(
    async (opts?: { page?: number; status?: string }) => {
      setLoading(true)
      try {
        const result = await getAdminOrders({
          data: {
            page: opts?.page ?? 1,
            status: (opts?.status ?? statusFilter) !== 'all' ? (opts?.status ?? statusFilter) : undefined,
            search: search.trim() || undefined,
          },
        })
        setOrdersList(result.orders)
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
    fetchOrders({ page: 1 })
  }

  const handleStatusFilterChange = (value: string) => {
    setStatusFilter(value)
    setExpandedId(null)
    setDetail(null)
    fetchOrders({ status: value, page: 1 })
  }

  const toggleExpand = async (orderId: string) => {
    if (expandedId === orderId) {
      setExpandedId(null)
      setDetail(null)
      return
    }
    setExpandedId(orderId)
    const d = await getAdminOrderDetail({ data: { orderId } })
    setDetail(d)
  }

  const handleStatusChange = async (orderId: string, status: string) => {
    await updateOrderStatus({ data: { orderId, status } })
    setOrdersList((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: status as OrderRow['status'] } : o)),
    )
    if (detail?.order.id === orderId) {
      const refreshed = await getAdminOrderDetail({ data: { orderId } })
      setDetail(refreshed)
    }
  }

  const handleItemFulfillment = async (
    itemId: string,
    fulfillmentStatus: string,
    trackingNumber?: string,
    carrier?: string,
  ) => {
    await updateOrderItemFulfillment({
      data: { itemId, fulfillmentStatus, trackingNumber, carrier },
    })
    if (detail) {
      const refreshed = await getAdminOrderDetail({
        data: { orderId: detail.order.id },
      })
      setDetail(refreshed)
    }
  }

  const handleRefund = async (
    paymentId: string,
    amount: string,
    reason: string,
    type: 'full' | 'partial',
  ) => {
    if (!detail) return
    await withCode(() => initiateRefund({
      data: { orderId: detail.order.id, paymentId, amount, reason, type },
    }))
    await refreshDetail(detail.order.id)
  }

  const handleCancel = async (reason: string, refund?: 'full' | 'none') => {
    if (!detail) return
    const result = await withCode(() => cancelOrder({ data: { orderId: detail.order.id, reason, refund } }))
    toast.success(
      result.refund === 'pending' ? 'Order cancelled. The refund is on its way.' : 'Order cancelled',
    )
    await refreshDetail(detail.order.id)
  }

  const refreshDetail = async (orderId: string) => {
    const refreshed = await getAdminOrderDetail({ data: { orderId } })
    setDetail(refreshed)
    setOrdersList((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: refreshed.order.status,
              paymentStatus: refreshed.order.paymentStatus,
            }
          : o,
      ),
    )
  }

  const handleNotesUpdate = async (orderId: string, notes: string) => {
    await updateOrderNotes({ data: { orderId, notes } })
    if (detail?.order.id === orderId) {
      setDetail({
        ...detail,
        order: { ...detail.order, notesInternal: notes },
      })
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-8 pb-8 pt-7">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Orders
          </h1>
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
            placeholder="Search order number, customer..."
            className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          />
        </form>

        <select
          value={statusFilter}
          onChange={(e) => handleStatusFilterChange(e.target.value)}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        >
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="processing">Processing</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
          <option value="refunded">Refunded</option>
        </select>
      </div>

      <div className="mt-5 space-y-1">
        {ordersList.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl bg-muted/40 py-16 text-center">
            <Package className="size-8 text-muted-foreground/40" />
            <p className="mt-3 text-sm text-muted-foreground">
              No orders found.
            </p>
          </div>
        ) : (
          ordersList.map((order) => (
            <div key={order.id}>
              <OrderRowItem
                order={order}
                expanded={expandedId === order.id}
                onToggle={() => toggleExpand(order.id)}
              />
              {expandedId === order.id && detail && (
                <OrderDetailPanel
                  detail={detail}
                  onStatusChange={handleStatusChange}
                  onItemFulfillment={handleItemFulfillment}
                  onRefund={handleRefund}
                  onNotesUpdate={handleNotesUpdate}
                  onCancel={handleCancel}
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
              fetchOrders({ page: page - 1 })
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
              fetchOrders({ page: page + 1 })
            }}
            className="rounded-full border border-border bg-background px-4 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  confirmed: 'bg-blue-100 text-blue-800',
  processing: 'bg-indigo-100 text-indigo-800',
  shipped: 'bg-purple-100 text-purple-800',
  delivered: 'bg-green-100 text-green-800',
  cancelled: 'bg-red-100 text-red-800',
  refunded: 'bg-gray-200 text-gray-700',
}

const PAYMENT_STATUS_COLORS: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  completed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  refunded: 'bg-gray-200 text-gray-700',
  partially_refunded: 'bg-amber-100 text-amber-800',
}

function StatusBadge({ status }: { status: string | null }) {
  const s = status ?? 'pending'
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize',
        STATUS_COLORS[s] ?? 'bg-muted text-muted-foreground',
      )}
    >
      {s.replace('_', ' ')}
    </span>
  )
}

/** Paid for, but the recipient hasn't claimed it and said where it goes. */
const waitingForAddress = (order: { awaitingAddress: boolean; status: string | null }) =>
  order.awaitingAddress && order.status !== 'cancelled' && order.status !== 'refunded'

function WaitingForAddressBadge() {
  return (
    <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
      Waiting for address
    </span>
  )
}

function PaymentBadge({ status }: { status: string | null }) {
  const s = status ?? 'pending'
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize',
        PAYMENT_STATUS_COLORS[s] ?? 'bg-muted text-muted-foreground',
      )}
    >
      {s.replace('_', ' ')}
    </span>
  )
}

function OrderRowItem({
  order,
  expanded,
  onToggle,
}: {
  order: OrderRow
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
        <Package className="size-4 text-muted-foreground" />
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {order.orderNumber || order.id.slice(0, 8)}
          <span className="ml-2 text-xs text-muted-foreground">
            {order.itemCount} item{order.itemCount !== 1 ? 's' : ''}
          </span>
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {order.userName ?? 'Unknown'} &middot; {order.userEmail}
        </p>
      </div>

      <div className="hidden items-center gap-2 sm:flex">
        {waitingForAddress(order) && <WaitingForAddressBadge />}
        <StatusBadge status={order.status} />
        <PaymentBadge status={order.paymentStatus} />
      </div>

      <span className="hidden text-sm font-semibold tabular-nums text-foreground md:block">
        {formatPrice(order.total ?? '0', order.currencyCode ?? 'NGN')}
      </span>

      <span className="hidden text-[11px] tabular-nums text-muted-foreground lg:block">
        {formatRelativeDate(order.createdAt)}
      </span>

      {expanded ? (
        <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
      ) : (
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      )}
    </button>
  )
}

function OrderDetailPanel({
  detail,
  onStatusChange,
  onItemFulfillment,
  onRefund,
  onNotesUpdate,
  onCancel,
}: {
  detail: OrderDetail
  onCancel: (reason: string, refund?: 'full' | 'none') => Promise<void>
  onStatusChange: (orderId: string, status: string) => Promise<void>
  onItemFulfillment: (
    itemId: string,
    fulfillmentStatus: string,
    trackingNumber?: string,
    carrier?: string,
  ) => Promise<void>
  onRefund: (
    paymentId: string,
    amount: string,
    reason: string,
    type: 'full' | 'partial',
  ) => Promise<void>
  onNotesUpdate: (orderId: string, notes: string) => Promise<void>
}) {
  const { order, items, payments, allowedTransitions, canCancel, isPaid } = detail
  const canEdit = useHasRole('admin')

  return (
    <div className="mb-2 ml-5 rounded-b-xl border border-t-0 border-border bg-card px-6 py-5">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left column */}
        <div className="space-y-5">
          <OrderSummarySection order={order} />
          {waitingForAddress(order) ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <strong className="font-semibold">Waiting for the address.</strong> The sender didn’t know it, so the recipient adds it when they claim the gift. Don’t ship this yet.
            </p>
          ) : (
            <ShippingAddressSection
              address={order.shippingAddress as Address | null}
            />
          )}
          <LineItemsSection items={items} onItemFulfillment={onItemFulfillment} currency={order.currencyCode ?? 'NGN'} />
        </div>

        {/* Right column */}
        <div className="space-y-5">
          <StatusActionsSection
            order={order}
            allowedTransitions={canEdit ? allowedTransitions : []}
            onStatusChange={onStatusChange}
          />
          {canEdit && canCancel && <CancelOrderSection key={order.id} isPaid={isPaid} onCancel={onCancel} />}
          <PaymentHistorySection
            payments={payments}
            onRefund={onRefund}
          />
          <InternalNotesSection order={order} onNotesUpdate={onNotesUpdate} />
        </div>
      </div>
    </div>
  )
}

function OrderSummarySection({
  order,
}: {
  order: OrderDetail['order']
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">Order Summary</h3>
      <div className="mt-2 space-y-1.5 text-sm">
        <InfoRow icon={Hash} label="Order" value={order.orderNumber ?? '—'} />
        <InfoRow
          icon={Clock}
          label="Created"
          value={
            order.createdAt
              ? new Date(order.createdAt).toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })
              : '—'
          }
        />
        <div className="mt-3 rounded-lg bg-muted/50 p-3">
          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="text-foreground">
                {formatPrice(order.subtotal ?? '0', order.currencyCode ?? 'NGN')}
              </span>
            </div>
            {Number(order.shippingCost ?? 0) > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Shipping</span>
                <span className="text-foreground">
                  {formatPrice(order.shippingCost ?? '0', order.currencyCode ?? 'NGN')}
                </span>
              </div>
            )}
            {Number(order.discountAmount ?? 0) > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span className="text-green-600">
                  -{formatPrice(order.discountAmount ?? '0', order.currencyCode ?? 'NGN')}
                </span>
              </div>
            )}
            <div className="flex justify-between border-t border-border pt-1 font-semibold">
              <span className="text-foreground">Total</span>
              <span className="text-foreground">
                {formatPrice(order.total ?? '0', order.currencyCode ?? 'NGN')}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function ShippingAddressSection({
  address,
}: {
  address: Address | null
}) {
  if (!address) return null

  return (
    <div>
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <MapPin className="size-3.5" />
        Shipping Address
      </h3>
      <div className="mt-2 rounded-lg bg-muted/50 p-3 text-xs text-foreground">
        {address.name && <p className="font-medium">{address.name}</p>}
        {/* The app saves the street as `address`; older orders used line1. */}
        {(address.address ?? address.line1) && <p>{address.address ?? address.line1}</p>}
        {address.line2 && <p>{address.line2}</p>}
        <p>
          {[address.city, address.area, address.state, address.postalCode]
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

function LineItemsSection({
  items,
  onItemFulfillment,
  currency,
}: {
  items: OrderDetail['items']
  onItemFulfillment: (
    itemId: string,
    fulfillmentStatus: string,
    trackingNumber?: string,
    carrier?: string,
  ) => Promise<void>
  currency: string
}) {
  return (
    <div>
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <Package className="size-3.5" />
        Line Items ({items.length})
      </h3>
      <div className="mt-2 space-y-2">
        {items.map((item) => (
          <LineItemCard
            key={item.id}
            item={item}
            currency={currency}
            onFulfillment={onItemFulfillment}
          />
        ))}
      </div>
    </div>
  )
}

function LineItemCard({
  item,
  currency,
  onFulfillment,
}: {
  item: OrderDetail['items'][number]
  currency: string
  onFulfillment: (
    itemId: string,
    fulfillmentStatus: string,
    trackingNumber?: string,
    carrier?: string,
  ) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [trackingNumber, setTrackingNumber] = useState(
    item.trackingNumber ?? '',
  )
  const [carrier, setCarrier] = useState(item.carrier ?? '')
  const [saving, setSaving] = useState(false)

  const itemName =
    item.itemType === 'gift_card'
      ? item.giftCardName ?? 'Gift Card'
      : item.itemType === 'physical_nod'
        ? 'Copy of the nod (see internal note)'
      : item.productName ?? 'Product'

  const itemSku =
    item.variantSku ?? item.productSku

  const handleSaveTracking = async (newStatus: string) => {
    setSaving(true)
    try {
      await onFulfillment(item.id, newStatus, trackingNumber, carrier)
      setEditing(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the item')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-lg border border-border p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-xs font-medium text-foreground">
              {itemName}
              {item.variantName && (
                <span className="ml-1 text-muted-foreground">
                  ({item.variantName})
                </span>
              )}
            </p>
            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground capitalize">
              {item.itemType?.replace('_', ' ')}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-3 text-[11px] text-muted-foreground">
            {itemSku && <span>SKU: {itemSku}</span>}
            <span>Qty: {item.quantity}</span>
            <span>
              {formatPrice(item.unitPrice ?? '0', currency)} each
            </span>
            <span className="font-medium text-foreground">
              {formatPrice(item.totalPrice ?? '0', currency)}
            </span>
          </div>
        </div>
        <StatusBadge status={item.fulfillmentStatus} />
      </div>

      {item.trackingNumber && !editing && (
        <div className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
          <Truck className="size-3" />
          {item.carrier && <span>{item.carrier}:</span>}
          <span className="font-mono">{item.trackingNumber}</span>
        </div>
      )}

      {!editing &&
        item.fulfillmentStatus !== 'delivered' &&
        item.fulfillmentStatus !== 'cancelled' &&
        item.fulfillmentStatus !== 'refunded' && (
          <div className="mt-2 flex gap-2">
            <RequireRole>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="rounded-md border border-border px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Truck className="mr-1 inline size-3" />
                {item.fulfillmentStatus === 'shipped'
                  ? 'Mark Delivered'
                  : 'Update Fulfillment'}
              </button>
            </RequireRole>
          </div>
        )}

      {editing && (
        <div className="mt-3 space-y-2 rounded-lg bg-muted/50 p-3">
          {item.fulfillmentStatus !== 'shipped' && (
            <>
              <div className="flex gap-2">
                <input
                  value={carrier}
                  onChange={(e) => setCarrier(e.target.value)}
                  placeholder="Carrier (e.g. DHL, FedEx)"
                  className="h-7 flex-1 rounded-md border border-border bg-background px-2 text-xs text-foreground"
                />
                <input
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="Tracking number"
                  className="h-7 flex-1 rounded-md border border-border bg-background px-2 text-xs font-mono text-foreground"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveTracking('shipped')}
                  className="rounded-md bg-purple-600 px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-purple-700 disabled:opacity-50"
                >
                  Mark Shipped
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-md border border-border px-3 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Cancel
                </button>
              </div>
            </>
          )}
          {item.fulfillmentStatus === 'shipped' && (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveTracking('delivered')}
                className="rounded-md bg-green-600 px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-green-700 disabled:opacity-50"
              >
                <CheckCircle className="mr-1 inline size-3" />
                Mark Delivered
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-md border border-border px-3 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function StatusActionsSection({
  order,
  allowedTransitions,
  onStatusChange,
}: {
  order: OrderDetail['order']
  allowedTransitions: string[]
  onStatusChange: (orderId: string, status: string) => Promise<void>
}) {
  const [acting, setActing] = useState(false)
  const [confirming, setConfirming] = useState<string | null>(null)

  const handleTransition = async (status: string) => {
    setActing(true)
    try {
      await onStatusChange(order.id, status)
      setConfirming(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not change the status')
    } finally {
      setActing(false)
    }
  }

  const STATUS_ICONS: Record<string, typeof CheckCircle> = {
    confirmed: CheckCircle,
    processing: Package,
    shipped: Truck,
    delivered: CheckCircle,
  }

  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">Order Status</h3>
      <div className="mt-2">
        <div className="flex items-center gap-2">
          <StatusBadge status={order.status} />
          <PaymentBadge status={order.paymentStatus} />
        </div>

        {allowedTransitions.length > 0 && (
          <div className="mt-3 space-y-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">
              Transition to:
            </p>
            {allowedTransitions.map((status) => {
              const Icon = STATUS_ICONS[status] ?? ArrowRight

              if (confirming === status) {
                return (
                  <div
                    key={status}
                    className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2"
                  >
                    <AlertTriangle className="size-3.5 text-amber-600" />
                    <span className="flex-1 text-[11px] text-foreground">Move to {status}?</span>
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => handleTransition(status)}
                      className="rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirming(null)}
                      className="rounded-md border border-border px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
                    >
                      Cancel
                    </button>
                  </div>
                )
              }

              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setConfirming(status)}
                  disabled={acting}
                  className="flex w-full items-center gap-2 rounded-lg border border-border px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                >
                  <Icon className="size-3.5" />
                  <span className="capitalize">{status}</span>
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

function CancelOrderSection({
  isPaid,
  onCancel,
}: {
  isPaid: boolean
  onCancel: (reason: string, refund?: 'full' | 'none') => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [refund, setRefund] = useState<'full' | 'none' | null>(null)
  const [saving, setSaving] = useState(false)

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-left text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
      >
        <XCircle className="size-3.5" />
        Cancel order
      </button>
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await onCancel(reason, isPaid ? refund ?? undefined : undefined)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel the order')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-foreground">
      <p>
        {isPaid
          ? 'This order is paid. Its stock and discount are given back either way.'
          : 'Nothing has been paid. Stock, the discount and any wallet credit used are given back.'}
      </p>
      {isPaid && (
        <fieldset className="space-y-1.5">
          <legend className="mb-1.5 font-medium">What about the money?</legend>
          <label className="flex items-start gap-2">
            <input type="radio" name="refund" required checked={refund === 'full'} onChange={() => setRefund('full')} className="mt-0.5" />
            Refund everything, including any wallet credit used
          </label>
          <label className="flex items-start gap-2">
            <input type="radio" name="refund" required checked={refund === 'none'} onChange={() => setRefund('none')} className="mt-0.5" />
            Don&apos;t refund anything
          </label>
        </fieldset>
      )}
      <label className="block font-medium">
        Reason
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
          maxLength={500}
          rows={2}
          className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 font-normal"
        />
      </label>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving || !reason.trim() || (isPaid && !refund)}
          className="rounded-md bg-red-600 px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
        >
          {saving ? 'Cancelling...' : 'Cancel order'}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-md border border-border px-3 py-1 text-[11px] font-medium transition-colors hover:bg-muted"
        >
          Keep order
        </button>
      </div>
    </form>
  )
}

function PaymentHistorySection({
  payments,
  onRefund,
}: {
  payments: OrderDetail['payments']
  onRefund: (
    paymentId: string,
    amount: string,
    reason: string,
    type: 'full' | 'partial',
  ) => Promise<void>
}) {
  const [refundingId, setRefundingId] = useState<string | null>(null)
  const [refundAmount, setRefundAmount] = useState('')
  const [refundReason, setRefundReason] = useState('')
  const [refundType, setRefundType] = useState<'full' | 'partial'>('full')
  const [saving, setSaving] = useState(false)

  const startRefund = (paymentId: string, amount: string) => {
    setRefundingId(paymentId)
    setRefundAmount(amount)
    setRefundReason('')
    setRefundType('full')
  }

  const handleRefund = async () => {
    if (!refundingId) return
    setSaving(true)
    try {
      await onRefund(refundingId, refundAmount, refundReason, refundType)
      setRefundingId(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start the refund')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <CreditCard className="size-3.5" />
        Payments ({payments.length})
      </h3>
      <div className="mt-2 space-y-2">
        {payments.map((p) => (
          <div key={p.id} className="rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <div className="text-xs">
                <span className="font-medium capitalize text-foreground">
                  {p.provider}
                </span>
                {p.externalPaymentId && (
                  <span className="ml-2 font-mono text-muted-foreground">
                    {p.externalPaymentId}
                  </span>
                )}
              </div>
              <PaymentBadge status={p.status} />
            </div>
            <div className="mt-1 flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground">
                {formatPrice(p.amount ?? '0', p.currencyCode ?? 'NGN')}
              </span>
              {p.paidAt && (
                <span className="text-muted-foreground">
                  Paid {formatRelativeDate(p.paidAt)}
                </span>
              )}
            </div>

            {p.refundAmount && Number(p.refundAmount) > 0 && (
              <div className="mt-1.5 flex items-center gap-1.5 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-700">
                <RotateCcw className="size-3" />
                Refunded{' '}
                {formatPrice(p.refundAmount, p.currencyCode ?? 'NGN')}
                {p.refundReason && ` — ${p.refundReason}`}
              </div>
            )}

            {p.refundStatus && (
              <div className={cn(
                'mt-1.5 rounded px-2 py-1 text-[11px]',
                p.refundStatus === 'failed'
                  ? 'bg-red-50 text-red-700'
                  : p.refundStatus === 'pending'
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-emerald-50 text-emerald-700',
              )}>
                Refund {p.refundStatus}
                {p.refundProviderId && ` · ${p.refundProviderId}`}
                {p.lastProviderError && ` — ${p.lastProviderError}`}
              </div>
            )}

            {(p.status === 'completed' || p.status === 'partially_refunded')
              && p.refundStatus !== 'pending'
              && Number(p.remainingRefundAmount) > 0 && (
              <RequireRole>
                <button
                  type="button"
                  onClick={() => startRefund(p.id, p.remainingRefundAmount ?? p.amount ?? '0')}
                  className="mt-2 flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-[11px] font-medium text-red-700 transition-colors hover:bg-red-50"
                >
                  <RotateCcw className="size-3" />
                  Initiate Refund
                </button>
              </RequireRole>
            )}

            {refundingId === p.id && (
              <div className="mt-3 space-y-2 rounded-lg border border-red-200 bg-red-50 p-3">
                <div className="flex gap-2">
                  <select
                    value={refundType}
                    onChange={(e) => {
                      const type = e.target.value as 'full' | 'partial'
                      setRefundType(type)
                      if (type === 'full') setRefundAmount(p.remainingRefundAmount ?? p.amount ?? '0')
                    }}
                    className="h-7 rounded-md border border-border bg-background px-2 text-xs text-foreground"
                  >
                    <option value="full">Full refund</option>
                    <option value="partial">Partial refund</option>
                  </select>
                  {refundType === 'partial' && (
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={p.remainingRefundAmount ?? p.amount ?? '0'}
                      value={refundAmount}
                      onChange={(e) => setRefundAmount(e.target.value)}
                      placeholder="Amount"
                      className="h-7 w-24 rounded-md border border-border bg-background px-2 text-xs font-mono text-foreground"
                    />
                  )}
                </div>
                <textarea
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Reason for refund..."
                  rows={2}
                  className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground placeholder:text-muted-foreground"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={saving || !refundReason.trim()}
                    onClick={handleRefund}
                    className="rounded-md bg-red-600 px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
                  >
                    {saving ? 'Processing...' : 'Confirm Refund'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefundingId(null)}
                    className="rounded-md border border-border px-3 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    Cancel
                  </button>
                </div>
                <p className="text-[10px] text-amber-700">
                  The main payment service will request the refund from the
                  configured provider before changing the local payment state.
                </p>
              </div>
            )}
          </div>
        ))}
        {payments.length === 0 && (
          <p className="text-xs text-muted-foreground">No payments recorded.</p>
        )}
      </div>
    </div>
  )
}

function InternalNotesSection({
  order,
  onNotesUpdate,
}: {
  order: OrderDetail['order']
  onNotesUpdate: (orderId: string, notes: string) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [notes, setNotes] = useState(order.notesInternal ?? '')
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    setSaving(true)
    try {
      await onNotesUpdate(order.id, notes)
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
        Internal Notes
      </h3>
      {!editing ? (
        <div className="mt-2">
          {order.notesInternal ? (
            <p className="rounded-lg bg-muted/50 p-3 text-xs whitespace-pre-wrap text-foreground">
              {order.notesInternal}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">No internal notes.</p>
          )}
          <button
            type="button"
            onClick={() => {
              setNotes(order.notesInternal ?? '')
              setEditing(true)
            }}
            className="mt-2 rounded-md border border-border px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
          >
            {order.notesInternal ? 'Edit' : 'Add Note'}
          </button>
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={4}
            placeholder="Add internal notes about this order..."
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
