import { createFileRoute } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import {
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
  Plus,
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
import { Button } from '@/components/ui/button'
import { fieldClass, filterClass, textareaFieldClass } from '@/components/ui/input'
import { Page, PageHeader, Toolbar, SearchField, EmptyState, Pagination, DataTable, THead, Th, TBody, Td, OpenRow, OpenCell } from '@/components/admin/page'
import { Modal, SidePanel, PanelActions } from '@/components/admin/panel'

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
  ordered: 'bg-warning-soft text-warning-strong',
  in_production: 'bg-info-soft text-info-strong',
  shipped: 'bg-contributor-soft text-contributor-strong',
  delivered: 'bg-success-soft text-success-strong',
  failed: 'bg-destructive-soft text-destructive-strong',
}

function DeliveryStatusBadge({ status }: { status: string | null }) {
  const s = status ?? 'ordered'
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2 py-0.5 text-micro font-semibold capitalize',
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
  const [openId, setOpenId] = useState<string | null>(null)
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
    setOpenId(null)
    setDetail(null)
    fetchDeliveries({ page: 1 })
  }

  const handleStatusFilterChange = (value: string) => {
    setStatusFilter(value)
    setOpenId(null)
    setDetail(null)
    fetchDeliveries({ status: value, page: 1 })
  }

  const close = () => {
    setOpenId(null)
    setDetail(null)
  }

  const open = async (deliveryId: string) => {
    setDetail(null)
    setOpenId(deliveryId)
    try {
      setDetail(await getAdminDeliveryDetail({ data: { deliveryId } }))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open the delivery')
      setOpenId(null)
    }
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
    <Page>
      <PageHeader
        title="Deliveries"
        count={total}
        actions={<Button
          type="button"
          onClick={loadPartners}
          variant="outline" size="sm"
        >
          <Building2 className="size-3.5" />
          Partners
        </Button>}
      />

      <Toolbar>
        <SearchField value={search} onChange={setSearch} onSubmit={handleSearch} placeholder="Search recipient, tracking, order..." />

        <select
          value={statusFilter}
          onChange={(e) => handleStatusFilterChange(e.target.value)}
          className={filterClass}
        >
          <option value="all">All statuses</option>
          <option value="ordered">Ordered</option>
          <option value="in_production">In Production</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="failed">Failed</option>
        </select>
      </Toolbar>

      {deliveriesList.length === 0 ? (
        <EmptyState icon={Truck} title="No deliveries found" />
      ) : (
        <DataTable>
          <THead>
            <Th>Recipient</Th>
            <Th>Order</Th>
            <Th>Status</Th>
            <Th className="hidden md:table-cell">Partner</Th>
            <Th className="hidden md:table-cell">Tracking</Th>
            <Th className="hidden lg:table-cell">Created</Th>
            <Th><span className="sr-only">Open</span></Th>
          </THead>
          <TBody>
            {deliveriesList.map((delivery) => (
              <OpenRow key={delivery.id} selected={openId === delivery.id} onOpen={() => open(delivery.id)}>
                <Td className="font-medium text-foreground">{delivery.recipientName}</Td>
                <Td className="whitespace-nowrap text-muted-foreground">
                  {delivery.orderNumber ?? delivery.orderId.slice(0, 8)}
                </Td>
                <Td><DeliveryStatusBadge status={delivery.status} /></Td>
                <Td className="hidden text-muted-foreground md:table-cell">{delivery.partnerName ?? '—'}</Td>
                <Td className="hidden font-mono text-caption text-muted-foreground md:table-cell">
                  {delivery.trackingNumber ?? '—'}
                </Td>
                <Td className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                  {formatRelativeDate(delivery.createdAt)}
                </Td>
                <OpenCell label={`Open delivery for ${delivery.recipientName}`} onOpen={() => open(delivery.id)} />
              </OpenRow>
            ))}
          </TBody>
        </DataTable>
      )}

      <SidePanel
        open={openId !== null}
        onClose={close}
        closeOnOutsideClick
        title={detail ? `Delivery to ${detail.delivery.recipientName}` : 'Delivery'}
        description={detail ? `Order ${detail.delivery.orderNumber ?? detail.delivery.orderId}` : undefined}
        className="sm:max-w-3xl"
      >
        {detail ? (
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
        ) : (
          <p className="text-muted-foreground">Loading...</p>
        )}
      </SidePanel>

      <Pagination page={page} totalPages={totalPages} loading={loading} onPage={(next) => {
              setOpenId(null)
              setDetail(null)
              fetchDeliveries({ page: next })
            }} />

      <PartnersPanel
        open={showPartners}
        partners={partners ?? []}
        onClose={() => setShowPartners(false)}
        onRefresh={async () => {
          const p = await getDeliveryPartners()
          setPartners(p)
        }}
      />
    </Page>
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
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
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
  )
}

