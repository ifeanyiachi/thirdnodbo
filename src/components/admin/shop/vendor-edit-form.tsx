import { COUNTRY_OPTIONS } from '@/lib/country'
import { Button } from '@/components/ui/button'
import { INPUT_CLASS } from './vendor-detail-constants'

type VendorFormState = {
  name: string
  countryCode: string
  currencyCode: string
  contactName: string
  contactEmail: string
  contactPhone: string
  notes: string
  isActive: boolean
}

type VendorEditFormProps = {
  vendorForm: VendorFormState
  setVendorForm: React.Dispatch<React.SetStateAction<VendorFormState>>
  vendorIsActive: boolean
  isPending: boolean
  onSave: () => void
  onCancel: () => void
}

export function VendorEditForm({
  vendorForm,
  setVendorForm,
  vendorIsActive,
  isPending,
  onSave,
  onCancel,
}: VendorEditFormProps) {
  return (
    <>
      <div className="grid grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Business Name *</label>
          <input
            type="text"
            className={INPUT_CLASS}
            value={vendorForm.name}
            onChange={(e) =>
              setVendorForm({ ...vendorForm, name: e.target.value })
            }
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Country *</label>
          <select
            value={vendorForm.countryCode}
            onChange={(e) =>
              setVendorForm({
                ...vendorForm,
                countryCode: e.target.value,
              })
            }
            className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          >
            {COUNTRY_OPTIONS.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Currency *</label>
          <select
            value={vendorForm.currencyCode}
            onChange={(e) =>
              setVendorForm({
                ...vendorForm,
                currencyCode: e.target.value,
              })
            }
            className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          >
            <option value="NGN">NGN</option>
            <option value="USD">USD</option>
            <option value="GBP">GBP</option>
            <option value="EUR">EUR</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Contact Name</label>
          <input
            type="text"
            className={INPUT_CLASS}
            value={vendorForm.contactName}
            onChange={(e) =>
              setVendorForm({
                ...vendorForm,
                contactName: e.target.value,
              })
            }
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Contact Email</label>
          <input
            type="email"
            className={INPUT_CLASS}
            value={vendorForm.contactEmail}
            onChange={(e) =>
              setVendorForm({
                ...vendorForm,
                contactEmail: e.target.value,
              })
            }
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Contact Phone</label>
          <input
            type="text"
            className={INPUT_CLASS}
            value={vendorForm.contactPhone}
            onChange={(e) =>
              setVendorForm({
                ...vendorForm,
                contactPhone: e.target.value,
              })
            }
          />
        </div>
        <div className="col-span-3 space-y-1.5">
          <label className="text-sm font-medium text-foreground">Notes</label>
          <textarea
            value={vendorForm.notes}
            onChange={(e) =>
              setVendorForm({ ...vendorForm, notes: e.target.value })
            }
            rows={2}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          />
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={vendorForm.isActive}
            onChange={(e) =>
              setVendorForm({
                ...vendorForm,
                isActive: e.target.checked,
              })
            }
            className="rounded border-border"
          />
          <span className="text-sm text-foreground">Active</span>
          {vendorIsActive && !vendorForm.isActive && (
            <span className="text-xs text-amber-600">
              This will archive all products under this vendor
            </span>
          )}
        </label>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={onCancel}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button onClick={onSave} disabled={isPending}>
            {isPending ? 'Saving...' : 'Save'}
          </Button>
        </div>
      </div>
    </>
  )
}
