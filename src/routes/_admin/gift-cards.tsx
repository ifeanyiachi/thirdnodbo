import { createFileRoute } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import {
  CreditCard,
  Globe,
  Package,
  Hash,
  Clock,
  User,
  Eye,
  EyeOff,
  Star,
  StarOff,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Trash2,
  Plus,
  Building2,
  Image as ImageIcon,
  DollarSign,
  Receipt,
} from 'lucide-react'
import {
  getAdminProviders,
  getAdminProviderDetail,
  upsertAdminProvider,
  deleteAdminProvider,
  upsertProviderCountry,
  deleteProviderCountry,
  getAdminGiftCardProducts,
  upsertAdminGiftCardProduct,
  deleteAdminGiftCardProduct,
  toggleGiftCardProductVisibility,
  toggleGiftCardProductFeatured,
  getAdminGiftCardTransactions,
} from '@/lib/admin-gift-cards.functions'
import { cn, formatRelativeDate, formatPrice } from '@/lib/utils'
import { RequireRole } from '@/components/admin/require-role'
import { withCode } from '@/components/admin/confirm-code'
import { toast } from '@/components/ui/sonner'
import { Button } from '@/components/ui/button'
import { fieldClass, textareaFieldClass, filterClass } from '@/components/ui/input'
import { Page, EmptyState, Toolbar, SearchField, Pagination, PageHeader, DataTable, THead, Th, TBody, Td, OpenRow, OpenCell } from '@/components/admin/page'
import { Modal, SidePanel, PanelActions } from '@/components/admin/panel'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CountBadge } from '@/components/admin/count-badge'

export const Route = createFileRoute('/_admin/gift-cards')({
  loader: async () => {
    const [providers, products, transactions] = await Promise.all([
      getAdminProviders(),
      getAdminGiftCardProducts({ data: {} }),
      getAdminGiftCardTransactions({ data: {} }),
    ])
    return { providers, products, transactions }
  },
  component: GiftCardsPage,
})

type Provider = Awaited<ReturnType<typeof getAdminProviders>>[number]
type ProviderDetail = Awaited<ReturnType<typeof getAdminProviderDetail>>
type ProductRow = Awaited<
  ReturnType<typeof getAdminGiftCardProducts>
>['products'][number]
const TX_STATUS_COLORS: Record<string, string> = {
  pending: 'bg-warning-soft text-warning-strong',
  completed: 'bg-success-soft text-success-strong',
  failed: 'bg-destructive-soft text-destructive-strong',
  refunded: 'bg-muted text-muted-foreground',
}

const PROVIDER_STATUS_COLORS: Record<string, string> = {
  active: 'bg-success-soft text-success-strong',
  inactive: 'bg-muted text-muted-foreground',
  suspended: 'bg-destructive-soft text-destructive-strong',
}

function StatusBadge({
  status,
  colors,
}: {
  status: string | null
  colors: Record<string, string>
}) {
  const s = status ?? 'unknown'
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2 py-0.5 text-micro font-semibold capitalize',
        colors[s] ?? 'bg-muted text-muted-foreground',
      )}
    >
      {s.replace(/_/g, ' ')}
    </span>
  )
}

type Tab = 'providers' | 'products' | 'transactions'

function GiftCardsPage() {
  const initialData = Route.useLoaderData()
  const [activeTab, setActiveTab] = useState<Tab>('providers')

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'providers', label: 'Providers', count: initialData.providers.length },
    { key: 'products', label: 'Products', count: initialData.products.total },
    {
      key: 'transactions',
      label: 'Transactions',
      count: initialData.transactions.total,
    },
  ]

  return (
    <Page>
      <PageHeader title="Gift cards" description="Who supplies them, what is on sale, and what was bought" />

      <Tabs value={activeTab} onValueChange={(tab) => setActiveTab(tab as Tab)} className="mt-5">
        <TabsList variant="line">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.key} value={tab.key}>
              {tab.label}
              <CountBadge count={tab.count} />
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="mt-5">
        {activeTab === 'providers' && (
          <ProvidersTab initialProviders={initialData.providers} />
        )}
        {activeTab === 'products' && (
          <ProductsTab
            initialData={initialData.products}
            providers={initialData.providers}
          />
        )}
        {activeTab === 'transactions' && (
          <TransactionsTab
            initialData={initialData.transactions}
            providers={initialData.providers}
          />
        )}
      </div>
    </Page>
  )
}

// ── Providers Tab ──

