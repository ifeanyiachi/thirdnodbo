import { ImageUploader } from '@/components/admin/image-uploader'
import { RichTextEditor } from '@/components/ui/rich-text-editor'
import {
  INPUT_CLASS,
  STATUS_LABELS,
  DEFAULT_PRODUCT_FORM,
  type ProductFormState,
  type ProductStatus,
} from './vendor-detail-constants'
import { PriceFields } from './price-fields'
import type { CommissionRates } from '@/lib/commission'
import { fieldClass } from '@/components/ui/input'
import { SidePanel, PanelActions } from '@/components/admin/panel'

type AddProductPanelProps = {
  open: boolean
  vendor: CommissionRates['vendors'][number]
  currencyCode: string
  categories: CommissionRates['categories']
  productForm: ProductFormState
  setProductForm: React.Dispatch<React.SetStateAction<ProductFormState>>
  isPending: boolean
  onSave: () => void
  onCancel: () => void
}

export function AddProductPanel({
  open,
  vendor,
  currencyCode,
  categories,
  productForm,
  setProductForm,
  isPending,
  onSave,
  onCancel,
}: AddProductPanelProps) {
  function cancel() {
    onCancel()
    setProductForm(DEFAULT_PRODUCT_FORM)
  }

  return (
    <SidePanel
      open={open}
      onClose={cancel}
      busy={isPending}
      title={`Add product to ${vendor.name}`}
      description={`Prices are in ${currencyCode}, the vendor's currency`}
      className="sm:max-w-2xl"
      footer={
        <PanelActions
          onCancel={cancel}
          onSave={onSave}
          saving={isPending}
          disabled={!productForm.name || !productForm.costPrice}
          label="Create product"
        />
      }
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-2">
          <label className="block text-body font-medium text-foreground">Name *</label>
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
          <label className="block text-body font-medium text-foreground">SKU</label>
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
        <div className="space-y-1.5 sm:col-span-3">
          <label className="block text-body font-medium text-foreground">Description</label>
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
        <PriceFields
          currencyCode={currencyCode}
          vendorId={vendor.id}
          rates={{ vendors: [vendor], categories }}
          value={productForm}
          onChange={(prices) => setProductForm((prev) => ({ ...prev, ...prices }))}
        />
        <div className="space-y-1.5">
          <label className="block text-body font-medium text-foreground">Weight (grams)</label>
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
          <label className="block text-body font-medium text-foreground">Stock Quantity</label>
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
          <label className="block text-body font-medium text-foreground">Low Stock Threshold</label>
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
          <label className="block text-body font-medium text-foreground">Status</label>
          <select
            value={productForm.status}
            onChange={(e) =>
              setProductForm({
                ...productForm,
                status: e.target.value as ProductStatus,
              })
            }
            className={fieldClass}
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
          <label className="block text-body font-medium text-foreground">Display Order</label>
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
          <div className="space-y-1.5 sm:col-span-3">
            <label className="block text-body font-medium text-foreground">Categories</label>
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
                    className="size-4 accent-brand"
                  />
                  <span className="text-body text-foreground">
                    {cat.name}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
        <div className="sm:col-span-3">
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
        <label className="mt-4 flex items-center gap-2">
          <input
            type="checkbox"
            checked={productForm.isFeatured}
            onChange={(e) =>
              setProductForm({
                ...productForm,
                isFeatured: e.target.checked,
              })
            }
            className="size-4 accent-brand"
          />
          <span className="text-body text-foreground">Featured</span>
        </label>
    </SidePanel>
  )
}
