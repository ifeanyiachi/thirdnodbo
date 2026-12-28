import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  ArrowLeft,
  Plus,
  Package,
  Pencil,
  Eye,
  EyeOff,
  CheckSquare,
  X,
} from 'lucide-react'
import {
  getAdminVendorDetail,
  getAdminVendors,
  upsertAdminVendor,
  transferProducts,
} from '@/lib/admin-vendors.functions'
import { getAdminCategories } from '@/lib/admin-categories.functions'
import {
  upsertAdminProduct,
  deleteAdminProduct,
  bulkDeleteAdminProducts,
  addAdminProductImage,
} from '@/lib/admin-products.functions'
import { COUNTRY_OPTIONS } from '@/lib/country'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DEFAULT_PRODUCT_FORM, type ProductFormState } from '@/components/admin/shop/vendor-detail-constants'
import { VendorEditForm } from '@/components/admin/shop/vendor-edit-form'
import { AddProductForm } from '@/components/admin/shop/add-product-form'
import { BulkActionBar } from '@/components/admin/shop/bulk-action-bar'
import { ProductRow } from '@/components/admin/shop/product-row'
import { RequireRole } from '@/components/admin/require-role'

export const Route = createFileRoute('/_admin/shop/vendors/$vendorId')({
  loader: async ({ params }) => {
    const [vendor, categories, vendors] = await Promise.all([
      getAdminVendorDetail({ data: params.vendorId }),
      getAdminCategories(),
      getAdminVendors(),
    ])
    return { vendor, categories, vendors }
  },
  component: VendorDetailPage,
})