function DeliverySummarySection({
  delivery,
}: {
  delivery: DeliveryDetail['delivery']
}) {
  return (
    <div>
      <h3 className="text-body font-semibold text-foreground">
        Delivery Summary
      </h3>
      <div className="mt-2 space-y-1.5 text-body">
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
      <h3 className="flex items-center gap-1.5 text-body font-semibold text-foreground">
        <MapPin className="size-3.5" />
        Delivery Address
      </h3>
      <div className="mt-2 rounded-lg bg-muted/50 p-3 text-caption text-foreground">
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
      <h3 className="flex items-center gap-1.5 text-body font-semibold text-foreground">
        <Truck className="size-3.5" />
        Tracking & Partner
      </h3>

        <div className="mt-2">
          <div className="space-y-1 text-caption">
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
              <Button
                type="button"
                onClick={handleEdit}
                variant="outline" size="xs" className="mt-2"
              >
                Edit Tracking
              </Button>
            </RequireRole>
          )}
        </div>
      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        busy={saving}
        title="Tracking and partner"
        footer={<PanelActions onCancel={() => setEditing(false)} onSave={handleSave} saving={saving} />}
      >
        <div className="space-y-4">
          <label className="block space-y-1.5">
            <span className="block font-medium text-foreground">Tracking number</span>
            <input
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              className={cn(fieldClass, 'font-mono')}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block font-medium text-foreground">Delivery partner</span>
            <select value={partnerId} onChange={(e) => setPartnerId(e.target.value)} className={fieldClass}>
              <option value="">No partner</option>
              {activePartners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="block font-medium text-foreground">Estimated delivery date</span>
            <input type="date" value={estDate} onChange={(e) => setEstDate(e.target.value)} className={fieldClass} />
          </label>
        </div>
      </Modal>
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
      <h3 className="text-body font-semibold text-foreground">
        Delivery Status
      </h3>
      <div className="mt-2">
        <DeliveryStatusBadge status={delivery.status} />

        {allowedTransitions.length > 0 && (
          <div className="mt-3 space-y-1.5">
            <p className="text-micro font-medium text-muted-foreground">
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
                        ? 'border-destructive/30 bg-destructive-soft'
                        : 'border-warning/30 bg-warning-soft',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle
                        className={cn(
                          'size-3.5',
                          isDanger ? 'text-destructive-strong' : 'text-warning-strong',
                        )}
                      />
                      <span className="flex-1 text-micro text-foreground">
                        {isDanger
                          ? 'Mark as failed?'
                          : `Move to ${status.replace(/_/g, ' ')}?`}
                      </span>
                    </div>
                    <input
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="Optional note..."
                      className={fieldClass}
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => handleTransition(status)}
                        className={cn(
                          'rounded-md px-2.5 py-1 text-micro font-medium text-white disabled:opacity-50',
                          isDanger
                            ? 'bg-destructive hover:bg-destructive-strong'
                            : 'bg-info hover:bg-info-strong',
                        )}
                      >
                        Confirm
                      </button>
                      <Button
                        type="button"
                        onClick={() => {
                          setConfirming(null)
                          setStatusNote('')
                        }}
                        variant="outline" size="xs"
                      >
                        Cancel
                      </Button>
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
                    'flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-caption font-medium transition-colors disabled:opacity-50',
                    isDanger
                      ? 'border-destructive/30 text-destructive-strong hover:bg-destructive-soft'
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
      <h3 className="flex items-center gap-1.5 text-body font-semibold text-foreground">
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
                <p className="text-caption text-foreground">{entry.note}</p>
              )}
              <p className="text-micro text-muted-foreground">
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
      <h3 className="flex items-center gap-1.5 text-body font-semibold text-foreground">
        <FileText className="size-3.5" />
        Admin Notes
      </h3>
        <div className="mt-2">
          {delivery.adminNotes ? (
            <p className="rounded-lg bg-muted/50 p-3 text-caption whitespace-pre-wrap text-foreground">
              {delivery.adminNotes}
            </p>
          ) : (
            <p className="text-caption text-muted-foreground">No admin notes.</p>
          )}
          <RequireRole>
            <Button
              type="button"
              onClick={() => {
                setNotes(delivery.adminNotes ?? '')
                setEditing(true)
              }}
              variant="outline" size="xs" className="mt-2"
            >
              {delivery.adminNotes ? 'Edit' : 'Add Note'}
            </Button>
          </RequireRole>
        </div>
      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        busy={saving}
        title="Admin notes"
        footer={<PanelActions onCancel={() => setEditing(false)} onSave={handleSave} saving={saving} />}
      >
        <textarea
          aria-label="Admin notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={6}
          placeholder="Add admin notes about this delivery..."
          className={textareaFieldClass}
        />
      </Modal>
    </div>
  )
}

