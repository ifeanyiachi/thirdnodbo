import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowLeft, Plus, Package, Pencil, CheckSquare, X } from 'lucide-react'
import {
  getAdminVendorDetail,
  getAdminVendors,
  upsertAdminVendor,
  transferProducts,
} from '@/lib/admin-vendors.functions'
import { getAdminCategories } from '@/lib/admin-categories.functions'
import { percentText, pricesUpdated, rateToField } from '@/lib/commission'
import {
  upsertAdminProduct,
  deleteAdminProduct,
  bulkDeleteAdminProducts,
  addAdminProductImage,
} from '@/lib/admin-products.functions'
import { newSlug } from '@/lib/utils'
import { COUNTRY_OPTIONS } from '@/lib/country'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DEFAULT_PRODUCT_FORM, type ProductFormState } from '@/components/admin/shop/vendor-detail-constants'
import { VendorEditPanel } from '@/components/admin/shop/vendor-edit-form'
import { AddProductPanel } from '@/components/admin/shop/add-product-form'
import { BulkActionBar } from '@/components/admin/shop/bulk-action-bar'
import { ProductRow } from '@/components/admin/shop/product-row'
import { RequireRole } from '@/components/admin/require-role'
import { Page, PageHeader, EmptyState } from '@/components/admin/page'
import { toast } from '@/components/ui/sonner'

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

function toVendorForm(v: ReturnType<typeof Route.useLoaderData>['vendor']['vendor']) {
  return {
    name: v.name,
    countryCode: v.countryCode,
    currencyCode: v.currencyCode,
    contactName: v.contactName ?? '',
    contactEmail: v.contactEmail ?? '',
    contactPhone: v.contactPhone ?? '',
    notes: v.notes ?? '',
    commissionPercent: rateToField(v.commissionPercent),
    isActive: v.isActive ?? true,
  }
}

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

  const [vendorForm, setVendorForm] = useState(() => toVendorForm(vendor.vendor))

  const v = vendor.vendor
  const countryName =
    COUNTRY_OPTIONS.find((c) => c.code === v.countryCode)?.name ??
    v.countryCode

  const otherVendors = vendors.filter((ov) => ov.id !== v.id)

  // Starts from what is saved, so changes that were cancelled don't come back.
  function openEditVendor() {
    setVendorForm(toVendorForm(v))
    setIsEditingVendor(true)
  }

  async function handleSaveProduct() {
    if (!productForm.name.trim() || !productForm.costPrice.trim()) return
    setIsPending(true)
    try {
      const result = await upsertAdminProduct({
        data: {
          name: productForm.name,
          slug: newSlug(productForm.name),
          description: productForm.description || null,
          sku: productForm.sku || null,
          vendorId: v.id,
          costPrice: productForm.costPrice,
          commissionPercent: productForm.commissionPercent || null,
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
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save product')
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
      const { repriced } = await upsertAdminVendor({
        data: {
          id: v.id,
          name: vendorForm.name.trim(),
          countryCode: vendorForm.countryCode,
          currencyCode: vendorForm.currencyCode,
          contactName: vendorForm.contactName || null,
          contactEmail: vendorForm.contactEmail || null,
          contactPhone: vendorForm.contactPhone || null,
          notes: vendorForm.notes || null,
          commissionPercent: vendorForm.commissionPercent || null,
          isActive: vendorForm.isActive,
        },
      })
      await router.invalidate()
      setIsEditingVendor(false)
      if (repriced > 0) toast.success(pricesUpdated(repriced))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save vendor')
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
      await bulkDeleteAdminProducts({ data: { productIds: [...selectedIds] } })
      await router.invalidate()
      exitBulkMode()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete products')
    } finally {
      setIsPending(false)
    }
  }

  return (
    <Page>
      <PageHeader
        back={
          <Link to="/shop/vendors" className="inline-flex items-center gap-1.5 hover:text-foreground">
            <ArrowLeft className="size-3.5" />
            Vendors
          </Link>
        }
        title={
          <>
            {v.name}
            <Badge variant={v.isActive ? 'success' : 'count'} shape="pill" className="tracking-normal">
              {v.isActive ? 'Active' : 'Inactive'}
            </Badge>
          </>
        }
        description={`${countryName} · ${v.currencyCode}`}
        actions={
          <RequireRole>
            <Button variant="outline" onClick={openEditVendor}>
              <Pencil />
              Edit vendor
            </Button>
          </RequireRole>
        }
      />

      <VendorEditPanel
        open={isEditingVendor}
        vendorForm={vendorForm}
        setVendorForm={setVendorForm}
        vendorIsActive={v.isActive ?? true}
        isPending={isPending}
        onSave={handleSaveVendor}
        onCancel={() => setIsEditingVendor(false)}
      />

      <AddProductPanel
        open={isAddingProduct}
        vendor={v}
        currencyCode={v.currencyCode}
        categories={categories}
        productForm={productForm}
        setProductForm={setProductForm}
        isPending={isPending}
        onSave={handleSaveProduct}
        onCancel={() => setIsAddingProduct(false)}
      />

      <div className="mt-6 space-y-6">
        <div className="rounded-xl border border-border bg-card p-6">
          <h2 className="mb-4 text-title-sm text-foreground">Vendor details</h2>
            <div className="grid gap-4 text-body sm:grid-cols-3">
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
              <div>
                <p className="text-muted-foreground">Commission</p>
                <p className="text-foreground">{v.commissionPercent ? percentText(v.commissionPercent) : 'Not set'}</p>
              </div>
              {v.notes && (
                <div className="sm:col-span-3">
                  <p className="text-muted-foreground">Notes</p>
                  <p className="text-foreground">{v.notes}</p>
                </div>
              )}
            </div>
        </div>

        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-title-sm text-foreground">
              Products ({vendor.products.length})
            </h2>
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
                    <Button variant="brand"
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

          {vendor.products.length === 0 ? (
            <EmptyState icon={Package} title="No products yet" />
          ) : (
            <div className="divide-y divide-border relative overflow-x-auto rounded-xl border border-border bg-card">
              {bulkMode && vendor.products.length > 1 && (
                <div className="flex items-center gap-3 px-5 py-2 bg-muted/20">
                  <input
                    type="checkbox"
                    checked={selectedIds.size === vendor.products.length}
                    onChange={toggleAll}
                    className="size-4 accent-brand"
                  />
                  <span className="text-caption text-muted-foreground">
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
    </Page>
  )
}
