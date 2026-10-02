import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ImageUploader } from '@/components/admin/image-uploader'
import { RichTextEditor } from '@/components/ui/rich-text-editor'
import {
  INPUT_CLASS,
  STATUS_LABELS,
  DEFAULT_PRODUCT_FORM,
  type ProductFormState,
  type ProductStatus,
} from './vendor-detail-constants'

type Category = {
  id: string
  name: string
}

type AddProductFormProps = {
  vendorName: string
  currencyCode: string
  categories: Category[]
  productForm: ProductFormState
  setProductForm: React.Dispatch<React.SetStateAction<ProductFormState>>
  isPending: boolean
  onSave: () => void
  onCancel: () => void
}

export function AddProductForm({
  vendorName,
  currencyCode,
  categories,
  productForm,
  setProductForm,
  isPending,
  onSave,
  onCancel,
}: AddProductFormProps) {
  return (
    <div className="mb-6 rounded-xl border border-border bg-card p-6">
      <h3 className="mb-4 text-sm font-semibold text-foreground">
        Add Product to {vendorName}
      </h3>
      <p className="mb-4 text-xs text-muted-foreground">
        Currency: {currencyCode} (inherited from vendor)
      </p>
      <div className="grid grid-cols-3 gap-4">
        <div className="col-span-2 space-y-1.5">
          <label className="text-sm font-medium text-foreground">Name *</label>
          <input
            type="text"
            className={INPUT_CLASS}
            value={productForm.name}
            onChange={(e) =>
              setProductForm({ ...productForm, name: e.target.value })
            }
            placeholder="e.g. Assorted Chocolate Box"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">SKU</label>
          <input
            type="text"
            className={INPUT_CLASS}
            value={productForm.sku}
            onChange={(e) =>
              setProductForm({ ...productForm, sku: e.target.value })
            }
            placeholder="e.g. CHOC-001"
          />
        </div>
        <div className="col-span-3 space-y-1.5">
          <label className="text-sm font-medium text-foreground">Description</label>
          <RichTextEditor
            value={productForm.description}
            onChange={(html) =>
              setProductForm({
                ...productForm,
                description: html,
              })
            }
            placeholder="Product description..."
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Base Price ({currencyCode}) *</label>
          <input
            type="number"
            className={INPUT_CLASS}
            value={productForm.basePrice}
            onChange={(e) =>
              setProductForm({
                ...productForm,
                basePrice: e.target.value,
              })
            }
            placeholder="0.00"
            step="0.01"
            min="0"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Sale Price</label>
          <input
            type="number"
            className={INPUT_CLASS}
            value={productForm.salePrice}
            onChange={(e) =>
              setProductForm({
                ...productForm,
                salePrice: e.target.value,
              })
            }
            placeholder="0.00"
            step="0.01"
            min="0"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Weight (grams)</label>
          <input
            type="number"
            className={INPUT_CLASS}
            value={productForm.weightGrams}
            onChange={(e) =>
              setProductForm({
                ...productForm,
                weightGrams: e.target.value,
              })
            }
            placeholder="0"
            min="0"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Stock Quantity</label>
          <input
            type="number"
            className={INPUT_CLASS}
            value={productForm.stockQuantity}
            onChange={(e) =>
              setProductForm({
                ...productForm,
                stockQuantity: Number(e.target.value),
              })
            }
            min="0"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Low Stock Threshold</label>
          <input
            type="number"
            className={INPUT_CLASS}
            value={productForm.lowStockThreshold}
            onChange={(e) =>
              setProductForm({
                ...productForm,
                lowStockThreshold: Number(e.target.value),
              })
            }
            min="0"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Status</label>
          <select
            value={productForm.status}
            onChange={(e) =>
              setProductForm({
                ...productForm,
                status: e.target.value as ProductStatus,
              })
            }
            className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          >
            {(Object.keys(STATUS_LABELS) as ProductStatus[]).map(
              (s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ),
            )}
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Display Order</label>
          <input
            type="number"
            className={INPUT_CLASS}
            value={productForm.displayOrder}
            onChange={(e) =>
              setProductForm({
                ...productForm,
                displayOrder: Number(e.target.value),
              })
            }
          />
        </div>
        {categories.length > 0 && (
          <div className="col-span-3 space-y-1.5">
            <label className="text-sm font-medium text-foreground">Categories</label>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <label
                  key={cat.id}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="checkbox"
                    checked={productForm.categoryIds.includes(cat.id)}
                    onChange={(e) => {
                      setProductForm({
                        ...productForm,
                        categoryIds: e.target.checked
                          ? [...productForm.categoryIds, cat.id]
                          : productForm.categoryIds.filter(
                              (c) => c !== cat.id,
                            ),
                      })
                    }}
                    className="rounded border-border"
                  />
                  <span className="text-sm text-foreground">
                    {cat.name}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
        <div className="col-span-3">
          <ImageUploader
            label="Primary Image"
            value={productForm.imageUrl}
            onChange={(url) =>
              setProductForm((prev) => ({ ...prev, imageUrl: url }))
            }
            folder="products"
          />
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={productForm.isFeatured}
            onChange={(e) =>
              setProductForm({
                ...productForm,
                isFeatured: e.target.checked,
              })
            }
            className="rounded border-border"
          />
          <span className="text-sm text-foreground">Featured</span>
        </label>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => {
              onCancel()
              setProductForm(DEFAULT_PRODUCT_FORM)
            }}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            onClick={onSave}
            disabled={
              isPending ||
              !productForm.name ||
              !productForm.basePrice
            }
          >
            {isPending ? (
              <>
                <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                Saving...
              </>
            ) : (
              'Create Product'
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
