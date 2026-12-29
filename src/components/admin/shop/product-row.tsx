import { memo } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Package,
  Pencil,
  Trash2,
  Star,
  ArrowRightLeft,
} from 'lucide-react'
import { COUNTRY_OPTIONS } from '@/lib/country'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { type ProductStatus, STATUS_LABELS, STATUS_COLORS } from './vendor-detail-constants'
import { RequireRole } from '@/components/admin/require-role'
import { filterClass } from '@/components/ui/input'

type Product = {
  id: string
  name: string
  sku: string | null
  basePrice: string
  salePrice: string | null
  status: string | null
  stockQuantity: number | null
  isFeatured: boolean | null
  primaryImageUrl: string | null
}

type VendorOption = {
  id: string
  name: string
  countryCode: string
}

type TransferState = {
  productId: string
  targetVendorId: string
}

type ProductRowProps = {
  product: Product
  vendorId: string
  currencyCode: string
  bulkMode: boolean
  isSelected: boolean
  transferState: TransferState | null
  setTransferState: (state: TransferState | null) => void
  confirmDeleteId: string | null
  setConfirmDeleteId: (id: string | null) => void
  otherVendors: VendorOption[]
  isPending: boolean
  onTransfer: () => void
  onDelete: (id: string) => void
  onToggleSelected: (id: string) => void
}

export const ProductRow = memo(function ProductRow({
  product,
  vendorId,
  currencyCode,
  bulkMode,
  isSelected,
  transferState,
  setTransferState,
  confirmDeleteId,
  setConfirmDeleteId,
  otherVendors,
  isPending,
  onTransfer,
  onDelete,
  onToggleSelected,
}: ProductRowProps) {
  const status = product.status as ProductStatus
  const isTransferring = transferState?.productId === product.id

  return (
    <div
      className={cn(
        'group flex items-center gap-4 px-5 py-3.5',
        bulkMode && isSelected && 'bg-muted/30',
        bulkMode && 'cursor-pointer',
      )}
      onClick={bulkMode ? () => onToggleSelected(product.id) : undefined}
    >
      {bulkMode && (
        <input
          type="checkbox"
          checked={isSelected}
          onChange={() => onToggleSelected(product.id)}
          onClick={(e) => e.stopPropagation()}
          className="size-4 accent-brand"
        />
      )}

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
        {bulkMode ? (
          <span className="text-body font-medium text-foreground">
            {product.name}
          </span>
        ) : (
          <Link
            to="/shop/products/$productId"
            params={{ productId: product.id }}
            search={{ fromVendor: vendorId }}
            className="text-body font-medium text-foreground hover:underline"
          >
            {product.name}
          </Link>
        )}
        <div className="flex items-center gap-2 mt-0.5">
          {product.sku && (
            <span className="text-caption text-muted-foreground">
              {product.sku}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 text-body tabular-nums text-foreground">
        {product.salePrice ? (
          <>
            <span className="text-muted-foreground line-through">
              {currencyCode} {product.basePrice}
            </span>
            <span className="font-medium">
              {currencyCode} {product.salePrice}
            </span>
          </>
        ) : (
          <span>
            {currencyCode} {product.basePrice}
          </span>
        )}
      </div>

      <div className="w-16 text-center">
        <span
          className={cn(
            'text-caption tabular-nums',
            (product.stockQuantity ?? 0) <= 0
              ? 'text-destructive-strong font-medium'
              : (product.stockQuantity ?? 0) <= 10
                ? 'text-warning-strong'
                : 'text-muted-foreground',
          )}
        >
          {product.stockQuantity ?? 0}
        </span>
      </div>

      <Badge
        className={cn(
          'text-micro font-medium',
          STATUS_COLORS[status],
        )}
      >
        {STATUS_LABELS[status]}
      </Badge>

      {product.isFeatured && (
        <Star className="size-3.5 fill-warning text-warning" />
      )}

      {!bulkMode && (
        <>
          {isTransferring ? (
            <div className="flex items-center gap-2">
              <select
                value={transferState.targetVendorId}
                onChange={(e) =>
                  setTransferState({
                    ...transferState,
                    targetVendorId: e.target.value,
                  })
                }
                className={filterClass}
              >
                <option value="">Select vendor</option>
                {otherVendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} (
                    {COUNTRY_OPTIONS.find(
                      (c) => c.code === v.countryCode,
                    )?.name ?? v.countryCode}
                    )
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-caption"
                onClick={onTransfer}
                disabled={
                  isPending || !transferState.targetVendorId
                }
              >
                Move
              </Button>
              <button
                type="button"
                onClick={() => setTransferState(null)}
                className="text-caption text-muted-foreground hover:underline"
              >
                Cancel
              </button>
            </div>
          ) : confirmDeleteId === product.id ? (
            <div className="flex items-center gap-2">
              <span className="text-caption text-destructive">
                Delete?
              </span>
              <button
                type="button"
                onClick={() => onDelete(product.id)}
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
            <div className="flex gap-1 ">
              <RequireRole>
                <button
                  type="button"
                  onClick={() =>
                    setTransferState({
                      productId: product.id,
                      targetVendorId: '',
                    })
                  }
                  title="Transfer to another vendor"
                  className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <ArrowRightLeft className="size-3.5" />
                </button>
              </RequireRole>
              <Link
                to="/shop/products/$productId"
                params={{ productId: product.id }}
                search={{ fromVendor: vendorId }}
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Pencil className="size-3.5" />
              </Link>
              <RequireRole>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(product.id)}
                  className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </RequireRole>
            </div>
          )}
        </>
      )}
    </div>
  )
})