function PartnersPanel({
  open,
  partners,
  onClose,
  onRefresh,
}: {
  open: boolean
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
    <SidePanel
      open={open}
      onClose={onClose}
      closeOnOutsideClick
      title="Delivery partners"
      description="Who carries the parcels"
      footer={
        <RequireRole>
          <Button
            variant="brand"
            onClick={() => {
              resetForm()
              setAdding(true)
            }}
          >
            <Plus />
            Add partner
          </Button>
        </RequireRole>
      }
    >
        <div className="space-y-2">
          {partners.map((partner) => (
            <div
              key={partner.id}
              className="rounded-lg border border-border p-3"
            >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-body font-medium text-foreground">
                      {partner.name}
                      {!partner.isActive && (
                        <span className="ml-2 rounded-full bg-muted px-1.5 py-0.5 text-micro font-medium text-muted-foreground">
                          Inactive
                        </span>
                      )}
                    </p>
                    <div className="mt-0.5 flex gap-3 text-micro text-muted-foreground">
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
                          'rounded-md px-2 py-1 text-micro font-medium transition-colors',
                          partner.isActive
                            ? 'text-warning-strong hover:bg-warning-soft'
                            : 'text-success-strong hover:bg-success-soft',
                        )}
                      >
                        {partner.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                      <Button
                        type="button"
                        onClick={() => startEdit(partner)}
                        variant="ghost" size="xs"
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        onClick={() => handleDelete(partner.id)}
                        variant="destructive" size="xs"
                      >
                        Delete
                      </Button>
                    </div>
                  </RequireRole>
                </div>
            </div>
          ))}

          {partners.length === 0 && (
            <p className="py-4 text-center text-caption text-muted-foreground">
              No delivery partners yet.
            </p>
          )}
        </div>

      <Modal
        open={adding || editingId !== null}
        onClose={resetForm}
        busy={saving}
        title={editingId ? 'Edit partner' : 'Add partner'}
        footer={
          <PanelActions
            onCancel={resetForm}
            onSave={() => handleSave(editingId ?? undefined)}
            saving={saving}
            disabled={!name.trim()}
          />
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 sm:col-span-2">
            <span className="block font-medium text-foreground">Name *</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />
          </label>
          <label className="space-y-1.5">
            <span className="block font-medium text-foreground">Email</span>
            <input value={email} onChange={(e) => setEmail(e.target.value)} className={fieldClass} />
          </label>
          <label className="space-y-1.5">
            <span className="block font-medium text-foreground">Phone</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={fieldClass} />
          </label>
        </div>
      </Modal>
    </SidePanel>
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
