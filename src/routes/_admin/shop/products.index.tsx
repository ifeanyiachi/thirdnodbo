import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Package, Star, Pencil, Trash2, Download, Upload } from 'lucide-react'
import {
  getAdminProducts,
  deleteAdminProduct,
  getProductsForExport,
} from '@/lib/admin-products.functions'
import { productsToCsv, type ProductColumn } from '@/lib/product-csv'
import { COUNTRY_OPTIONS } from '@/lib/country'
import { Badge } from '@/components/ui/badge'
import { cn, formatPrice } from '@/lib/utils'
import { RequireRole } from '@/components/admin/require-role'
import { filterClass } from '@/components/ui/input'
import { Page, PageHeader, EmptyState, SearchField, Toolbar, DataTable, THead, Th, TBody, Td, LoadMore } from '@/components/admin/page'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/sonner'
import { ImportProductsPanel } from '@/components/admin/shop/import-products-panel'
import { downloadCsv } from '@/lib/download'

export const Route = createFileRoute('/_admin/shop/products/')({
  loader: () => getAdminProducts({ data: {} }),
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
  active: 'bg-success-soft text-success-strong',
  out_of_stock: 'bg-warning-soft text-warning-strong',
  archived: 'bg-destructive-soft text-destructive-strong',
}

function ProductsPage() {
  const initial = Route.useLoaderData()
  const [products, setProducts] = useState(initial.items)
  const [total, setTotal] = useState(initial.total)
  const [nextOffset, setNextOffset] = useState(initial.nextOffset)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  // What the list shows now, which is also what the export holds. The search box may have moved on.
  const [shown, setShown] = useState({ search: '', status: 'all' })
  const [isPending, setIsPending] = useState(false)
  const [importing, setImporting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  async function load(filters = shown, offset = 0) {
    setLoading(true)
    try {
      const result = await getAdminProducts({ data: { ...filters, offset } })
      setProducts((prev) => (offset ? [...prev, ...result.items] : result.items))
      setTotal(result.total)
      setNextOffset(result.nextOffset)
      setShown(filters)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load the products')
    } finally {
      setLoading(false)
    }
  }

  async function handleExport() {
    setExporting(true)
    try {
      const rows: Record<ProductColumn, string>[] = []
      for (let offset: number | null = 0; offset !== null; ) {
        const part: Awaited<ReturnType<typeof getProductsForExport>> = await getProductsForExport({ data: { ...shown, offset } })
        rows.push(...part.rows)
        offset = part.nextOffset
      }
      if (rows.length === 0) toast.error('There are no products to export')
      else downloadCsv(productsToCsv(rows), `thirdnod-products-${new Date().toISOString().slice(0, 10)}.csv`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not export the products')
    } finally {
      setExporting(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteAdminProduct({ data: id })
      await load()
      setConfirmDeleteId(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete the product')
    } finally {
      setIsPending(false)
    }
  }

  return (
    <Page>
      <PageHeader
        title="Products"
        count={total}
        description="All products across vendors. To add one product, go to its vendor's page."
        actions={
          <>
            <Button variant="outline" onClick={handleExport} disabled={exporting}>
              <Download />
              {exporting ? 'Exporting...' : 'Export CSV'}
            </Button>
            <RequireRole>
              <Button variant="brand" onClick={() => setImporting(true)}>
                <Upload />
                Import CSV
              </Button>
            </RequireRole>
          </>
        }
      />

      <div className="mt-6">
        <Toolbar>
          <SearchField
            value={search}
            onChange={setSearch}
            onSubmit={(e) => {
              e.preventDefault()
              void load({ search, status: statusFilter })
            }}
            placeholder="Search name or SKU..."
          />
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              void load({ search, status: e.target.value })
            }}
            className={filterClass}
          >
            <option value="all">All statuses</option>
            {(Object.keys(STATUS_LABELS) as ProductStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </Toolbar>

        {products.length === 0 ? (
          <EmptyState icon={Package} title="No products found" />
        ) : (
          <DataTable>
            <THead>
              <Th>Product</Th>
              <Th className="hidden md:table-cell">Vendor</Th>
              <Th className="text-right">Price</Th>
              <Th className="text-right">Stock</Th>
              <Th>Status</Th>
              <Th><span className="sr-only">Actions</span></Th>
            </THead>
            <TBody>
            {products.map((product) => (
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
            </TBody>
          </DataTable>
        )}
      </div>

      {nextOffset !== null && <LoadMore loading={loading} onClick={() => void load(shown, nextOffset)} />}

      <ImportProductsPanel open={importing} onClose={() => setImporting(false)} onImported={() => void load()} />
    </Page>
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
    <tr className="transition-colors hover:bg-muted/40">
      <Td>
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
            {product.primaryImageUrl ? (
              <img src={product.primaryImageUrl} alt="" loading="lazy" decoding="async" className="size-10 object-cover" />
            ) : (
              <Package className="size-4 text-muted-foreground" />
            )}
          </span>
          <div className="min-w-0">
            <Link
              to="/shop/products/$productId"
              params={{ productId: product.id }}
              search={{ fromVendor: undefined }}
              className="font-medium text-foreground hover:underline"
            >
              {product.name}
            </Link>
            {product.isFeatured && (
              <Star aria-label="Featured" className="ml-1.5 inline size-3.5 fill-warning align-[-2px] text-warning" />
            )}
            <p className="text-caption text-muted-foreground">
              {[product.sku, product.variantCount > 0 && `${product.variantCount} variant${product.variantCount !== 1 ? 's' : ''}`]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>
      </Td>
      <Td className="hidden md:table-cell">
        {product.vendorId ? (
          <>
            <Link
              to="/shop/vendors/$vendorId"
              params={{ vendorId: product.vendorId }}
              className="text-foreground hover:underline"
            >
              {product.vendorName}
            </Link>
            <p className="text-caption text-muted-foreground">{countryName}</p>
          </>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </Td>
      <Td className="text-right whitespace-nowrap tabular-nums">
        {product.salePrice && (
          <span className="mr-2 text-body-sm text-muted-foreground line-through">
            {formatPrice(product.basePrice, product.vendorCurrencyCode ?? 'NGN')}
          </span>
        )}
        {formatPrice(product.salePrice ?? product.basePrice, product.vendorCurrencyCode ?? 'NGN')}
      </Td>
      <Td
        className={cn(
          'text-right tabular-nums',
          (product.stockQuantity ?? 0) <= 0
            ? 'font-medium text-destructive-strong'
            : (product.stockQuantity ?? 0) <= 10
              ? 'text-warning-strong'
              : 'text-muted-foreground',
        )}
      >
        {product.stockQuantity ?? 0}
      </Td>
      <Td>
        <Badge shape="pill" className={STATUS_COLORS[status]}>{STATUS_LABELS[status]}</Badge>
      </Td>
      <Td>
      {confirmDelete ? (
        <div className="flex items-center justify-end gap-2">
          <span className="text-caption text-destructive">Delete?</span>
          <button
            type="button"
            onClick={onConfirmDelete}
            disabled={isPending}
            className="text-caption font-semibold text-destructive hover:underline"
          >
            Yes
          </button>
          <button
            type="button"
            onClick={onCancelDelete}
            className="text-caption text-muted-foreground hover:underline"
          >
            No
          </button>
        </div>
      ) : (
        <div className="flex justify-end gap-1 ">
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
      </Td>
    </tr>
  )
}
