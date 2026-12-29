import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowLeft, Plus, Trash2, Star, ImageIcon, Pencil, Building2, Package } from 'lucide-react'
import {
  getAdminProduct,
  upsertAdminProduct,
  upsertAdminVariant,
  deleteAdminVariant,
  addAdminProductImage,
  updateAdminProductImage,
  deleteAdminProductImage,
} from '@/lib/admin-products.functions'
import { getAdminCategories } from '@/lib/admin-categories.functions'
import { commissionFor, rateToField } from '@/lib/commission'
import { COUNTRY_OPTIONS } from '@/lib/country'
import { ImageUploader } from '@/components/admin/image-uploader'
import { PriceFields, commissionSource } from '@/components/admin/shop/price-fields'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { RichTextEditor } from '@/components/ui/rich-text-editor'
import { cn, formatPrice } from '@/lib/utils'
import { RequireRole } from '@/components/admin/require-role'
import { fieldClass } from '@/components/ui/input'
import { Page, PageHeader, EmptyState } from '@/components/admin/page'
import { Modal, SidePanel, PanelActions } from '@/components/admin/panel'
import { toast } from '@/components/ui/sonner'

const inputClass =
  fieldClass

type ProductData = Awaited<ReturnType<typeof getAdminProduct>>
type Variant = ProductData['variants'][number]
type ProductImage = ProductData['images'][number]
type Category = Awaited<ReturnType<typeof getAdminCategories>>[number]

type ProductStatus = 'draft' | 'active' | 'out_of_stock' | 'archived'

const STATUS_LABELS: Record<ProductStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  out_of_stock: 'Out of Stock',
  archived: 'Archived',
}

export const Route = createFileRoute('/_admin/shop/products/$productId')({
  validateSearch: (search: Record<string, unknown>) => ({
    fromVendor: typeof search.fromVendor === 'string' ? search.fromVendor : undefined,
  }),
  loader: async ({ params }): Promise<{ product: ProductData; categories: Category[] }> => {
    const [product, categories] = await Promise.all([
      getAdminProduct({ data: params.productId }),
      getAdminCategories(),
    ])
    return { product, categories }
  },
  component: ProductDetailPage,
})

