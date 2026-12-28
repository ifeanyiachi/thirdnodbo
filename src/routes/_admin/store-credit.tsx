import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  Plus,
  Pencil,
  Trash2,
  Package,
  Settings2,
  Wallet,
  Users,
  LinkIcon,
  Clock,
  AlertTriangle,
} from 'lucide-react'
import {
  getStoreCreditProducts,
  createStoreCreditProduct,
  updateStoreCreditProduct,
  deleteStoreCreditProduct,
  getStoreCreditSettings,
  updateStoreCreditSettings,
  getStoreCreditOverview,
  getStoreCreditExpiryReport,
} from '@/lib/admin-store-credit.functions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Route as AdminRoute } from '@/routes/_admin'
import { cn, formatPrice } from '@/lib/utils'
import { RequireRole, useHasRole } from '@/components/admin/require-role'
import { withCode } from '@/components/admin/confirm-code'

export const Route = createFileRoute('/_admin/store-credit')({
  loader: async () => {
    const [products, settings, overview, expiryReport] = await Promise.all([
      getStoreCreditProducts(),
      getStoreCreditSettings(),
      getStoreCreditOverview(),
      getStoreCreditExpiryReport(),
    ])
    return { products, settings, overview, expiryReport }
  },
  component: StoreCreditPage,
})

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

type ProductStatus = 'draft' | 'active' | 'archived'

const STATUS_LABELS: Record<ProductStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  archived: 'Archived',
}

const STATUS_COLORS: Record<ProductStatus, string> = {
  draft: 'bg-muted text-muted-foreground',
  active: 'bg-emerald-100 text-emerald-700',
  archived: 'bg-red-100 text-red-700',
}

function StoreCreditPage() {
  const { products, settings, overview, expiryReport } = Route.useLoaderData()
  const { user } = AdminRoute.useRouteContext()

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border px-8 py-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Store Credit
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Manage store credit products, settings, and view wallet overview.
          </p>
        </div>
        {(user.adminRole === 'admin' || user.adminRole === 'super_admin') && (
          <Link to="/users" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground hover:bg-muted">
            <Plus className="size-3.5" /> Grant to user
          </Link>
        )}
      </div>

      <div className="flex-1 px-8 py-6">
        <div className="mb-6 grid grid-cols-3 gap-4">
          <OverviewCard
            icon={Users}
            label="Active Wallets"
            value={overview.totalWallets.toLocaleString()}
          />
          <OverviewCard
            icon={Wallet}
            label="Total Balance"
            value={formatPrice(overview.totalBalance, 'NGN')}
          />
          <OverviewCard
            icon={LinkIcon}
            label="Pending Gift Links"
            value={overview.pendingGiftLinks.toLocaleString()}
          />
        </div>

        <Tabs defaultValue="products">
          <TabsList>
            <TabsTrigger value="products">Products</TabsTrigger>
            <TabsTrigger value="expiry">Expiry Report</TabsTrigger>
            <RequireRole>
              <TabsTrigger value="settings">Settings</TabsTrigger>
            </RequireRole>
          </TabsList>

          <TabsContent value="products" className="mt-4">
            <ProductsTab products={products} />
          </TabsContent>

          <TabsContent value="expiry" className="mt-4">
            <ExpiryReportTab report={expiryReport} />
          </TabsContent>

          <RequireRole>
            <TabsContent value="settings" className="mt-4">
              <SettingsTab settings={settings} />
            </TabsContent>
          </RequireRole>
        </Tabs>
      </div>
    </div>
  )
}

function OverviewCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Wallet
  label: string
  value: string
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Icon className="size-3.5" />
        {label}
      </div>
      <p className="mt-1.5 text-lg font-semibold tabular-nums text-foreground">
        {value}
      </p>
    </div>
  )
}

type Product = Awaited<ReturnType<typeof getStoreCreditProducts>>[number]

