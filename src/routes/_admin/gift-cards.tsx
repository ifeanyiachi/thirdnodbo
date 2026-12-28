import { createFileRoute } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import {
  Search,
  ChevronDown,
  ChevronUp,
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
  pending: 'bg-yellow-100 text-yellow-800',
  completed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  refunded: 'bg-gray-100 text-gray-800',
}

const PROVIDER_STATUS_COLORS: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  inactive: 'bg-gray-100 text-gray-800',
  suspended: 'bg-red-100 text-red-800',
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
        'inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize',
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
    <div className="flex flex-1 flex-col overflow-y-auto px-8 pb-8 pt-7">
      <h1 className="text-xl font-semibold tracking-tight text-foreground">
        Gift Cards
      </h1>

      <div className="mt-5 flex gap-1 border-b border-border">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              'flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition-colors',
              activeTab === tab.key
                ? 'border-foreground text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums">
              {tab.count}
            </span>
          </button>
        ))}
      </div>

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
    </div>
  )
}

// ── Providers Tab ──

function ProvidersTab({
  initialProviders,
}: {
  initialProviders: Provider[]
}) {
  const [providers, setProviders] = useState(initialProviders)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<ProviderDetail | null>(null)
  const [showAddForm, setShowAddForm] = useState(false)

  const refreshProviders = async () => {
    const p = await getAdminProviders()
    setProviders(p)
  }

  const toggleExpand = async (id: string) => {
    if (expandedId === id) {
      setExpandedId(null)
      setDetail(null)
      return
    }
    setExpandedId(id)
    const d = await getAdminProviderDetail({ data: { providerId: id } })
    setDetail(d)
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteAdminProvider({ data: { id } })
      await refreshProviders()
      if (expandedId === id) {
        setExpandedId(null)
        setDetail(null)
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Manage gift card providers and their API configurations.
        </p>
        <RequireRole>
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Plus className="size-3.5" />
            Add Provider
          </button>
        </RequireRole>
      </div>

      {showAddForm && (
        <div className="mt-4">
          <ProviderForm
            onSave={async () => {
              await refreshProviders()
              setShowAddForm(false)
            }}
            onCancel={() => setShowAddForm(false)}
          />
        </div>
      )}

      <div className="mt-4 space-y-1">
        {providers.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl bg-muted/40 py-16 text-center">
            <CreditCard className="size-8 text-muted-foreground/40" />
            <p className="mt-3 text-sm text-muted-foreground">
              No providers configured.
            </p>
          </div>
        ) : (
          providers.map((provider) => (
            <div key={provider.id}>
              <button
                type="button"
                onClick={() => toggleExpand(provider.id)}
                className={cn(
                  'flex w-full items-center gap-4 rounded-xl border px-5 py-3.5 text-left transition-colors',
                  expandedId === provider.id
                    ? 'border-ring bg-muted/60'
                    : 'border-border bg-card hover:bg-muted/40',
                )}
              >
                <div className="flex size-9 items-center justify-center rounded-full bg-muted ring-1 ring-border">
                  <CreditCard className="size-4 text-muted-foreground" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {provider.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {provider.productCount} products &middot;{' '}
                    {provider.countryCount} countries &middot;{' '}
                    {provider.totalTransactions ?? 0} transactions
                  </p>
                </div>
                <StatusBadge
                  status={provider.status}
                  colors={PROVIDER_STATUS_COLORS}
                />
                <span className="hidden text-[11px] tabular-nums text-muted-foreground lg:block">
                  {formatRelativeDate(provider.createdAt)}
                </span>
                {expandedId === provider.id ? (
                  <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                )}
              </button>

              {expandedId === provider.id && detail && (
                <ProviderDetailPanel
                  detail={detail}
                  onRefresh={async () => {
                    await refreshProviders()
                    const d = await getAdminProviderDetail({
                      data: { providerId: provider.id },
                    })
                    setDetail(d)
                  }}
                  onDelete={() => handleDelete(provider.id)}
                />
              )}
            </div>
          ))
        )}
      </div>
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
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold text-foreground">
        {initial ? 'Edit Provider' : 'Add Provider'}
      </h3>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="text-[11px] text-muted-foreground">Name *</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Provider name"
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground"
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">
            API Base URL
          </label>
          <input
            value={apiBaseUrl}
            onChange={(e) => setApiBaseUrl(e.target.value)}
            placeholder="https://api.example.com"
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm font-mono text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">
            API Key {initial && '(leave blank to keep current)'}
          </label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={initial ? '••••••••' : 'Enter API key'}
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm font-mono text-foreground"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="text-[11px] text-muted-foreground">Notes</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Internal notes..."
            className="mt-0.5 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground"
          />
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={saving || !name.trim()}
          onClick={handleSubmit}
          className="rounded-md bg-foreground px-4 py-1.5 text-xs font-medium text-background transition-colors hover:bg-foreground/90 disabled:opacity-50"
        >
          {saving ? 'Saving...' : initial ? 'Update' : 'Create'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-border px-4 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
        >
          Cancel
        </button>
      </div>
    </div>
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
    <div className="mb-2 ml-5 rounded-b-xl border border-t-0 border-border bg-card px-6 py-5">
      {editing ? (
        <ProviderForm
          initial={provider}
          onSave={async () => {
            await onRefresh()
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Details</h3>
              <div className="mt-2 space-y-1.5 text-sm">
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
                  <div className="mt-2 rounded-lg bg-muted/50 p-3 text-xs whitespace-pre-wrap text-foreground">
                    {provider.notes}
                  </div>
                )}
              </div>
            </div>

            <RequireRole>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="rounded-md border border-border px-3 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Edit Provider
                </button>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="rounded-md px-3 py-1 text-[11px] font-medium text-red-700 transition-colors hover:bg-red-50"
                  >
                    Delete
                  </button>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1">
                    <AlertTriangle className="size-3.5 text-red-600" />
                    <span className="text-[11px] text-red-700">
                      Delete provider?
                    </span>
                    <button
                      type="button"
                      onClick={onDelete}
                      className="rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-red-700"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="text-[10px] font-medium text-red-700 hover:underline"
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
              <h3 className="text-sm font-semibold text-foreground">
                Countries ({countries.length})
              </h3>
              <RequireRole>
                <button
                  type="button"
                  onClick={() => setShowAddCountry(true)}
                  className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
                >
                  <Plus className="size-3" />
                  Add
                </button>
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
                <p className="py-4 text-center text-xs text-muted-foreground">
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
      )}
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
    <div className="mt-2 flex items-end gap-2 rounded-lg bg-muted/50 p-3">
      <div className="flex-1">
        <label className="text-[10px] text-muted-foreground">
          Country Code
        </label>
        <input
          value={countryCode}
          onChange={(e) => setCountryCode(e.target.value)}
          placeholder="NG"
          maxLength={3}
          className="mt-0.5 h-7 w-full rounded-md border border-border bg-background px-2 text-xs uppercase text-foreground"
        />
      </div>
      <div className="flex-1">
        <label className="text-[10px] text-muted-foreground">
          Currency Code
        </label>
        <input
          value={currencyCode}
          onChange={(e) => setCurrencyCode(e.target.value)}
          placeholder="NGN"
          maxLength={3}
          className="mt-0.5 h-7 w-full rounded-md border border-border bg-background px-2 text-xs uppercase text-foreground"
        />
      </div>
      <button
        type="button"
        disabled={saving || !countryCode.trim() || !currencyCode.trim()}
        onClick={handleSave}
        className="h-7 rounded-md bg-foreground px-3 text-[11px] font-medium text-background disabled:opacity-50"
      >
        {saving ? '...' : 'Save'}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="h-7 rounded-md border border-border px-3 text-[11px] font-medium text-foreground hover:bg-muted"
      >
        Cancel
      </button>
    </div>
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

  if (editing) {
    return (
      <CountryForm
        providerId={providerId}
        initial={country}
        onSave={async () => {
          await onRefresh()
          setEditing(false)
        }}
        onCancel={() => setEditing(false)}
      />
    )
  }

  return (
    <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
      <div className="flex items-center gap-2">
        <Globe className="size-3.5 text-muted-foreground" />
        <span className="text-xs font-medium text-foreground">
          {country.countryCode}
        </span>
        <span className="text-xs text-muted-foreground">
          {country.currencyCode}
        </span>
        {country.isActive === false && (
          <span className="rounded-full bg-gray-200 px-1.5 py-0.5 text-[10px] font-medium text-gray-600">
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
              'rounded-md px-2 py-0.5 text-[10px] font-medium',
              country.isActive
                ? 'text-amber-700 hover:bg-amber-50'
                : 'text-green-700 hover:bg-green-50',
            )}
          >
            {country.isActive ? 'Deactivate' : 'Activate'}
          </button>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-md px-2 py-0.5 text-[10px] font-medium text-foreground hover:bg-muted"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="rounded-md px-2 py-0.5 text-[10px] font-medium text-red-700 hover:bg-red-50"
          >
            Delete
          </button>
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
      alert(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <form onSubmit={handleSearch} className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products..."
            className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          />
        </form>

        <select
          value={providerFilter}
          onChange={(e) => {
            setProviderFilter(e.target.value)
            fetchProducts({ providerId: e.target.value, page: 1 })
          }}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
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
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        >
          <option value="all">All visibility</option>
          <option value="visible">Visible</option>
          <option value="hidden">Hidden</option>
        </select>

        <RequireRole>
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Plus className="size-3.5" />
            Add Product
          </button>
        </RequireRole>
      </div>

      {(showAddForm || editingProduct) && (
        <div className="mt-4">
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
        </div>
      )}

      <div className="mt-4 space-y-1">
        {productsList.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl bg-muted/40 py-16 text-center">
            <Package className="size-8 text-muted-foreground/40" />
            <p className="mt-3 text-sm text-muted-foreground">
              No gift card products found.
            </p>
          </div>
        ) : (
          productsList.map((product) => (
            <div
              key={product.id}
              className="flex items-center gap-4 rounded-xl border border-border bg-card px-5 py-3 transition-colors hover:bg-muted/40"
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
                <p className="truncate text-sm font-medium text-foreground">
                  {product.displayName || product.name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {product.providerName} &middot; {product.countryCode} &middot;{' '}
                  {product.category ?? 'No category'}
                </p>
              </div>

              <div className="hidden items-center gap-3 text-xs sm:flex">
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
                      <Star className="size-3.5 fill-yellow-400 text-yellow-500" />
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
                  <button
                    type="button"
                    onClick={() => setEditingProduct(product)}
                    className="rounded-md px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(product.id)}
                    className="rounded-md p-1.5 text-red-600 transition-colors hover:bg-red-50"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </RequireRole>
            </div>
          ))
        )}
      </div>

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-4">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => fetchProducts({ page: page - 1 })}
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
            onClick={() => fetchProducts({ page: page + 1 })}
            className="rounded-full border border-border bg-background px-4 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}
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
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold text-foreground">
        {initial ? 'Edit Product' : 'Add Gift Card Product'}
      </h3>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className="text-[11px] text-muted-foreground">
            Provider *
          </label>
          <select
            value={providerId}
            onChange={(e) => setProviderId(e.target.value)}
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground"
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
          <label className="text-[11px] text-muted-foreground">
            External Product ID *
          </label>
          <input
            value={externalProductId}
            onChange={(e) => setExternalProductId(e.target.value)}
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm font-mono text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">Name *</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">
            Display Name
          </label>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">
            Country Code *
          </label>
          <input
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
            placeholder="NG"
            maxLength={3}
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm uppercase text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">
            Currency Code *
          </label>
          <input
            value={currencyCode}
            onChange={(e) => setCurrencyCode(e.target.value)}
            placeholder="NGN"
            maxLength={3}
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm uppercase text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">Category</label>
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">Image URL</label>
          <input
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">
            Display Order
          </label>
          <input
            type="number"
            value={displayOrder}
            onChange={(e) => setDisplayOrder(e.target.value)}
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">Min Value</label>
          <input
            value={minValue}
            onChange={(e) => setMinValue(e.target.value)}
            placeholder="0.00"
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">Max Value</label>
          <input
            value={maxValue}
            onChange={(e) => setMaxValue(e.target.value)}
            placeholder="0.00"
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">
            Fixed Values (comma-separated)
          </label>
          <input
            value={fixedValuesStr}
            onChange={(e) => setFixedValuesStr(e.target.value)}
            placeholder="500, 1000, 2000, 5000"
            className="mt-0.5 h-8 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground"
          />
        </div>
        <div className="flex items-center gap-4 sm:col-span-3">
          <label className="flex items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={isVisible}
              onChange={(e) => setIsVisible(e.target.checked)}
              className="rounded border-border"
            />
            Visible
          </label>
          <label className="flex items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="rounded border-border"
            />
            Featured
          </label>
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={saving || !providerId || !externalProductId.trim() || !name.trim() || !countryCode.trim() || !currencyCode.trim()}
          onClick={handleSubmit}
          className="rounded-md bg-foreground px-4 py-1.5 text-xs font-medium text-background transition-colors hover:bg-foreground/90 disabled:opacity-50"
        >
          {saving ? 'Saving...' : initial ? 'Update' : 'Create'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-border px-4 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
        >
          Cancel
        </button>
      </div>
    </div>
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
  const [expandedId, setExpandedId] = useState<string | null>(null)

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
    setExpandedId(null)
    fetchTx({ page: 1 })
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <form onSubmit={handleSearch} className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search buyer, tx ID..."
            className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          />
        </form>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setExpandedId(null)
            fetchTx({ status: e.target.value, page: 1 })
          }}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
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
            setExpandedId(null)
            fetchTx({ providerId: e.target.value, page: 1 })
          }}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        >
          <option value="">All providers</option>
          {providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
          {total}
        </span>
      </div>

      <div className="mt-4 space-y-1">
        {txList.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl bg-muted/40 py-16 text-center">
            <Receipt className="size-8 text-muted-foreground/40" />
            <p className="mt-3 text-sm text-muted-foreground">
              No transactions found.
            </p>
          </div>
        ) : (
          txList.map((tx) => (
            <div key={tx.id}>
              <button
                type="button"
                onClick={() =>
                  setExpandedId(expandedId === tx.id ? null : tx.id)
                }
                className={cn(
                  'flex w-full items-center gap-4 rounded-xl border px-5 py-3.5 text-left transition-colors',
                  expandedId === tx.id
                    ? 'border-ring bg-muted/60'
                    : 'border-border bg-card hover:bg-muted/40',
                )}
              >
                <div className="flex size-9 items-center justify-center rounded-full bg-muted ring-1 ring-border">
                  <Receipt className="size-4 text-muted-foreground" />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {tx.productName}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {tx.buyerName ?? tx.buyerEmail} &middot;{' '}
                    {tx.providerName}
                  </p>
                </div>

                <div className="hidden items-center gap-3 sm:flex">
                  <span className="text-sm font-medium tabular-nums text-foreground">
                    {formatPrice(tx.value, tx.currencyCode)}
                  </span>
                  <StatusBadge
                    status={tx.status}
                    colors={TX_STATUS_COLORS}
                  />
                </div>

                <span className="hidden text-[11px] tabular-nums text-muted-foreground lg:block">
                  {formatRelativeDate(tx.createdAt)}
                </span>

                {expandedId === tx.id ? (
                  <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                )}
              </button>

              {expandedId === tx.id && (
                <div className="mb-2 ml-5 rounded-b-xl border border-t-0 border-border bg-card px-6 py-5">
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                    <div className="space-y-1.5 text-sm">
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

                    <div className="space-y-1.5 text-sm">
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
                        <div className="mt-2 rounded-lg bg-red-50 p-3 text-xs text-red-700">
                          <div className="flex items-center gap-1.5">
                            <XCircle className="size-3.5" />
                            <span className="font-medium">Error</span>
                          </div>
                          <p className="mt-1">{tx.errorMessage}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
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
              fetchTx({ page: page - 1 })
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
              fetchTx({ page: page + 1 })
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
      <span className="text-xs text-muted-foreground">{label}:</span>
      <span className="text-xs text-foreground">{value}</span>
    </div>
  )
}