function ProductDetailPage() {
  const { product, categories } = Route.useLoaderData()
  const { fromVendor } = Route.useSearch()

  const backTo = fromVendor
    ? { to: '/shop/vendors/$vendorId' as const, params: { vendorId: fromVendor } }
    : { to: '/shop/products' as const }

  return (
    <Page>
      <PageHeader
        back={
          <Link {...backTo} className="inline-flex items-center gap-1.5 hover:text-foreground">
            <ArrowLeft className="size-3.5" />
            {fromVendor ? product.product.vendorName : 'Products'}
          </Link>
        }
        title={product.product.name}
        description={product.product.sku || product.product.slug}
      />

      <div className="mt-6">
        <Tabs defaultValue="details">
          <TabsList variant="line" className="mb-4">
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="variants">
              Variants
              {product.variants.length > 0 && (
                <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-micro font-semibold text-muted-foreground">
                  {product.variants.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="images">
              Images
              {product.images.length > 0 && (
                <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-micro font-semibold text-muted-foreground">
                  {product.images.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="details">
            <DetailsTab
              product={product}
              categories={categories}
            />
          </TabsContent>

          <TabsContent value="variants">
            <VariantsTab
              productId={product.product.id}
              variants={product.variants}
            />
          </TabsContent>

          <TabsContent value="images">
            <ImagesTab
              productId={product.product.id}
              images={product.images}
            />
          </TabsContent>
        </Tabs>
      </div>
    </Page>
  )
}

function DetailsTab({
  product,
  categories,
}: {
  product: ProductData
  categories: Category[]
}) {
  const router = useRouter()
  const [isPending, setIsPending] = useState(false)
  const p = product.product
  const [isEditing, setIsEditing] = useState(false)
  const savedForm = () => ({
    name: p.name,
    description: p.description ?? '',
    slug: p.slug,
    sku: p.sku ?? '',
    costPrice: p.costPrice ?? p.basePrice,
    commissionPercent: rateToField(p.commissionPercent),
    salePrice: p.salePrice ?? '',
    weightGrams: p.weightGrams?.toString() ?? '',
    status: p.status as ProductStatus,
    stockQuantity: p.stockQuantity ?? 0,
    lowStockThreshold: p.lowStockThreshold ?? 10,
    isFeatured: p.isFeatured ?? false,
    displayOrder: p.displayOrder ?? 0,
    categoryIds: product.categoryIds,
  })
  const [form, setForm] = useState(savedForm)
  const cancel = () => setIsEditing(false)
  const rates = {
    vendors: p.vendorId ? [{ id: p.vendorId, name: p.vendorName ?? '', commissionPercent: p.vendorCommissionPercent }] : [],
    categories,
  }
  const categoryNames = categories.filter((c) => product.categoryIds.includes(c.id)).map((c) => c.name)

  const vendorCountryName =
    COUNTRY_OPTIONS.find((c) => c.code === p.vendorCountryCode)?.name ??
    p.vendorCountryCode

  async function handleSave() {
    if (!form.name.trim() || !form.costPrice) return
    setIsPending(true)
    try {
      await upsertAdminProduct({
        data: {
          id: p.id,
          name: form.name,
          description: form.description || null,
          slug: form.slug,
          sku: form.sku || null,
          vendorId: p.vendorId,
          costPrice: form.costPrice,
          commissionPercent: form.commissionPercent || null,
          salePrice: form.salePrice || null,
          weightGrams: form.weightGrams ? Number(form.weightGrams) : null,
          status: form.status,
          stockQuantity: form.stockQuantity,
          lowStockThreshold: form.lowStockThreshold,
          isFeatured: form.isFeatured,
          displayOrder: form.displayOrder,
          categoryIds: form.categoryIds,
        },
      })
      await router.invalidate()
      setIsEditing(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save product')
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="max-w-3xl rounded-xl border border-border bg-card p-6">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h2 className="text-title-sm text-foreground">Product details</h2>
        <RequireRole>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setForm(savedForm())
              setIsEditing(true)
            }}
          >
            <Pencil />
            Edit
          </Button>
        </RequireRole>
      </div>

      <div className="mb-5 flex items-center gap-3 rounded-lg border border-border bg-muted/30 px-4 py-3">
        <Building2 className="size-4 text-muted-foreground" />
        <div className="flex-1">
          <Link
            to="/shop/vendors/$vendorId"
            params={{ vendorId: p.vendorId! }}
            className="text-body font-medium text-foreground hover:underline"
          >
            {p.vendorName}
          </Link>
          <p className="text-caption text-muted-foreground">
            {vendorCountryName} &middot; {p.vendorCurrencyCode}
          </p>
        </div>
      </div>

      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-3">
        <Detail label="Status">{STATUS_LABELS[p.status as ProductStatus]}</Detail>
        <Detail label="Cost price">{formatPrice(p.costPrice ?? p.basePrice, p.vendorCurrencyCode ?? 'NGN')}</Detail>
        <Detail label="Commission">
          {commissionSource(commissionFor({ ...p, categoryIds: product.categoryIds }, rates))}
        </Detail>
        <Detail label="Shop price">{formatPrice(p.basePrice, p.vendorCurrencyCode ?? 'NGN')}</Detail>
        <Detail label="Sale price">{p.salePrice ? formatPrice(p.salePrice, p.vendorCurrencyCode ?? 'NGN') : 'None'}</Detail>
        <Detail label="Stock">{p.stockQuantity ?? 0}</Detail>
        <Detail label="Low stock threshold">{p.lowStockThreshold ?? 10}</Detail>
        <Detail label="Weight">{p.weightGrams ? `${p.weightGrams} g` : 'Not set'}</Detail>
        <Detail label="SKU">{p.sku || 'Not set'}</Detail>
        <Detail label="Slug">{p.slug}</Detail>
        <Detail label="Display order">{p.displayOrder ?? 0}</Detail>
        <Detail label="Featured">{p.isFeatured ? 'Yes' : 'No'}</Detail>
        <Detail label="Categories" className="sm:col-span-2">{categoryNames.join(', ') || 'None'}</Detail>
        <Detail label="Description" className="sm:col-span-3">
          {plainText(p.description) || 'None'}
        </Detail>
      </dl>

      <SidePanel
        open={isEditing}
        onClose={cancel}
        busy={isPending}
        title="Edit product"
        className="sm:max-w-2xl"
        footer={
          <PanelActions onCancel={cancel} onSave={handleSave} saving={isPending} disabled={!form.name || !form.costPrice} />
        }
      >
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-2">
          <label className="block text-body font-medium text-foreground">Name *</label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={inputClass}
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-body font-medium text-foreground">Slug</label>
          <input
            type="text"
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
            className={inputClass}
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-body font-medium text-foreground">SKU</label>
          <input
            type="text"
            value={form.sku}
            onChange={(e) => setForm({ ...form, sku: e.target.value })}
            className={inputClass}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-3">
          <label className="block text-body font-medium text-foreground">Description</label>
          <RichTextEditor
            value={form.description}
            onChange={(html) =>
              setForm({ ...form, description: html })
            }
            placeholder="Product description..."
          />
        </div>
        <PriceFields
          currencyCode={p.vendorCurrencyCode ?? 'NGN'}
          vendorId={p.vendorId}
          rates={rates}
          value={form}
          onChange={(prices) => setForm((prev) => ({ ...prev, ...prices }))}
        />
        <div className="space-y-1.5">
          <label className="block text-body font-medium text-foreground">Weight (grams)</label>
          <input
            type="number"
            value={form.weightGrams}
            onChange={(e) =>
              setForm({ ...form, weightGrams: e.target.value })
            }
            min="0"
            className={inputClass}
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-body font-medium text-foreground">Stock Quantity</label>
          <input
            type="number"
            value={form.stockQuantity}
            onChange={(e) =>
              setForm({ ...form, stockQuantity: Number(e.target.value) })
            }
            min="0"
            className={inputClass}
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-body font-medium text-foreground">Low Stock Threshold</label>
          <input
            type="number"
            value={form.lowStockThreshold}
            onChange={(e) =>
              setForm({ ...form, lowStockThreshold: Number(e.target.value) })
            }
            min="0"
            className={inputClass}
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-body font-medium text-foreground">Status</label>
          <select
            value={form.status}
            onChange={(e) =>
              setForm({ ...form, status: e.target.value as ProductStatus })
            }
            className={fieldClass}
          >
            {(Object.keys(STATUS_LABELS) as ProductStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="block text-body font-medium text-foreground">Display Order</label>
          <input
            type="number"
            value={form.displayOrder}
            onChange={(e) =>
              setForm({ ...form, displayOrder: Number(e.target.value) })
            }
            className={inputClass}
          />
        </div>
        {categories.length > 0 && (
          <div className="space-y-1.5 sm:col-span-3">
            <label className="block text-body font-medium text-foreground">Categories</label>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <label key={cat.id} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={form.categoryIds.includes(cat.id)}
                    onChange={(e) => {
                      setForm({
                        ...form,
                        categoryIds: e.target.checked
                          ? [...form.categoryIds, cat.id]
                          : form.categoryIds.filter((c: string) => c !== cat.id),
                      })
                    }}
                    className="size-4 accent-brand"
                  />
                  <span className="text-body text-foreground">{cat.name}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
        <label className="mt-4 flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.isFeatured}
            onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
            className="size-4 accent-brand"
          />
          <span className="text-body text-foreground">Featured</span>
        </label>
      </SidePanel>
    </div>
  )
}

function Detail({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <dt className="text-body-sm text-muted-foreground">{label}</dt>
      <dd className="break-words whitespace-pre-line text-foreground">{children}</dd>
    </div>
  )
}

/** The description is saved as HTML. Shown here as text only, so nothing in it can run. */
function plainText(html: string | null) {
  return (html ?? '')
    .replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim()
}

function VariantsTab({
  productId,
  variants,
}: {
  productId: string
  variants: Variant[]
}) {
  const router = useRouter()
  const [isAdding, setIsAdding] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  const defaultForm = {
    name: '',
    sku: '',
    priceAdjustment: '0',
    stockQuantity: 0,
    weightGrams: '',
    isActive: true,
  }
  const [form, setForm] = useState(defaultForm)

  function openAdd() {
    setForm(defaultForm)
    setEditId(null)
    setIsAdding(true)
  }

  function openEdit(v: Variant) {
    setForm({
      name: v.name,
      sku: v.sku ?? '',
      priceAdjustment: v.priceAdjustment ?? '0',
      stockQuantity: v.stockQuantity ?? 0,
      weightGrams: v.weightGrams?.toString() ?? '',
      isActive: v.isActive ?? true,
    })
    setEditId(v.id)
    setIsAdding(true)
  }

  function cancel() {
    setIsAdding(false)
    setEditId(null)
  }

  async function handleSave() {
    if (!form.name.trim()) return
    setIsPending(true)
    try {
      await upsertAdminVariant({
        data: {
          id: editId ?? undefined,
          productId,
          name: form.name,
          sku: form.sku || null,
          priceAdjustment: form.priceAdjustment,
          stockQuantity: form.stockQuantity,
          weightGrams: form.weightGrams ? Number(form.weightGrams) : null,
          isActive: form.isActive,
        },
      })
      await router.invalidate()
      cancel()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save variant')
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteAdminVariant({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="max-w-3xl">
      <Modal
        open={isAdding}
        onClose={cancel}
        busy={isPending}
        title={editId ? 'Edit variant' : 'Add variant'}
        footer={<PanelActions onCancel={cancel} onSave={handleSave} saving={isPending} disabled={!form.name} />}
      >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-body font-medium text-foreground">Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Small, Red, 250g"
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-body font-medium text-foreground">SKU</label>
              <input
                type="text"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="e.g. CHOC-001-SM"
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-body font-medium text-foreground">Price Adjustment</label>
              <input
                type="number"
                value={form.priceAdjustment}
                onChange={(e) =>
                  setForm({ ...form, priceAdjustment: e.target.value })
                }
                step="0.01"
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-body font-medium text-foreground">Stock</label>
              <input
                type="number"
                value={form.stockQuantity}
                onChange={(e) =>
                  setForm({ ...form, stockQuantity: Number(e.target.value) })
                }
                min="0"
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-body font-medium text-foreground">Weight (grams)</label>
              <input
                type="number"
                value={form.weightGrams}
                onChange={(e) =>
                  setForm({ ...form, weightGrams: e.target.value })
                }
                min="0"
                className={inputClass}
              />
            </div>
          </div>
        <label className="mt-4 flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            className="size-4 accent-brand"
          />
          <span className="text-body text-foreground">Active</span>
        </label>
      </Modal>

      <div className="mb-4 flex items-center justify-between">
        <p className="text-body text-muted-foreground">
          {variants.length} {variants.length === 1 ? 'variant' : 'variants'}
        </p>
        <RequireRole>
          <Button variant="brand" onClick={openAdd}>
            <Plus />
            Add variant
          </Button>
        </RequireRole>
      </div>

      {variants.length === 0 ? (
        <EmptyState icon={Package} title="No variants" description="This product sells as a single item." />
      ) : (
        <div className="rounded-xl border border-border bg-card divide-y divide-border">
          {variants.map((v) => (
            <div
              key={v.id}
              className="group flex items-center gap-4 px-5 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="text-body font-medium text-foreground">{v.name}</p>
                <p className="text-caption text-muted-foreground">
                  {v.sku || 'No SKU'}
                  {' · '}
                  {Number(v.priceAdjustment) > 0 ? '+' : ''}
                  {v.priceAdjustment !== '0' ? v.priceAdjustment : 'No adjustment'}
                </p>
              </div>
              <span
                className={cn(
                  'text-caption tabular-nums',
                  (v.stockQuantity ?? 0) <= 0
                    ? 'text-destructive-strong font-medium'
                    : 'text-muted-foreground',
                )}
              >
                Stock: {v.stockQuantity ?? 0}
              </span>
              <Badge variant={v.isActive ? 'secondary' : 'outline'} className="text-micro">
                {v.isActive ? 'Active' : 'Inactive'}
              </Badge>
              {confirmDeleteId === v.id ? (
                <div className="flex items-center gap-2">
                  <span className="text-caption text-destructive">Delete?</span>
                  <button
                    type="button"
                    onClick={() => handleDelete(v.id)}
                    disabled={isPending}
                    className="text-caption font-semibold text-destructive hover:underline"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="text-caption text-muted-foreground hover:underline"
                  >
                    No
                  </button>
                </div>
              ) : (
                <RequireRole>
                  <div className="flex gap-1 ">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(v.id)}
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

function ImagesTab({
  productId,
  images,
}: {
  productId: string
  images: ProductImage[]
}) {
  const router = useRouter()
  const [isAdding, setIsAdding] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [imageUrl, setImageUrl] = useState('')
  const [altText, setAltText] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  async function handleAdd() {
    if (!imageUrl) return
    setIsPending(true)
    try {
      await addAdminProductImage({
        data: {
          productId,
          imageUrl,
          altText: altText || null,
          isPrimary: images.length === 0,
        },
      })
      await router.invalidate()
      setImageUrl('')
      setAltText('')
      setIsAdding(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add image')
    } finally {
      setIsPending(false)
    }
  }

  async function handleSetPrimary(img: ProductImage) {
    setIsPending(true)
    try {
      await updateAdminProductImage({
        data: {
          id: img.id,
          productId,
          altText: img.altText,
          isPrimary: true,
        },
      })
      await router.invalidate()
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteAdminProductImage({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="max-w-3xl">
      <Modal
        open={isAdding}
        onClose={() => setIsAdding(false)}
        busy={isPending}
        title="Add image"
        footer={
          <PanelActions
            onCancel={() => setIsAdding(false)}
            onSave={handleAdd}
            saving={isPending}
            disabled={!imageUrl}
            label="Add image"
            savingLabel="Adding..."
          />
        }
      >
          <div className="grid gap-4">
            <ImageUploader
              label="Image"
              value={imageUrl}
              onChange={setImageUrl}
              folder="products"
              required
            />
            <div className="space-y-1.5">
              <label className="block text-body font-medium text-foreground">Alt Text</label>
              <input
                type="text"
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder="Describe the image"
                className={inputClass}
              />
            </div>
          </div>
      </Modal>

      <div className="mb-4 flex items-center justify-between">
        <p className="text-body text-muted-foreground">
          {images.length} {images.length === 1 ? 'image' : 'images'}
        </p>
        <RequireRole>
          <Button variant="brand" onClick={() => setIsAdding(true)}>
            <Plus />
            Add image
          </Button>
        </RequireRole>
      </div>

      {images.length === 0 ? (
        <EmptyState icon={ImageIcon} title="No images yet" />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {images.map((img) => (
            <div
              key={img.id}
              className="group relative overflow-hidden rounded-xl border border-border bg-card"
            >
              <div className="relative h-40 bg-muted/50">
                <img
                  src={img.imageUrl}
                  alt={img.altText ?? ''}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
                {img.isPrimary && (
                  <span className="absolute left-2 top-2 rounded-full bg-foreground px-2 py-0.5 text-micro font-semibold text-background">
                    Primary
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between p-2.5">
                <p className="truncate text-caption text-muted-foreground">
                  {img.altText || 'No alt text'}
                </p>
                <RequireRole>
                  <div className="flex gap-1 ">
                    {!img.isPrimary && (
                      <button
                        type="button"
                        onClick={() => handleSetPrimary(img)}
                        disabled={isPending}
                        title="Set as primary"
                        className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Star className="size-3" />
                      </button>
                    )}
                    {confirmDeleteId === img.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(img.id)}
                          disabled={isPending}
                          className="text-micro font-semibold text-destructive hover:underline"
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-micro text-muted-foreground hover:underline"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(img.id)}
                        className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    )}
                  </div>
                </RequireRole>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
