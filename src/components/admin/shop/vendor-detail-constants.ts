export type ProductStatus = 'draft' | 'active' | 'out_of_stock' | 'archived'

export const INPUT_CLASS =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

export const STATUS_LABELS: Record<ProductStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  out_of_stock: 'Out of Stock',
  archived: 'Archived',
}

export const STATUS_COLORS: Record<ProductStatus, string> = {
  draft: 'bg-muted text-muted-foreground',
  active: 'bg-emerald-100 text-emerald-700',
  out_of_stock: 'bg-amber-100 text-amber-700',
  archived: 'bg-red-100 text-red-700',
}

export type ProductFormState = {
  name: string
  description: string
  sku: string
  basePrice: string
  salePrice: string
  weightGrams: string
  status: ProductStatus
  stockQuantity: number
  lowStockThreshold: number
  isFeatured: boolean
  displayOrder: number
  categoryIds: string[]
  imageUrl: string
}

export const DEFAULT_PRODUCT_FORM: ProductFormState = {
  name: '',
  description: '',
  sku: '',
  basePrice: '',
  salePrice: '',
  weightGrams: '',
  status: 'draft',
  stockQuantity: 0,
  lowStockThreshold: 10,
  isFeatured: false,
  displayOrder: 0,
  categoryIds: [],
  imageUrl: '',
}
