import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  Search,
  Package,
  Star,
  Pencil,
  Trash2,
} from 'lucide-react'
import {
  getAdminProducts,
  deleteAdminProduct,
} from '@/lib/admin-products.functions'
import { COUNTRY_OPTIONS } from '@/lib/country'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { RequireRole } from '@/components/admin/require-role'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

export const Route = createFileRoute('/_admin/shop/products/')({
  loader: async () => {
    const data = await getAdminProducts({ data: {} })
    return data.items
  },
  component: ProductsPage,
})

type ProductData = Awaited<ReturnType<typeof getAdminProducts>>
type Product = ProductData['items'][number]

type ProductStatus = 'draft' | 'active' | 'out_of_stock' | 'archived'

const STATUS_LABELS: Record<ProductStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  out_of_stock: 'Out of Stock',
  archived: 'Archived',
}

const STATUS_COLORS: Record<ProductStatus, string> = {
  draft: 'bg-muted text-muted-foreground',
  active: 'bg-emerald-100 text-emerald-700',
  out_of_stock: 'bg-amber-100 text-amber-700',
  archived: 'bg-red-100 text-red-700',
}

function ProductsPage() {
  const products = Route.useLoaderData()
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [isPending, setIsPending] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  const filtered = products.filter((p) => {
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false
    if (statusFilter !== 'all' && p.status !== statusFilter) return false
    return true
  })

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteAdminProduct({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Products
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          All products across vendors. To add a product, go to a vendor's page.
        </p>
      </div>

      <div className="flex-1 px-8 py-6">
        <div className="mb-4 flex items-center gap-3">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products..."
              className={cn(inputClass, 'pl-9')}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          >
            <option value="all">All statuses</option>
            {(Object.keys(STATUS_LABELS) as ProductStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>

        <p className="mb-3 text-sm text-muted-foreground">
          {filtered.length} {filtered.length === 1 ? 'product' : 'products'}
        </p>

        {filtered.length === 0 ? (
          <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
            <p className="text-sm text-muted-foreground">No products found</p>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card divide-y divide-border">
            {filtered.map((product) => (
              <ProductRow
                key={product.id}
                product={product}
                confirmDelete={confirmDeleteId === product.id}
                onDelete={() => setConfirmDeleteId(product.id)}
                onConfirmDelete={() => handleDelete(product.id)}
                onCancelDelete={() => setConfirmDeleteId(null)}
                isPending={isPending}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function ProductRow({
  product,
  confirmDelete,
  onDelete,
  onConfirmDelete,
  onCancelDelete,
  isPending,
}: {
  product: Product
  confirmDelete: boolean
  onDelete: () => void
  onConfirmDelete: () => void
  onCancelDelete: () => void
  isPending: boolean
}) {
  const status = product.status as ProductStatus
  const countryName =
    COUNTRY_OPTIONS.find((c) => c.code === product.vendorCountryCode)?.name ??
    product.vendorCountryCode

  return (
    <div className="group flex items-center gap-4 px-5 py-3.5">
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
        <Link
          to="/shop/products/$productId"
          params={{ productId: product.id }}
          search={{ fromVendor: undefined }}
          className="text-sm font-medium text-foreground hover:underline"
        >
          {product.name}
        </Link>
        <div className="flex items-center gap-2 mt-0.5">
          <Link
            to="/shop/vendors/$vendorId"
            params={{ vendorId: product.vendorId! }}
            className="text-xs text-muted-foreground hover:text-foreground hover:underline"
          >
            {product.vendorName}
          </Link>
          <span className="text-xs text-muted-foreground">&middot;</span>
          <span className="text-xs text-muted-foreground">{countryName}</span>
          {product.sku && (
            <>
              <span className="text-xs text-muted-foreground">&middot;</span>
              <span className="text-xs text-muted-foreground">{product.sku}</span>
            </>
          )}
          {product.variantCount > 0 && (
            <span className="text-xs text-muted-foreground">
              &middot; {product.variantCount} variant{product.variantCount !== 1 ? 's' : ''}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 text-sm tabular-nums text-foreground">
        {product.salePrice ? (
          <>
            <span className="text-muted-foreground line-through">
              {product.vendorCurrencyCode} {product.basePrice}
            </span>
            <span className="font-medium">
              {product.vendorCurrencyCode} {product.salePrice}
            </span>
          </>
        ) : (
          <span>{product.vendorCurrencyCode} {product.basePrice}</span>
        )}
      </div>

      <div className="w-16 text-center">
        <span
          className={cn(
            'text-xs tabular-nums',
            (product.stockQuantity ?? 0) <= 0
              ? 'text-red-600 font-medium'
              : (product.stockQuantity ?? 0) <= 10
                ? 'text-amber-600'
                : 'text-muted-foreground',
          )}
        >
          {product.stockQuantity ?? 0}
        </span>
      </div>

      <Badge
        className={cn(
          'text-[10px] font-medium',
          STATUS_COLORS[status],
        )}
      >
        {STATUS_LABELS[status]}
      </Badge>

      {product.isFeatured && (
        <Star className="size-3.5 fill-amber-400 text-amber-400" />
      )}

      {confirmDelete ? (
        <div className="flex items-center gap-2">
          <span className="text-xs text-destructive">Delete?</span>
          <button
            type="button"
            onClick={onConfirmDelete}
            disabled={isPending}
            className="text-xs font-semibold text-destructive hover:underline"
          >
            Yes
          </button>
          <button
            type="button"
            onClick={onCancelDelete}
            className="text-xs text-muted-foreground hover:underline"
          >
            No
          </button>
        </div>
      ) : (
        <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <Link
            to="/shop/products/$productId"
            params={{ productId: product.id }}
            search={{ fromVendor: undefined }}
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Pencil className="size-3.5" />
          </Link>
          <RequireRole>
            <button
              type="button"
              onClick={onDelete}
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </button>
          </RequireRole>
        </div>
      )}
    </div>
  )
}
