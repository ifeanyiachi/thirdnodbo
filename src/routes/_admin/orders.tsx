import { createFileRoute } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import {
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
import { fieldClass, filterClass, textareaFieldClass } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Page, PageHeader, Toolbar, SearchField, EmptyState, Pagination, DataTable, THead, Th, TBody, Td, OpenRow, OpenCell } from '@/components/admin/page'
import { Modal, SidePanel, PanelActions } from '@/components/admin/panel'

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
  const [openId, setOpenId] = useState<string | null>(null)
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
    setOpenId(null)
    setDetail(null)
    fetchOrders({ page: 1 })
  }

  const handleStatusFilterChange = (value: string) => {
    setStatusFilter(value)
    setOpenId(null)
    setDetail(null)
    fetchOrders({ status: value, page: 1 })
  }

  const close = () => {
    setOpenId(null)
    setDetail(null)
  }

  const open = async (orderId: string) => {
    setDetail(null)
    setOpenId(orderId)
    try {
      setDetail(await getAdminOrderDetail({ data: { orderId } }))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open the order')
      setOpenId(null)
    }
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
    <Page>
      <PageHeader
        title="Orders"
        count={total}
      />

      <Toolbar>
        <SearchField value={search} onChange={setSearch} onSubmit={handleSearch} placeholder="Search order number, customer..." />

        <select
          value={statusFilter}
          onChange={(e) => handleStatusFilterChange(e.target.value)}
          className={filterClass}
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
      </Toolbar>

      {ordersList.length === 0 ? (
        <EmptyState icon={Package} title="No orders found" />
      ) : (
        <DataTable>
          <THead>
            <Th>Order</Th>
            <Th>Customer</Th>
            <Th>Status</Th>
            <Th className="hidden md:table-cell">Payment</Th>
            <Th className="text-right">Total</Th>
            <Th className="hidden lg:table-cell">Placed</Th>
            <Th><span className="sr-only">Open</span></Th>
          </THead>
          <TBody>
            {ordersList.map((order) => (
              <OpenRow key={order.id} selected={openId === order.id} onOpen={() => open(order.id)}>
                <Td>
                  <p className="font-medium whitespace-nowrap text-foreground">{order.orderNumber || order.id.slice(0, 8)}</p>
                  <p className="text-caption text-muted-foreground">
                    {order.itemCount} item{order.itemCount !== 1 ? 's' : ''}
                  </p>
                </Td>
                <Td>
                  <p className="text-foreground">{order.userName ?? 'Unknown'}</p>
                  <p className="text-caption text-muted-foreground">{order.userEmail}</p>
                </Td>
                <Td>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={order.status} />
                    {waitingForAddress(order) && <WaitingForAddressBadge />}
                  </div>
                </Td>
                <Td className="hidden md:table-cell"><PaymentBadge status={order.paymentStatus} /></Td>
                <Td className="text-right font-medium whitespace-nowrap tabular-nums">
                  {formatPrice(order.total ?? '0', order.currencyCode ?? 'NGN')}
                </Td>
                <Td className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                  {formatRelativeDate(order.createdAt)}
                </Td>
                <OpenCell label={`Open order ${order.orderNumber || order.id.slice(0, 8)}`} onOpen={() => open(order.id)} />
              </OpenRow>
            ))}
          </TBody>
        </DataTable>
      )}

      <SidePanel
        open={openId !== null}
        onClose={close}
        closeOnOutsideClick
        title={detail ? `Order ${detail.order.orderNumber ?? detail.order.id.slice(0, 8)}` : 'Order'}
        description={ordersList.find((o) => o.id === openId)?.userEmail}
        className="sm:max-w-3xl"
      >
        {detail ? (
          <OrderDetailPanel
            detail={detail}
            onStatusChange={handleStatusChange}
            onItemFulfillment={handleItemFulfillment}
            onRefund={handleRefund}
            onNotesUpdate={handleNotesUpdate}
            onCancel={handleCancel}
          />
        ) : (
          <p className="text-muted-foreground">Loading...</p>
        )}
      </SidePanel>

      <Pagination page={page} totalPages={totalPages} loading={loading} onPage={(next) => {
              setOpenId(null)
              setDetail(null)
              fetchOrders({ page: next })
            }} />
    </Page>
  )
}

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-warning-soft text-warning-strong',
  confirmed: 'bg-info-soft text-info-strong',
  processing: 'bg-info-soft text-info-strong',
  shipped: 'bg-contributor-soft text-contributor-strong',
  delivered: 'bg-success-soft text-success-strong',
  cancelled: 'bg-destructive-soft text-destructive-strong',
  refunded: 'bg-muted text-muted-foreground',
}