function ProvidersTab({
  initialProviders,
}: {
  initialProviders: Provider[]
}) {
  const [providers, setProviders] = useState(initialProviders)
  const [openId, setOpenId] = useState<string | null>(null)
  const [detail, setDetail] = useState<ProviderDetail | null>(null)
  const [showAddForm, setShowAddForm] = useState(false)

  const refreshProviders = async () => {
    const p = await getAdminProviders()
    setProviders(p)
  }

  const close = () => {
    setOpenId(null)
    setDetail(null)
  }

  const open = async (id: string) => {
    setDetail(null)
    setOpenId(id)
    try {
      setDetail(await getAdminProviderDetail({ data: { providerId: id } }))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open the provider')
      setOpenId(null)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteAdminProvider({ data: { id } })
      await refreshProviders()
      close()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-body text-muted-foreground">
          Manage gift card providers and their API configurations.
        </p>
        <RequireRole>
          <Button
            type="button"
            onClick={() => setShowAddForm(true)}
            variant="brand"
          >
            <Plus />
            Add provider
          </Button>
        </RequireRole>
      </div>

      {showAddForm && (
        <ProviderForm
          onSave={async () => {
            await refreshProviders()
            setShowAddForm(false)
          }}
          onCancel={() => setShowAddForm(false)}
        />
      )}

      {providers.length === 0 ? (
        <EmptyState icon={CreditCard} title="No providers yet" />
      ) : (
        <DataTable>
          <THead>
            <Th>Provider</Th>
            <Th>Status</Th>
            <Th className="hidden text-right sm:table-cell">Products</Th>
            <Th className="hidden text-right sm:table-cell">Countries</Th>
            <Th className="hidden text-right md:table-cell">Transactions</Th>
            <Th className="hidden lg:table-cell">Added</Th>
            <Th><span className="sr-only">Open</span></Th>
          </THead>
          <TBody>
            {providers.map((provider) => (
              <OpenRow key={provider.id} selected={openId === provider.id} onOpen={() => open(provider.id)}>
                <Td className="font-medium text-foreground">{provider.name}</Td>
                <Td><StatusBadge status={provider.status} colors={PROVIDER_STATUS_COLORS} /></Td>
                <Td className="hidden text-right tabular-nums text-muted-foreground sm:table-cell">{provider.productCount}</Td>
                <Td className="hidden text-right tabular-nums text-muted-foreground sm:table-cell">{provider.countryCount}</Td>
                <Td className="hidden text-right tabular-nums text-muted-foreground md:table-cell">{provider.totalTransactions ?? 0}</Td>
                <Td className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">{formatRelativeDate(provider.createdAt)}</Td>
                <OpenCell label={`Open ${provider.name}`} onOpen={() => open(provider.id)} />
              </OpenRow>
            ))}
          </TBody>
        </DataTable>
      )}

      <SidePanel
        open={openId !== null}
        onClose={close}
        closeOnOutsideClick
        title={detail?.provider.name ?? 'Provider'}
        description={detail?.provider.apiBaseUrl}
      >
        {detail ? (
          <ProviderDetailPanel
            key={detail.provider.id}
            detail={detail}
            onRefresh={async () => {
              await refreshProviders()
              setDetail(await getAdminProviderDetail({ data: { providerId: detail.provider.id } }))
            }}
            onDelete={() => handleDelete(detail.provider.id)}
          />
        ) : (
          <p className="text-muted-foreground">Loading...</p>
        )}
      </SidePanel>
    </div>
  )
}

function ProviderForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: {
    id: string
    name: string
    apiBaseUrl: string | null
    status: string | null
    notes: string | null
  }
  onSave: () => Promise<void>
  onCancel: () => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [apiBaseUrl, setApiBaseUrl] = useState(initial?.apiBaseUrl ?? '')
  const [apiKey, setApiKey] = useState('')
  const [status, setStatus] = useState(initial?.status ?? 'active')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [saving, setSaving] = useState(false)

  const handleSubmit = async () => {
    if (!name.trim()) return
    setSaving(true)
    try {
      await withCode(() => upsertAdminProvider({
        data: {
          id: initial?.id,
          name: name.trim(),
          apiBaseUrl: apiBaseUrl.trim() || undefined,
          apiKey: apiKey.trim() || undefined,
          status,
          notes: notes.trim() || undefined,
        },
      }))
      await onSave()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the provider')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onCancel}
      busy={saving}
      title={initial ? 'Edit provider' : 'Add provider'}
      footer={<PanelActions onCancel={onCancel} onSave={handleSubmit} saving={saving} disabled={!name.trim()} />}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-body font-medium text-foreground">Name *</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Provider name"
            className={cn(fieldClass, 'mt-1.5')}
          />
        </div>
        <div>
          <label className="block text-body font-medium text-foreground">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className={cn(fieldClass, 'mt-1.5')}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
        <div>
          <label className="block text-body font-medium text-foreground">
            API Base URL
          </label>
          <input
            value={apiBaseUrl}
            onChange={(e) => setApiBaseUrl(e.target.value)}
            placeholder="https://api.example.com"
            className={cn(fieldClass, 'mt-1.5 font-mono')}
          />
        </div>
        <div>
          <label className="block text-body font-medium text-foreground">
            API Key {initial && '(leave blank to keep current)'}
          </label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={initial ? '••••••••' : 'Enter API key'}
            className={cn(fieldClass, 'mt-1.5 font-mono')}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-body font-medium text-foreground">Notes</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Internal notes..."
            className={cn(textareaFieldClass, 'mt-1.5')}
          />
        </div>
      </div>
    </Modal>
  )
}

function ProviderDetailPanel({
  detail,
  onRefresh,
  onDelete,
}: {
  detail: ProviderDetail
  onRefresh: () => Promise<void>
  onDelete: () => void
}) {
  const { provider, countries } = detail
  const [editing, setEditing] = useState(false)
  const [showAddCountry, setShowAddCountry] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  return (
    <div className="space-y-6">
      {editing && (
        <ProviderForm
          initial={provider}
          onSave={async () => {
            await onRefresh()
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      )}
          <div className="space-y-4">
            <div>
              <h3 className="text-body font-semibold text-foreground">Details</h3>
              <div className="mt-2 space-y-1.5 text-body">
                <InfoRow
                  icon={Building2}
                  label="Name"
                  value={provider.name}
                />
                {provider.apiBaseUrl && (
                  <InfoRow
                    icon={Globe}
                    label="API URL"
                    value={provider.apiBaseUrl}
                  />
                )}
                <InfoRow
                  icon={Clock}
                  label="Created"
                  value={
                    provider.createdAt
                      ? new Date(provider.createdAt).toLocaleDateString(
                          'en-US',
                          {
                            month: 'long',
                            day: 'numeric',
                            year: 'numeric',
                          },
                        )
                      : '—'
                  }
                />
                {provider.lastHealthCheck && (
                  <InfoRow
                    icon={CheckCircle}
                    label="Last health check"
                    value={formatRelativeDate(provider.lastHealthCheck)}
                  />
                )}
                {provider.notes && (
                  <div className="mt-2 rounded-lg bg-muted/50 p-3 text-caption whitespace-pre-wrap text-foreground">
                    {provider.notes}
                  </div>
                )}
              </div>
            </div>

            <RequireRole>
              <div className="flex gap-2">
                <Button
                  type="button"
                  onClick={() => setEditing(true)}
                  variant="outline" size="xs"
                >
                  Edit Provider
                </Button>
                {!confirmDelete ? (
                  <Button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    variant="destructive" size="xs"
                  >
                    Delete
                  </Button>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive-soft px-3 py-1">
                    <AlertTriangle className="size-3.5 text-destructive-strong" />
                    <span className="text-micro text-destructive-strong">
                      Delete provider?
                    </span>
                    <Button
                      type="button"
                      onClick={onDelete}
                      variant="destructive" size="xs"
                    >
                      Confirm
                    </Button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="text-micro font-medium text-destructive-strong hover:underline"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </RequireRole>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-body font-semibold text-foreground">
                Countries ({countries.length})
              </h3>
              <RequireRole>
                <Button
                  type="button"
                  onClick={() => setShowAddCountry(true)}
                  variant="outline" size="xs"
                >
                  <Plus className="size-3" />
                  Add
                </Button>
              </RequireRole>
            </div>

            {showAddCountry && (
              <CountryForm
                providerId={provider.id}
                onSave={async () => {
                  await onRefresh()
                  setShowAddCountry(false)
                }}
                onCancel={() => setShowAddCountry(false)}
              />
            )}

            <div className="mt-2 space-y-1">
              {countries.length === 0 ? (
                <p className="py-4 text-center text-caption text-muted-foreground">
                  No countries configured.
                </p>
              ) : (
                countries.map((c) => (
                  <CountryRow
                    key={c.id}
                    country={c}
                    providerId={provider.id}
                    onRefresh={onRefresh}
                  />
                ))
              )}
            </div>
          </div>
    </div>
  )
}

function CountryForm({
  providerId,
  initial,
  onSave,
  onCancel,
}: {
  providerId: string
  initial?: { id: string; countryCode: string; currencyCode: string }
  onSave: () => Promise<void>
  onCancel: () => void
}) {
  const [countryCode, setCountryCode] = useState(
    initial?.countryCode ?? '',
  )
  const [currencyCode, setCurrencyCode] = useState(
    initial?.currencyCode ?? '',
  )
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!countryCode.trim() || !currencyCode.trim()) return
    setSaving(true)
    try {
      await upsertProviderCountry({
        data: {
          id: initial?.id,
          providerId,
          countryCode: countryCode.trim().toUpperCase(),
          currencyCode: currencyCode.trim().toUpperCase(),
        },
      })
      await onSave()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the country')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onCancel}
      busy={saving}
      title={initial ? 'Edit country' : 'Add country'}
      className="sm:max-w-md"
      footer={
        <PanelActions
          onCancel={onCancel}
          onSave={handleSave}
          saving={saving}
          disabled={!countryCode.trim() || !currencyCode.trim()}
        />
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1.5">
          <span className="block font-medium text-foreground">Country code *</span>
          <input
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
            placeholder="NG"
            maxLength={3}
            className={cn(fieldClass, 'uppercase')}
          />
        </label>
        <label className="space-y-1.5">
          <span className="block font-medium text-foreground">Currency code *</span>
          <input
            value={currencyCode}
            onChange={(e) => setCurrencyCode(e.target.value)}
            placeholder="NGN"
            maxLength={3}
            className={cn(fieldClass, 'uppercase')}
          />
        </label>
      </div>
    </Modal>
  )
}

function CountryRow({
  country,
  providerId,
  onRefresh,
}: {
  country: {
    id: string
    countryCode: string
    currencyCode: string
    isActive: boolean | null
  }
  providerId: string
  onRefresh: () => Promise<void>
}) {
  const [editing, setEditing] = useState(false)

  const handleToggle = async () => {
    await upsertProviderCountry({
      data: {
        id: country.id,
        providerId,
        countryCode: country.countryCode,
        currencyCode: country.currencyCode,
        isActive: !country.isActive,
      },
    })
    await onRefresh()
  }

  const handleDelete = async () => {
    await deleteProviderCountry({ data: { id: country.id } })
    await onRefresh()
  }

  return (
    <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
      {editing && (
        <CountryForm
          providerId={providerId}
          initial={country}
          onSave={async () => {
            await onRefresh()
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      )}
      <div className="flex items-center gap-2">
        <Globe className="size-3.5 text-muted-foreground" />
        <span className="text-caption font-medium text-foreground">
          {country.countryCode}
        </span>
        <span className="text-caption text-muted-foreground">
          {country.currencyCode}
        </span>
        {country.isActive === false && (
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-micro font-medium text-muted-foreground">
            Inactive
          </span>
        )}
      </div>
      <RequireRole>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleToggle}
            className={cn(
              'rounded-md px-2 py-0.5 text-micro font-medium',
              country.isActive
                ? 'text-warning-strong hover:bg-warning-soft'
                : 'text-success-strong hover:bg-success-soft',
            )}
          >
            {country.isActive ? 'Deactivate' : 'Activate'}
          </button>
          <Button
            type="button"
            onClick={() => setEditing(true)}
            variant="ghost" size="xs"
          >
            Edit
          </Button>
          <Button
            type="button"
            onClick={handleDelete}
            variant="destructive" size="xs"
          >
            Delete
          </Button>
        </div>
      </RequireRole>
    </div>
  )
}

// ── Products Tab ──

function ProductsTab({
  initialData,
  providers,
}: {
  initialData: Awaited<ReturnType<typeof getAdminGiftCardProducts>>
  providers: Provider[]
}) {
  const [productsList, setProductsList] = useState(initialData.products)
  const [, setTotal] = useState(initialData.total)
  const [page, setPage] = useState(initialData.page)
  const [totalPages, setTotalPages] = useState(initialData.totalPages)

  const [search, setSearch] = useState('')
  const [providerFilter, setProviderFilter] = useState('')
  const [visibilityFilter, setVisibilityFilter] = useState('all')
  const [loading, setLoading] = useState(false)
  const [showAddForm, setShowAddForm] = useState(false)
  const [editingProduct, setEditingProduct] = useState<ProductRow | null>(null)

  const fetchProducts = useCallback(
    async (opts?: {
      page?: number
      providerId?: string
      visibility?: string
    }) => {
      setLoading(true)
      try {
        const result = await getAdminGiftCardProducts({
          data: {
            page: opts?.page ?? 1,
            providerId:
              (opts?.providerId ?? providerFilter) || undefined,
            visibility:
              (opts?.visibility ?? visibilityFilter) !== 'all'
                ? (opts?.visibility ?? visibilityFilter)
                : undefined,
            search: search.trim() || undefined,
          },
        })
        setProductsList(result.products)
        setTotal(result.total)
        setPage(result.page)
        setTotalPages(result.totalPages)
      } finally {
        setLoading(false)
      }
    },
    [search, providerFilter, visibilityFilter],
  )

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    fetchProducts({ page: 1 })
  }

  const handleToggleVisibility = async (product: ProductRow) => {
    await toggleGiftCardProductVisibility({
      data: { id: product.id, isVisible: !product.isVisible },
    })
    setProductsList((prev) =>
      prev.map((p) =>
        p.id === product.id ? { ...p, isVisible: !p.isVisible } : p,
      ),
    )
  }

  const handleToggleFeatured = async (product: ProductRow) => {
    await toggleGiftCardProductFeatured({
      data: { id: product.id, isFeatured: !product.isFeatured },
    })
    setProductsList((prev) =>
      prev.map((p) =>
        p.id === product.id ? { ...p, isFeatured: !p.isFeatured } : p,
      ),
    )
  }

  const handleDeleteProduct = async (id: string) => {
    try {
      await deleteAdminGiftCardProduct({ data: { id } })
      await fetchProducts({ page })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div>
      <Toolbar>
        <SearchField value={search} onChange={setSearch} onSubmit={handleSearch} placeholder="Search products..." />

        <select
          value={providerFilter}
          onChange={(e) => {
            setProviderFilter(e.target.value)
            fetchProducts({ providerId: e.target.value, page: 1 })
          }}
          className={filterClass}
        >
          <option value="">All providers</option>
          {providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={visibilityFilter}
          onChange={(e) => {
            setVisibilityFilter(e.target.value)
            fetchProducts({ visibility: e.target.value, page: 1 })
          }}
          className={filterClass}
        >
          <option value="all">All visibility</option>
          <option value="visible">Visible</option>
          <option value="hidden">Hidden</option>
        </select>

        <RequireRole>
          <Button
            type="button"
            onClick={() => setShowAddForm(true)}
            variant="brand" className="ml-auto"
          >
            <Plus />
            Add product
          </Button>
        </RequireRole>
      </Toolbar>

      {(showAddForm || editingProduct) && (
          <ProductForm
            providers={providers}
            initial={editingProduct}
            onSave={async () => {
              await fetchProducts({ page })
              setShowAddForm(false)
              setEditingProduct(null)
            }}
            onCancel={() => {
              setShowAddForm(false)
              setEditingProduct(null)
            }}
          />
      )}

        {productsList.length === 0 ? (
          <EmptyState icon={Package} title="No gift card products found" />
        ) : (
          <div className="mt-4 divide-y divide-border rounded-xl border border-border bg-card">
          {productsList.map((product) => (
            <div
              key={product.id}
              className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-muted/40"
            >
              <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted ring-1 ring-border">
                {product.imageUrl ? (
                  <img
                    src={product.imageUrl}
                    alt={product.name}
                    className="size-full object-cover"
                  />
                ) : (
                  <ImageIcon className="size-4 text-muted-foreground" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-medium text-foreground">
                  {product.displayName || product.name}
                </p>
                <p className="truncate text-caption text-muted-foreground">
                  {product.providerName} &middot; {product.countryCode} &middot;{' '}
                  {product.category ?? 'No category'}
                </p>
              </div>

              <div className="hidden items-center gap-3 text-caption sm:flex">
                <span className="tabular-nums text-foreground">
                  {product.fixedValues
                    ? (product.fixedValues as number[]).join(', ')
                    : product.minValue && product.maxValue
                      ? `${product.minValue}–${product.maxValue}`
                      : '—'}
                  <span className="ml-1 text-muted-foreground">
                    {product.currencyCode}
                  </span>
                </span>
              </div>

              <RequireRole>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleToggleFeatured(product)}
                    title={product.isFeatured ? 'Unfeature' : 'Feature'}
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted"
                  >
                    {product.isFeatured ? (
                      <Star className="size-3.5 fill-warning text-warning" />
                    ) : (
                      <StarOff className="size-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleVisibility(product)}
                    title={product.isVisible ? 'Hide' : 'Show'}
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted"
                  >
                    {product.isVisible ? (
                      <Eye className="size-3.5" />
                    ) : (
                      <EyeOff className="size-3.5" />
                    )}
                  </button>
                  <Button
                    type="button"
                    onClick={() => setEditingProduct(product)}
                    variant="ghost" size="xs"
                  >
                    Edit
                  </Button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(product.id)}
                    className="rounded-md p-1.5 text-destructive-strong transition-colors hover:bg-destructive-soft"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </RequireRole>
            </div>
          ))}
          </div>
        )}

      <Pagination page={page} totalPages={totalPages} loading={loading} onPage={(next) => fetchProducts({ page: next })} />
    </div>
  )
}

function ProductForm({
  providers,
  initial,
  onSave,
  onCancel,
}: {
  providers: Provider[]
  initial: ProductRow | null
  onSave: () => Promise<void>
  onCancel: () => void
}) {
  const [providerId, setProviderId] = useState(initial?.providerId ?? '')
  const [externalProductId, setExternalProductId] = useState(
    initial?.externalProductId ?? '',
  )
  const [name, setName] = useState(initial?.name ?? '')
  const [displayName, setDisplayName] = useState(initial?.displayName ?? '')
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? '')
  const [category, setCategory] = useState(initial?.category ?? '')
  const [countryCode, setCountryCode] = useState(initial?.countryCode ?? '')
  const [currencyCode, setCurrencyCode] = useState(
    initial?.currencyCode ?? '',
  )
  const [minValue, setMinValue] = useState(initial?.minValue ?? '')
  const [maxValue, setMaxValue] = useState(initial?.maxValue ?? '')
  const [fixedValuesStr, setFixedValuesStr] = useState(
    initial?.fixedValues
      ? (initial.fixedValues as number[]).join(', ')
      : '',
  )
  const [displayOrder, setDisplayOrder] = useState(
    String(initial?.displayOrder ?? 0),
  )
  const [isVisible, setIsVisible] = useState(initial?.isVisible ?? true)
  const [isFeatured, setIsFeatured] = useState(initial?.isFeatured ?? false)
  const [saving, setSaving] = useState(false)

  const handleSubmit = async () => {
    if (!providerId || !externalProductId.trim() || !name.trim() || !countryCode.trim() || !currencyCode.trim()) return
    setSaving(true)
    try {
      const fixedValues = fixedValuesStr.trim()
        ? fixedValuesStr
            .split(',')
            .map((v) => Number(v.trim()))
            .filter((v) => !isNaN(v))
        : undefined

      await upsertAdminGiftCardProduct({
        data: {
          id: initial?.id,
          providerId,
          externalProductId: externalProductId.trim(),
          name: name.trim(),
          displayName: displayName.trim() || undefined,
          imageUrl: imageUrl.trim() || undefined,
          category: category.trim() || undefined,
          countryCode: countryCode.trim().toUpperCase(),
          currencyCode: currencyCode.trim().toUpperCase(),
          minValue: minValue || undefined,
          maxValue: maxValue || undefined,
          fixedValues,
          displayOrder: Number(displayOrder) || 0,
          isVisible,
          isFeatured,
        },
      })
      await onSave()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the product')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SidePanel
      open
      onClose={onCancel}
      busy={saving}
      title={initial ? 'Edit gift card product' : 'Add gift card product'}
      footer={
        <PanelActions
          onCancel={onCancel}
          onSave={handleSubmit}
          saving={saving}
          disabled={!providerId || !externalProductId.trim() || !name.trim() || !countryCode.trim() || !currencyCode.trim()}
        />
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-body font-medium text-foreground">
            Provider *
          </label>
          <select
            value={providerId}
            onChange={(e) => setProviderId(e.target.value)}
            className={cn(fieldClass, 'mt-1.5')}
          >
            <option value="">Select provider</option>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-body font-medium text-foreground">
            External Product ID *
          </label>
          <input
            value={externalProductId}
            onChange={(e) => setExternalProductId(e.target.value)}
            className={cn(fieldClass, 'mt-1.5 font-mono')}
          />
        </div>
        <div>
          <label className="block text-body font-medium text-foreground">Name *</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={cn(fieldClass, 'mt-1.5')}
          />
        </div>
        <div>
          <label className="block text-body font-medium text-foreground">
            Display Name
          </label>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className={cn(fieldClass, 'mt-1.5')}
          />
        </div>
        <div>
          <label className="block text-body font-medium text-foreground">
            Country Code *
          </label>
          <input
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
            placeholder="NG"
            maxLength={3}
            className={cn(fieldClass, 'mt-1.5 uppercase')}
          />
        </div>
        <div>
          <label className="block text-body font-medium text-foreground">
            Currency Code *
          </label>
          <input
            value={currencyCode}
            onChange={(e) => setCurrencyCode(e.target.value)}
            placeholder="NGN"
            maxLength={3}
            className={cn(fieldClass, 'mt-1.5 uppercase')}
          />
        </div>
        <div>
          <label className="block text-body font-medium text-foreground">Category</label>
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={cn(fieldClass, 'mt-1.5')}
          />
        </div>
        <div>
          <label className="block text-body font-medium text-foreground">Image URL</label>
          <input
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            className={cn(fieldClass, 'mt-1.5')}
          />
        </div>
        <div>
          <label className="block text-body font-medium text-foreground">
            Display Order
          </label>
          <input
            type="number"
            value={displayOrder}
            onChange={(e) => setDisplayOrder(e.target.value)}
            className={cn(fieldClass, 'mt-1.5')}
          />
        </div>
        <div>
          <label className="block text-body font-medium text-foreground">Min Value</label>
          <input
            value={minValue}
            onChange={(e) => setMinValue(e.target.value)}
            placeholder="0.00"
            className={cn(fieldClass, 'mt-1.5')}
          />
        </div>
        <div>
          <label className="block text-body font-medium text-foreground">Max Value</label>
          <input
            value={maxValue}
            onChange={(e) => setMaxValue(e.target.value)}
            placeholder="0.00"
            className={cn(fieldClass, 'mt-1.5')}
          />
        </div>
        <div>
          <label className="block text-body font-medium text-foreground">
            Fixed Values (comma-separated)
          </label>
          <input
            value={fixedValuesStr}
            onChange={(e) => setFixedValuesStr(e.target.value)}
            placeholder="500, 1000, 2000, 5000"
            className={cn(fieldClass, 'mt-1.5')}
          />
        </div>
        <div className="flex items-center gap-4 sm:col-span-2">
          <label className="flex items-center gap-2 text-caption text-foreground">
            <input
              type="checkbox"
              checked={isVisible}
              onChange={(e) => setIsVisible(e.target.checked)}
              className="size-4 accent-brand"
            />
            Visible
          </label>
          <label className="flex items-center gap-2 text-caption text-foreground">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="size-4 accent-brand"
            />
            Featured
          </label>
        </div>
      </div>
    </SidePanel>
  )
}

// ── Transactions Tab ──

function TransactionsTab({
  initialData,
  providers,
}: {
  initialData: Awaited<ReturnType<typeof getAdminGiftCardTransactions>>
  providers: Provider[]
}) {
  const [txList, setTxList] = useState(initialData.transactions)
  const [total, setTotal] = useState(initialData.total)
  const [page, setPage] = useState(initialData.page)
  const [totalPages, setTotalPages] = useState(initialData.totalPages)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [providerFilter, setProviderFilter] = useState('')
  const [loading, setLoading] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  const fetchTx = useCallback(
    async (opts?: {
      page?: number
      status?: string
      providerId?: string
    }) => {
      setLoading(true)
      try {
        const result = await getAdminGiftCardTransactions({
          data: {
            page: opts?.page ?? 1,
            status:
              (opts?.status ?? statusFilter) !== 'all'
                ? (opts?.status ?? statusFilter)
                : undefined,
            providerId:
              (opts?.providerId ?? providerFilter) || undefined,
            search: search.trim() || undefined,
          },
        })
        setTxList(result.transactions)
        setTotal(result.total)
        setPage(result.page)
        setTotalPages(result.totalPages)
      } finally {
        setLoading(false)
      }
    },
    [search, statusFilter, providerFilter],
  )

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setOpenId(null)
    fetchTx({ page: 1 })
  }

  const tx = txList.find((t) => t.id === openId)

  return (
    <div>
      <Toolbar>
        <SearchField value={search} onChange={setSearch} onSubmit={handleSearch} placeholder="Search buyer, tx ID..." />

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setOpenId(null)
            fetchTx({ status: e.target.value, page: 1 })
          }}
          className={filterClass}
        >
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
        </select>

        <select
          value={providerFilter}
          onChange={(e) => {
            setProviderFilter(e.target.value)
            setOpenId(null)
            fetchTx({ providerId: e.target.value, page: 1 })
          }}
          className={filterClass}
        >
          <option value="">All providers</option>
          {providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <span className="rounded-full bg-muted px-2 py-0.5 text-caption font-medium tabular-nums text-muted-foreground">
          {total}
        </span>
      </Toolbar>

      {txList.length === 0 ? (
        <EmptyState icon={Receipt} title="No transactions found" />
      ) : (
        <DataTable>
          <THead>
            <Th>Product</Th>
            <Th>Buyer</Th>
            <Th className="text-right">Value</Th>
            <Th>Status</Th>
            <Th className="hidden lg:table-cell">Date</Th>
            <Th><span className="sr-only">Open</span></Th>
          </THead>
          <TBody>
            {txList.map((row) => (
              <OpenRow key={row.id} selected={openId === row.id} onOpen={() => setOpenId(row.id)}>
                <Td>
                  <p className="font-medium text-foreground">{row.productName}</p>
                  <p className="text-caption text-muted-foreground">{row.providerName}</p>
                </Td>
                <Td className="text-muted-foreground">{row.buyerName ?? row.buyerEmail}</Td>
                <Td className="text-right font-medium whitespace-nowrap tabular-nums">{formatPrice(row.value, row.currencyCode)}</Td>
                <Td><StatusBadge status={row.status} colors={TX_STATUS_COLORS} /></Td>
                <Td className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">{formatRelativeDate(row.createdAt)}</Td>
                <OpenCell label={`Open transaction for ${row.productName}`} onOpen={() => setOpenId(row.id)} />
              </OpenRow>
            ))}
          </TBody>
        </DataTable>
      )}

      <SidePanel
        open={tx !== undefined}
        onClose={() => setOpenId(null)}
        closeOnOutsideClick
        title={tx?.productName ?? 'Transaction'}
        description={tx && (tx.buyerName ?? tx.buyerEmail)}
      >
        {tx && (
                  <div className="grid grid-cols-1 gap-6 ">
                    <div className="space-y-1.5 text-body">
                      <InfoRow
                        icon={User}
                        label="Buyer"
                        value={tx.buyerName ?? '—'}
                      />
                      <InfoRow
                        icon={Hash}
                        label="Email"
                        value={tx.buyerEmail ?? '—'}
                      />
                      <InfoRow
                        icon={CreditCard}
                        label="Product"
                        value={tx.productName ?? '—'}
                      />
                      <InfoRow
                        icon={Building2}
                        label="Provider"
                        value={tx.providerName ?? '—'}
                      />
                      {tx.externalTxId && (
                        <InfoRow
                          icon={Hash}
                          label="External TX"
                          value={tx.externalTxId}
                        />
                      )}
                    </div>

                    <div className="space-y-1.5 text-body">
                      <InfoRow
                        icon={DollarSign}
                        label="Value"
                        value={formatPrice(tx.value, tx.currencyCode)}
                      />
                      {tx.commissionAmount && (
                        <InfoRow
                          icon={DollarSign}
                          label="Commission"
                          value={`${formatPrice(tx.commissionAmount, tx.currencyCode)} (${Number(tx.commissionRate ?? 0) * 100}%)`}
                        />
                      )}
                      <InfoRow
                        icon={Clock}
                        label="Created"
                        value={
                          tx.createdAt
                            ? new Date(tx.createdAt).toLocaleDateString(
                                'en-US',
                                {
                                  month: 'long',
                                  day: 'numeric',
                                  year: 'numeric',
                                  hour: 'numeric',
                                  minute: '2-digit',
                                },
                              )
                            : '—'
                        }
                      />
                      {tx.deliveredAt && (
                        <InfoRow
                          icon={CheckCircle}
                          label="Delivered"
                          value={new Date(
                            tx.deliveredAt,
                          ).toLocaleDateString('en-US', {
                            month: 'long',
                            day: 'numeric',
                            year: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        />
                      )}
                      {tx.errorMessage && (
                        <div className="mt-2 rounded-lg bg-destructive-soft p-3 text-caption text-destructive-strong">
                          <div className="flex items-center gap-1.5">
                            <XCircle className="size-3.5" />
                            <span className="font-medium">Error</span>
                          </div>
                          <p className="mt-1">{tx.errorMessage}</p>
                        </div>
                      )}
                    </div>
                  </div>
        )}
      </SidePanel>

      <Pagination page={page} totalPages={totalPages} loading={loading} onPage={(next) => {
              setOpenId(null)
              fetchTx({ page: next })
            }} />
    </div>
  )
}

// ── Shared ──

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
