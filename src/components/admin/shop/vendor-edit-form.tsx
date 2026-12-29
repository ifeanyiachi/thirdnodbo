import { COUNTRY_OPTIONS } from '@/lib/country'
import { CommissionField } from './commission-field'
import { INPUT_CLASS } from './vendor-detail-constants'
import { fieldClass, textareaFieldClass } from '@/components/ui/input'
import { SidePanel, PanelActions } from '@/components/admin/panel'

type VendorFormState = {
  name: string
  countryCode: string
  currencyCode: string
  contactName: string
  contactEmail: string
  contactPhone: string
  notes: string
  commissionPercent: string
  isActive: boolean
}

type VendorEditPanelProps = {
  open: boolean
  vendorForm: VendorFormState
  setVendorForm: React.Dispatch<React.SetStateAction<VendorFormState>>
  vendorIsActive: boolean
  isPending: boolean
  onSave: () => void
  onCancel: () => void
}

export function VendorEditPanel({
  open,
  vendorForm,
  setVendorForm,
  vendorIsActive,
  isPending,
  onSave,
  onCancel,
}: VendorEditPanelProps) {
  return (
    <SidePanel
      open={open}
      onClose={onCancel}
      busy={isPending}
      title="Edit vendor"
      footer={<PanelActions onCancel={onCancel} onSave={onSave} saving={isPending} disabled={!vendorForm.name.trim()} />}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <label className="block text-body font-medium text-foreground">Business Name *</label>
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
          <label className="block text-body font-medium text-foreground">Country *</label>
          <select
            value={vendorForm.countryCode}
            onChange={(e) =>
              setVendorForm({
                ...vendorForm,
                countryCode: e.target.value,
              })
            }
            className={fieldClass}
          >
            {COUNTRY_OPTIONS.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="block text-body font-medium text-foreground">Currency *</label>
          <select
            value={vendorForm.currencyCode}
            onChange={(e) =>
              setVendorForm({
                ...vendorForm,
                currencyCode: e.target.value,
              })
            }
            className={fieldClass}
          >
            <option value="NGN">NGN</option>
            <option value="USD">USD</option>
            <option value="GBP">GBP</option>
            <option value="EUR">EUR</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="block text-body font-medium text-foreground">Contact Name</label>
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
          <label className="block text-body font-medium text-foreground">Contact Email</label>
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
          <label className="block text-body font-medium text-foreground">Contact Phone</label>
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
        <CommissionField
          value={vendorForm.commissionPercent}
          onChange={(commissionPercent) => setVendorForm({ ...vendorForm, commissionPercent })}
          help="For products with none of their own, or from a category. Saving updates their shop prices."
        />
        <div className="sm:col-span-2 space-y-1.5">
          <label className="block text-body font-medium text-foreground">Notes</label>
          <textarea
            value={vendorForm.notes}
            onChange={(e) =>
              setVendorForm({ ...vendorForm, notes: e.target.value })
            }
            rows={2}
            className={textareaFieldClass}
          />
        </div>
      </div>
        <label className="mt-4 flex flex-wrap items-center gap-2">
          <input
            type="checkbox"
            checked={vendorForm.isActive}
            onChange={(e) =>
              setVendorForm({
                ...vendorForm,
                isActive: e.target.checked,
              })
            }
            className="size-4 accent-brand"
          />
          <span className="text-body text-foreground">Active</span>
          {vendorIsActive && !vendorForm.isActive && (
            <span className="text-caption text-warning-strong">
              This will archive all products under this vendor
            </span>
          )}
        </label>
    </SidePanel>
  )
}