const PAYMENT_STATUS_COLORS: Record<string, string> = {
  pending: 'bg-warning-soft text-warning-strong',
  completed: 'bg-success-soft text-success-strong',
  failed: 'bg-destructive-soft text-destructive-strong',
  refunded: 'bg-muted text-muted-foreground',
  partially_refunded: 'bg-warning-soft text-warning-strong',
}

function StatusBadge({ status }: { status: string | null }) {
  const s = status ?? 'pending'
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2 py-0.5 text-micro font-semibold capitalize',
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
    <span className="inline-flex rounded-full bg-warning-soft px-2 py-0.5 text-micro font-semibold whitespace-nowrap text-warning-strong">
      Waiting for address
    </span>
  )
}

function PaymentBadge({ status }: { status: string | null }) {
  const s = status ?? 'pending'
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2 py-0.5 text-micro font-semibold capitalize',
        PAYMENT_STATUS_COLORS[s] ?? 'bg-muted text-muted-foreground',
      )}
    >
      {s.replace('_', ' ')}
    </span>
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
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Left column */}
        <div className="space-y-5">
          <OrderSummarySection order={order} />
          {waitingForAddress(order) ? (
            <p className="rounded-lg bg-warning-soft p-3 text-body text-warning-strong">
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
  )
}

function OrderSummarySection({
  order,
}: {
  order: OrderDetail['order']
}) {
  return (
    <div>
      <h3 className="text-body font-semibold text-foreground">Order Summary</h3>
      <div className="mt-2 space-y-1.5 text-body">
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
          <div className="space-y-1 text-caption">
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
                <span className="text-success-strong">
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
      <h3 className="flex items-center gap-1.5 text-body font-semibold text-foreground">
        <MapPin className="size-3.5" />
        Shipping Address
      </h3>
      <div className="mt-2 rounded-lg bg-muted/50 p-3 text-caption text-foreground">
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
      <h3 className="flex items-center gap-1.5 text-body font-semibold text-foreground">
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
            <p className="truncate text-caption font-medium text-foreground">
              {itemName}
              {item.variantName && (
                <span className="ml-1 text-muted-foreground">
                  ({item.variantName})
                </span>
              )}
            </p>
            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-micro font-medium text-muted-foreground capitalize">
              {item.itemType?.replace('_', ' ')}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-3 text-micro text-muted-foreground">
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

      {item.trackingNumber && (
        <div className="mt-2 flex items-center gap-2 text-micro text-muted-foreground">
          <Truck className="size-3" />
          {item.carrier && <span>{item.carrier}:</span>}
          <span className="font-mono">{item.trackingNumber}</span>
        </div>
      )}

      {item.fulfillmentStatus !== 'delivered' &&
        item.fulfillmentStatus !== 'cancelled' &&
        item.fulfillmentStatus !== 'refunded' && (
          <div className="mt-2 flex gap-2">
            <RequireRole>
              <Button
                type="button"
                onClick={() => setEditing(true)}
                variant="outline" size="xs"
              >
                <Truck className="mr-1 inline size-3" />
                {item.fulfillmentStatus === 'shipped'
                  ? 'Mark Delivered'
                  : 'Update Fulfillment'}
              </Button>
            </RequireRole>
          </div>
        )}

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        busy={saving}
        title={item.fulfillmentStatus === 'shipped' ? 'Mark as delivered?' : 'Mark as shipped'}
        description={itemName}
        footer={
          item.fulfillmentStatus === 'shipped' ? (
            <PanelActions
              onCancel={() => setEditing(false)}
              onSave={() => handleSaveTracking('delivered')}
              saving={saving}
              label="Mark delivered"
            />
          ) : (
            <PanelActions
              onCancel={() => setEditing(false)}
              onSave={() => handleSaveTracking('shipped')}
              saving={saving}
              label="Mark shipped"
            />
          )
        }
      >
        {item.fulfillmentStatus === 'shipped' ? (
          <p className="text-muted-foreground">
            {item.trackingNumber ? `Tracking number ${item.trackingNumber}` : 'No tracking number was saved.'}
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="block font-medium text-foreground">Carrier</span>
              <input
                value={carrier}
                onChange={(e) => setCarrier(e.target.value)}
                placeholder="e.g. DHL, FedEx"
                className={fieldClass}
              />
            </label>
            <label className="space-y-1.5">
              <span className="block font-medium text-foreground">Tracking number</span>
              <input
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                className={cn(fieldClass, 'font-mono')}
              />
            </label>
          </div>
        )}
      </Modal>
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
      <h3 className="text-body font-semibold text-foreground">Order Status</h3>
      <div className="mt-2">
        <div className="flex items-center gap-2">
          <StatusBadge status={order.status} />
          <PaymentBadge status={order.paymentStatus} />
        </div>

        {allowedTransitions.length > 0 && (
          <div className="mt-3 space-y-1.5">
            <p className="text-micro font-medium text-muted-foreground">
              Transition to:
            </p>
            {allowedTransitions.map((status) => {
              const Icon = STATUS_ICONS[status] ?? ArrowRight

              if (confirming === status) {
                return (
                  <div
                    key={status}
                    className="flex items-center gap-2 rounded-lg border border-warning/30 bg-warning-soft p-2"
                  >
                    <AlertTriangle className="size-3.5 text-warning-strong" />
                    <span className="flex-1 text-micro text-foreground">Move to {status}?</span>
                    <Button
                      type="button"
                      disabled={acting}
                      onClick={() => handleTransition(status)}
                      variant="brand" size="xs"
                    >
                      Confirm
                    </Button>
                    <Button
                      type="button"
                      onClick={() => setConfirming(null)}
                      variant="outline" size="xs"
                    >
                      Cancel
                    </Button>
                  </div>
                )
              }

              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setConfirming(status)}
                  disabled={acting}
                  className="flex w-full items-center gap-2 rounded-lg border border-border px-3 py-2 text-left text-caption font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await onCancel(reason, isPaid ? refund ?? undefined : undefined)
      setOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel the order')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
        <XCircle />
        Cancel order
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        busy={saving}
        title="Cancel this order?"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>Keep order</Button>
            <Button
              type="submit"
              form="cancel-order"
              variant="destructive"
              disabled={saving || !reason.trim() || (isPaid && !refund)}
            >
              {saving ? 'Cancelling...' : 'Cancel order'}
            </Button>
          </>
        }
      >
    <form id="cancel-order" onSubmit={handleSubmit} className="space-y-4">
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
          className={cn(textareaFieldClass, 'mt-1.5')}
        />
      </label>
    </form>
      </Modal>
    </>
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

  const refunding = payments.find((p) => p.id === refundingId)
  const refundable = refunding?.remainingRefundAmount ?? refunding?.amount ?? '0'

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
      <h3 className="flex items-center gap-1.5 text-body font-semibold text-foreground">
        <CreditCard className="size-3.5" />
        Payments ({payments.length})
      </h3>
      <div className="mt-2 space-y-2">
        {payments.map((p) => (
          <div key={p.id} className="rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <div className="text-caption">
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
            <div className="mt-1 flex items-center justify-between text-caption">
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
              <div className="mt-1.5 flex items-center gap-1.5 rounded bg-warning-soft px-2 py-1 text-micro text-warning-strong">
                <RotateCcw className="size-3" />
                Refunded{' '}
                {formatPrice(p.refundAmount, p.currencyCode ?? 'NGN')}
                {p.refundReason && ` — ${p.refundReason}`}
              </div>
            )}

            {p.refundStatus && (
              <div className={cn(
                'mt-1.5 rounded px-2 py-1 text-micro',
                p.refundStatus === 'failed'
                  ? 'bg-destructive-soft text-destructive-strong'
                  : p.refundStatus === 'pending'
                    ? 'bg-warning-soft text-warning-strong'
                    : 'bg-success-soft text-success-strong',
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
                <Button
                  type="button"
                  onClick={() => startRefund(p.id, p.remainingRefundAmount ?? p.amount ?? '0')}
                  variant="destructive" size="xs" className="mt-2"
                >
                  <RotateCcw className="size-3" />
                  Initiate Refund
                </Button>
              </RequireRole>
            )}

          </div>
        ))}
        {payments.length === 0 && (
          <p className="text-caption text-muted-foreground">No payments recorded.</p>
        )}
      </div>

      <Modal
        open={refundingId !== null}
        onClose={() => setRefundingId(null)}
        busy={saving}
        title="Refund this payment"
        description="The payment provider is asked first. The payment changes here only once it agrees."
        footer={
          <PanelActions
            onCancel={() => setRefundingId(null)}
            onSave={handleRefund}
            saving={saving}
            savingLabel="Processing..."
            disabled={!refundReason.trim()}
            label={`Refund ${formatPrice(refundAmount || '0', refunding?.currencyCode ?? 'NGN')}`}
            destructive
          />
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5">
            <span className="block font-medium text-foreground">Refund</span>
            <select
              value={refundType}
              onChange={(e) => {
                const type = e.target.value as 'full' | 'partial'
                setRefundType(type)
                if (type === 'full') setRefundAmount(refundable)
              }}
              className={fieldClass}
            >
              <option value="full">Full refund</option>
              <option value="partial">Partial refund</option>
            </select>
          </label>
          {refundType === 'partial' && (
            <label className="space-y-1.5">
              <span className="block font-medium text-foreground">Amount</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={refundable}
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                className={cn(fieldClass, 'font-mono')}
              />
            </label>
          )}
          <label className="space-y-1.5 sm:col-span-2">
            <span className="block font-medium text-foreground">Reason *</span>
            <textarea
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              rows={2}
              className={textareaFieldClass}
            />
          </label>
        </div>
      </Modal>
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
      <h3 className="flex items-center gap-1.5 text-body font-semibold text-foreground">
        <FileText className="size-3.5" />
        Internal Notes
      </h3>
        <div className="mt-2">
          {order.notesInternal ? (
            <p className="rounded-lg bg-muted/50 p-3 text-caption whitespace-pre-wrap text-foreground">
              {order.notesInternal}
            </p>
          ) : (
            <p className="text-caption text-muted-foreground">No internal notes.</p>
          )}
          <Button
            type="button"
            onClick={() => {
              setNotes(order.notesInternal ?? '')
              setEditing(true)
            }}
            variant="outline" size="xs" className="mt-2"
          >
            {order.notesInternal ? 'Edit' : 'Add Note'}
          </Button>
        </div>
      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        busy={saving}
        title="Internal notes"
        footer={<PanelActions onCancel={() => setEditing(false)} onSave={handleSave} saving={saving} />}
      >
        <textarea
          aria-label="Internal notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={6}
          placeholder="Add internal notes about this order..."
          className={textareaFieldClass}
        />
      </Modal>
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
      <span className="text-caption text-muted-foreground">{label}:</span>
      <span className="text-caption text-foreground">{value}</span>
    </div>
  )
}
