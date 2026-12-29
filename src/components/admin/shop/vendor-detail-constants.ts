import { fieldClass } from '@/components/ui/input'

export type ProductStatus = 'draft' | 'active' | 'out_of_stock' | 'archived'

export const INPUT_CLASS =
  fieldClass

export const STATUS_LABELS: Record<ProductStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  out_of_stock: 'Out of Stock',
  archived: 'Archived',
}

export const STATUS_COLORS: Record<ProductStatus, string> = {
  draft: 'bg-muted text-muted-foreground',
  active: 'bg-success-soft text-success-strong',
  out_of_stock: 'bg-warning-soft text-warning-strong',
  archived: 'bg-destructive-soft text-destructive-strong',
}

export type ProductFormState = {
  name: string
  description: string
  sku: string
  costPrice: string
  commissionPercent: string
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
  costPrice: '',
  commissionPercent: '',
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
