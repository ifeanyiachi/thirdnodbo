import { ArrowRightLeft, Trash2 } from 'lucide-react'
import { COUNTRY_OPTIONS } from '@/lib/country'
import { Button } from '@/components/ui/button'
import { filterClass } from '@/components/ui/input'

type VendorOption = {
  id: string
  name: string
  countryCode: string
}

type BulkActionBarProps = {
  selectedCount: number
  bulkAction: 'transfer' | 'delete' | null
  setBulkAction: (action: 'transfer' | 'delete' | null) => void
  bulkTargetVendorId: string
  setBulkTargetVendorId: (id: string) => void
  otherVendors: VendorOption[]
  isPending: boolean
  onBulkTransfer: () => void
  onBulkDelete: () => void
}

export function BulkActionBar({
  selectedCount,
  bulkAction,
  setBulkAction,
  bulkTargetVendorId,
  setBulkTargetVendorId,
  otherVendors,
  isPending,
  onBulkTransfer,
  onBulkDelete,
}: BulkActionBarProps) {
  return (
    <div className="mb-4 flex items-center gap-3 rounded-lg border border-border bg-muted/30 px-4 py-2.5">
      <span className="text-body font-medium text-foreground">
        {selectedCount} selected
      </span>
      <div className="h-4 w-px bg-border" />
      {bulkAction === 'transfer' ? (
        <div className="flex items-center gap-2">
          <select
            value={bulkTargetVendorId}
            onChange={(e) => setBulkTargetVendorId(e.target.value)}
            className={filterClass}
          >
            <option value="">Select vendor</option>
            {otherVendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({COUNTRY_OPTIONS.find((c) => c.code === v.countryCode)?.name ?? v.countryCode})
              </option>
            ))}
          </select>
          <Button variant="brand"
            size="sm"
            className="h-7 text-caption"
            onClick={onBulkTransfer}
            disabled={isPending || !bulkTargetVendorId}
          >
            {isPending ? 'Moving...' : 'Move'}
          </Button>
          <button
            type="button"
            onClick={() => setBulkAction(null)}
            className="text-caption text-muted-foreground hover:underline"
          >
            Cancel
          </button>
        </div>
      ) : bulkAction === 'delete' ? (
        <div className="flex items-center gap-2">
          <span className="text-caption text-destructive">
            Delete {selectedCount} {selectedCount === 1 ? 'product' : 'products'}?
          </span>
          <button
            type="button"
            onClick={onBulkDelete}
            disabled={isPending}
            className="text-caption font-semibold text-destructive hover:underline"
          >
            {isPending ? 'Deleting...' : 'Yes, delete'}
          </button>
          <button
            type="button"
            onClick={() => setBulkAction(null)}
            className="text-caption text-muted-foreground hover:underline"
          >
            Cancel
          </button>
        </div>
      ) : (
        <>
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1.5 text-caption"
            onClick={() => setBulkAction('transfer')}
          >
            <ArrowRightLeft className="size-3" />
            Transfer
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1.5 text-caption text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setBulkAction('delete')}
          >
            <Trash2 className="size-3" />
            Delete
          </Button>
        </>
      )}
    </div>
  )
}