function VendorDetailPage() {
  const { vendor, categories, vendors } = Route.useLoaderData()
  const router = useRouter()
  const [isAddingProduct, setIsAddingProduct] = useState(false)
  const [isEditingVendor, setIsEditingVendor] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [productForm, setProductForm] = useState<ProductFormState>(DEFAULT_PRODUCT_FORM)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [transferState, setTransferState] = useState<{
    productId: string
    targetVendorId: string
  } | null>(null)
  const [bulkMode, setBulkMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkAction, setBulkAction] = useState<'transfer' | 'delete' | null>(null)
  const [bulkTargetVendorId, setBulkTargetVendorId] = useState('')

  const [vendorForm, setVendorForm] = useState({
    name: vendor.vendor.name,
    countryCode: vendor.vendor.countryCode,
    currencyCode: vendor.vendor.currencyCode,
    contactName: vendor.vendor.contactName ?? '',
    contactEmail: vendor.vendor.contactEmail ?? '',
    contactPhone: vendor.vendor.contactPhone ?? '',
    notes: vendor.vendor.notes ?? '',
    isActive: vendor.vendor.isActive ?? true,
  })

  const v = vendor.vendor
  const countryName =
    COUNTRY_OPTIONS.find((c) => c.code === v.countryCode)?.name ??
    v.countryCode

  const otherVendors = vendors.filter((ov) => ov.id !== v.id)

  async function handleSaveProduct() {
    if (!productForm.name.trim() || !productForm.basePrice.trim()) return
    setIsPending(true)
    try {
      const result = await upsertAdminProduct({
        data: {
          name: productForm.name,
          description: productForm.description || null,
          sku: productForm.sku || null,
          vendorId: v.id,
          basePrice: productForm.basePrice,
          salePrice: productForm.salePrice || null,
          weightGrams: productForm.weightGrams
            ? Number(productForm.weightGrams)
            : null,
          status: productForm.status,
          stockQuantity: productForm.stockQuantity,
          lowStockThreshold: productForm.lowStockThreshold,
          isFeatured: productForm.isFeatured,
          displayOrder: productForm.displayOrder,
          categoryIds: productForm.categoryIds,
        },
      })
      if (productForm.imageUrl && result.id) {
        await addAdminProductImage({
          data: {
            productId: result.id,
            imageUrl: productForm.imageUrl,
            isPrimary: true,
          },
        })
      }
      await router.invalidate()
      setIsAddingProduct(false)
      setProductForm(DEFAULT_PRODUCT_FORM)
    } finally {
      setIsPending(false)
    }
  }

  async function handleDeleteProduct(id: string) {
    setIsPending(true)
    try {
      await deleteAdminProduct({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } finally {
      setIsPending(false)
    }
  }

  async function handleSaveVendor() {
    if (!vendorForm.name.trim()) return
    setIsPending(true)
    try {
      await upsertAdminVendor({
        data: {
          id: v.id,
          name: vendorForm.name.trim(),
          countryCode: vendorForm.countryCode,
          currencyCode: vendorForm.currencyCode,
          contactName: vendorForm.contactName || null,
          contactEmail: vendorForm.contactEmail || null,
          contactPhone: vendorForm.contactPhone || null,
          notes: vendorForm.notes || null,
          isActive: vendorForm.isActive,
        },
      })
      await router.invalidate()
      setIsEditingVendor(false)
    } finally {
      setIsPending(false)
    }
  }

  async function handleTransfer() {
    if (!transferState) return
    setIsPending(true)
    try {
      await transferProducts({
        data: {
          productIds: [transferState.productId],
          targetVendorId: transferState.targetVendorId,
        },
      })
      await router.invalidate()
      setTransferState(null)
    } finally {
      setIsPending(false)
    }
  }

  function exitBulkMode() {
    setBulkMode(false)
    setSelectedIds(new Set())
    setBulkAction(null)
    setBulkTargetVendorId('')
  }

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll() {
    if (selectedIds.size === vendor.products.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(vendor.products.map((p) => p.id)))
    }
  }

  async function handleBulkTransfer() {
    if (selectedIds.size === 0 || !bulkTargetVendorId) return
    setIsPending(true)
    try {
      await transferProducts({
        data: {
          productIds: [...selectedIds],
          targetVendorId: bulkTargetVendorId,
        },
      })
      await router.invalidate()
      exitBulkMode()
    } finally {
      setIsPending(false)
    }
  }

  async function handleBulkDelete() {
    if (selectedIds.size === 0) return
    setIsPending(true)
    try {
      await bulkDeleteAdminProducts({ data: [...selectedIds] })
      await router.invalidate()
      exitBulkMode()
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <Link
          to="/shop/vendors"
          className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3" />
          Vendors
        </Link>
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {v.name}
          </h1>
          <Badge variant="outline" className="text-xs">
            {countryName}
          </Badge>
          <Badge variant="outline" className="text-xs">
            {v.currencyCode}
          </Badge>
          {v.isActive ? (
            <span className="flex items-center gap-1 text-xs text-emerald-600">
              <Eye className="size-3" />
              Active
            </span>
          ) : (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <EyeOff className="size-3" />
              Inactive
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 px-8 py-6 space-y-6">
        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-foreground">
              Vendor Details
            </h2>
            {!isEditingVendor && (
              <RequireRole>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setIsEditingVendor(true)}
                  className="gap-1.5"
                >
                  <Pencil className="size-3" />
                  Edit
                </Button>
              </RequireRole>
            )}
          </div>

          {isEditingVendor ? (
            <VendorEditForm
              vendorForm={vendorForm}
              setVendorForm={setVendorForm}
              vendorIsActive={v.isActive ?? true}
              isPending={isPending}
              onSave={handleSaveVendor}
              onCancel={() => setIsEditingVendor(false)}
            />
          ) : (
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground">Contact</p>
                <p className="text-foreground">
                  {v.contactName || 'Not set'}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Email</p>
                <p className="text-foreground">
                  {v.contactEmail || 'Not set'}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Phone</p>
                <p className="text-foreground">
                  {v.contactPhone || 'Not set'}
                </p>
              </div>
              {v.notes && (
                <div className="col-span-3">
                  <p className="text-muted-foreground">Notes</p>
                  <p className="text-foreground">{v.notes}</p>
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Products ({vendor.products.length})
            </h2>
            {!isAddingProduct && (
              <RequireRole>
                <div className="flex items-center gap-2">
                  {vendor.products.length > 0 && !bulkMode && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setBulkMode(true)}
                      className="gap-1.5"
                    >
                      <CheckSquare className="size-3.5" />
                      Bulk actions
                    </Button>
                  )}
                  {bulkMode && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={exitBulkMode}
                      className="gap-1.5"
                    >
                      <X className="size-3.5" />
                      Cancel
                    </Button>
                  )}
                  {!bulkMode && (
                    <Button
                      size="sm"
                      onClick={() => setIsAddingProduct(true)}
                      className="gap-1.5"
                    >
                      <Plus className="size-3.5" />
                      Add product
                    </Button>
                  )}
                </div>
              </RequireRole>
            )}
          </div>

          {bulkMode && selectedIds.size > 0 && (
            <BulkActionBar
              selectedCount={selectedIds.size}
              bulkAction={bulkAction}
              setBulkAction={setBulkAction}
              bulkTargetVendorId={bulkTargetVendorId}
              setBulkTargetVendorId={setBulkTargetVendorId}
              otherVendors={otherVendors}
              isPending={isPending}
              onBulkTransfer={handleBulkTransfer}
              onBulkDelete={handleBulkDelete}
            />
          )}

          {isAddingProduct && (
            <AddProductForm
              vendorName={v.name}
              currencyCode={v.currencyCode}
              categories={categories}
              productForm={productForm}
              setProductForm={setProductForm}
              isPending={isPending}
              onSave={handleSaveProduct}
              onCancel={() => setIsAddingProduct(false)}
            />
          )}

          {vendor.products.length === 0 && !isAddingProduct ? (
            <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
              <div className="text-center">
                <Package className="mx-auto mb-1 size-5 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  No products yet
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-card divide-y divide-border">
              {bulkMode && vendor.products.length > 1 && (
                <div className="flex items-center gap-3 px-5 py-2 bg-muted/20">
                  <input
                    type="checkbox"
                    checked={selectedIds.size === vendor.products.length}
                    onChange={toggleAll}
                    className="rounded border-border"
                  />
                  <span className="text-xs text-muted-foreground">
                    {selectedIds.size === vendor.products.length ? 'Deselect all' : 'Select all'}
                  </span>
                </div>
              )}
              {vendor.products.map((product) => (
                <ProductRow
                  key={product.id}
                  product={product}
                  vendorId={v.id}
                  currencyCode={v.currencyCode}
                  bulkMode={bulkMode}
                  isSelected={selectedIds.has(product.id)}
                  transferState={transferState}
                  setTransferState={setTransferState}
                  confirmDeleteId={confirmDeleteId}
                  setConfirmDeleteId={setConfirmDeleteId}
                  otherVendors={otherVendors}
                  isPending={isPending}
                  onTransfer={handleTransfer}
                  onDelete={handleDeleteProduct}
                  onToggleSelected={toggleSelected}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