function ProductsTab({ products }: { products: Product[] }) {
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [editProduct, setEditProduct] = useState<Product | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteStoreCreditProduct({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {products.length}{' '}
          {products.length === 1 ? 'product' : 'products'}
        </p>
        <RequireRole>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setEditProduct(null)
              setShowForm(true)
            }}
            className="gap-1.5"
          >
            <Plus className="size-3.5" />
            Add Product
          </Button>
        </RequireRole>
      </div>

      {showForm && (
        <ProductForm
          product={editProduct}
          onClose={() => {
            setShowForm(false)
            setEditProduct(null)
          }}
        />
      )}

      {products.length === 0 ? (
        <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
          <p className="text-sm text-muted-foreground">
            No store credit products yet
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card divide-y divide-border">
          {products.map((product) => (
            <div
              key={product.id}
              className="group flex items-center gap-4 px-5 py-3.5"
            >
              <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted/50">
                {product.primaryImageUrl ? (
                  <img
                    src={product.primaryImageUrl}
                    alt={product.name}
                    loading="lazy"
                    decoding="async"
                    className="size-10 object-cover"
                  />
                ) : (
                  <Package className="size-4 text-muted-foreground" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">
                  {product.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {product.isCustomAmount
                    ? `Custom amount (max ${formatPrice(product.customAmountMax ?? '0', 'NGN')})`
                    : `Fixed: ${formatPrice(product.basePrice, 'NGN')}`}
                </p>
              </div>

              <Badge
                className={cn(
                  'text-[10px] font-medium',
                  STATUS_COLORS[product.status as ProductStatus],
                )}
              >
                {STATUS_LABELS[product.status as ProductStatus] ??
                  product.status}
              </Badge>

              {confirmDeleteId === product.id ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-destructive">Delete?</span>
                  <button
                    type="button"
                    onClick={() => handleDelete(product.id)}
                    disabled={isPending}
                    className="text-xs font-semibold text-destructive hover:underline"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="text-xs text-muted-foreground hover:underline"
                  >
                    No
                  </button>
                </div>
              ) : (
                <RequireRole>
                  <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => {
                        setEditProduct(product)
                        setShowForm(true)
                      }}
                      className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(product.id)}
                      className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </RequireRole>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function ProductForm({
  product,
  onClose,
}: {
  product: Product | null
  onClose: () => void
}) {
  const router = useRouter()
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState('')
  const [name, setName] = useState(product?.name ?? '')
  const [basePrice, setBasePrice] = useState(product?.basePrice ?? '')
  const [isCustomAmount, setIsCustomAmount] = useState(
    product?.isCustomAmount ?? false,
  )
  const [customAmountMax, setCustomAmountMax] = useState(
    product?.customAmountMax ?? '',
  )
  const [status, setStatus] = useState<ProductStatus>(
    (product?.status as ProductStatus) ?? 'active',
  )

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setIsPending(true)
    try {
      if (product) {
        await updateStoreCreditProduct({
          data: {
            id: product.id,
            name,
            basePrice: isCustomAmount ? '0' : basePrice,
            isCustomAmount,
            customAmountMax: isCustomAmount ? customAmountMax : null,
            status,
          },
        })
      } else {
        await createStoreCreditProduct({
          data: {
            name,
            basePrice: isCustomAmount ? '0' : basePrice,
            isCustomAmount,
            customAmountMax: isCustomAmount ? customAmountMax : undefined,
          },
        })
      }
      await router.invalidate()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setIsPending(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-4 rounded-xl border border-border bg-card p-5"
    >
      <h3 className="mb-4 text-sm font-semibold text-foreground">
        {product ? 'Edit Product' : 'New Store Credit Product'}
      </h3>

      {error && (
        <p className="mb-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className={inputClass}
            placeholder="e.g. ₦5,000 Credit"
          />
        </div>
        {!isCustomAmount && (
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Amount (NGN)
            </label>
            <input
              type="number"
              value={basePrice}
              onChange={(e) => setBasePrice(e.target.value)}
              required
              min="0"
              step="0.01"
              className={inputClass}
              placeholder="5000"
            />
          </div>
        )}
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="isCustomAmount"
            checked={isCustomAmount}
            onChange={(e) => setIsCustomAmount(e.target.checked)}
            className="size-4 rounded border-border"
          />
          <label
            htmlFor="isCustomAmount"
            className="text-sm text-foreground"
          >
            Allow custom amount
          </label>
        </div>
        {isCustomAmount && (
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Max Custom Amount (NGN)
            </label>
            <input
              type="number"
              value={customAmountMax}
              onChange={(e) => setCustomAmountMax(e.target.value)}
              min="0"
              step="0.01"
              className={inputClass}
              placeholder="100000"
            />
          </div>
        )}
        {product && (
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ProductStatus)}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
            >
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        )}
      </div>

      <div className="mt-4 flex gap-2">
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? 'Saving...' : product ? 'Update' : 'Create'}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
        >
          Cancel
        </Button>
      </div>
    </form>
  )
}

type ExpiryReport = Awaited<ReturnType<typeof getStoreCreditExpiryReport>>

function ExpiryReportTab({ report }: { report: ExpiryReport }) {
  return (
    <div className="space-y-6">
      {/* Summary cards */}
      <div>
        <h3 className="mb-3 text-sm font-semibold text-foreground">
          Credit Expiry Summary
        </h3>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <ExpiryCard
            label="Expiring in 30 days"
            count={report.credits.expiring30d.count}
            amount={formatPrice(report.credits.expiring30d.total, 'NGN')}
            variant="warning"
          />
          <ExpiryCard
            label="Expiring in 60 days"
            count={report.credits.expiring60d.count}
            amount={formatPrice(report.credits.expiring60d.total, 'NGN')}
            variant="info"
          />
          <ExpiryCard
            label="Expiring in 90 days"
            count={report.credits.expiring90d.count}
            amount={formatPrice(report.credits.expiring90d.total, 'NGN')}
            variant="muted"
          />
          <ExpiryCard
            label="Expired (last 30 days)"
            count={report.credits.recentlyExpired.count}
            amount={formatPrice(report.credits.recentlyExpired.total, 'NGN')}
            variant="destructive"
          />
        </div>
      </div>

      {/* Gift link expiry */}
      <div>
        <h3 className="mb-3 text-sm font-semibold text-foreground">
          Gift Link Expiry
        </h3>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Clock className="size-3.5" />
              Expiring in 30 days
            </div>
            <p className="mt-1.5 text-lg font-semibold tabular-nums text-foreground">
              {report.giftLinks.expiring30d}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <AlertTriangle className="size-3.5" />
              Expired (last 30 days)
            </div>
            <p className="mt-1.5 text-lg font-semibold tabular-nums text-foreground">
              {report.giftLinks.recentlyExpired}
            </p>
          </div>
        </div>
      </div>

      {/* Upcoming expirations table */}
      <div>
        <h3 className="mb-3 text-sm font-semibold text-foreground">
          Upcoming Credit Expirations (next 90 days)
        </h3>
        {report.upcomingExpirations.length === 0 ? (
          <div className="flex min-h-32 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
            <p className="text-sm text-muted-foreground">
              No credits expiring in the next 90 days
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3">Days Left</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {report.upcomingExpirations.map((item) => {
                  const expiresAt = new Date(item.expiresAt!)
                  const daysLeft = Math.ceil(
                    (expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24),
                  )
                  return (
                    <tr key={item.txId} className="text-foreground">
                      <td className="px-4 py-3">
                        <p className="font-medium">{item.userName ?? 'Unknown'}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.userEmail}
                        </p>
                      </td>
                      <td className="px-4 py-3 tabular-nums font-medium">
                        {formatPrice(item.amount, 'NGN')}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {expiresAt.toLocaleDateString('en-NG', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                            daysLeft <= 7
                              ? 'bg-red-100 text-red-700'
                              : daysLeft <= 30
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-muted text-muted-foreground',
                          )}
                        >
                          {daysLeft}d
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function ExpiryCard({
  label,
  count,
  amount,
  variant,
}: {
  label: string
  count: number
  amount: string
  variant: 'warning' | 'info' | 'muted' | 'destructive'
}) {
  const iconColors = {
    warning: 'text-amber-500',
    info: 'text-blue-500',
    muted: 'text-muted-foreground',
    destructive: 'text-red-500',
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Clock className={cn('size-3.5', iconColors[variant])} />
        {label}
      </div>
      <p className="mt-1.5 text-lg font-semibold tabular-nums text-foreground">
        {amount}
      </p>
      <p className="text-xs text-muted-foreground">
        {count} {count === 1 ? 'transaction' : 'transactions'}
      </p>
    </div>
  )
}

function SettingsTab({
  settings,
}: {
  settings: { maxBalance: number; expiryDays: number }
}) {
  const router = useRouter()
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const canChangeLimit = useHasRole('super_admin')
  const [maxBalance, setMaxBalance] = useState(String(settings.maxBalance))
  const [expiryDays, setExpiryDays] = useState(String(settings.expiryDays))

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSuccess(false)
    setIsPending(true)
    try {
      await withCode(() => updateStoreCreditSettings({
        data: {
          ...(canChangeLimit ? { maxBalance: Number(maxBalance) } : {}),
          expiryDays: Number(expiryDays),
        },
      }))
      await router.invalidate()
      setSuccess(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setIsPending(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-lg rounded-xl border border-border bg-card p-5"
    >
      <div className="mb-4 flex items-center gap-2">
        <Settings2 className="size-4 text-muted-foreground" />
        <h3 className="text-sm font-semibold text-foreground">
          Store Credit Settings
        </h3>
      </div>

      {error && (
        <p className="mb-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {success && (
        <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Settings saved.
        </p>
      )}

      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Maximum Wallet Balance (NGN)
          </label>
          <input
            type="number"
            value={maxBalance}
            readOnly={!canChangeLimit}
            title={canChangeLimit ? undefined : 'Only a super admin can change this'}
            onChange={(e) => setMaxBalance(e.target.value)}
            required
            min="0"
            className={inputClass}
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Users cannot hold more than this amount in their wallet.
          </p>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Gift Link Expiry (days)
          </label>
          <input
            type="number"
            value={expiryDays}
            onChange={(e) => setExpiryDays(e.target.value)}
            required
            min="1"
            className={inputClass}
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Unclaimed gift links expire after this many days.
          </p>
        </div>
      </div>

      <div className="mt-4">
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? 'Saving...' : 'Save Settings'}
        </Button>
      </div>
    </form>
  )
}
