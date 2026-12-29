import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Building2,
  ChevronRight,
  Package,
} from 'lucide-react'
import {
  getAdminVendors,
  upsertAdminVendor,
  deleteAdminVendor,
} from '@/lib/admin-vendors.functions'
import { COUNTRY_OPTIONS, getCurrencyForCountry } from '@/lib/country'
import { percentText } from '@/lib/commission'
import { CommissionField } from '@/components/admin/shop/commission-field'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { RequireRole } from '@/components/admin/require-role'
import { fieldClass, textareaFieldClass } from '@/components/ui/input'
import { Page, PageHeader, EmptyState } from '@/components/admin/page'
import { SidePanel, PanelActions } from '@/components/admin/panel'
import { toast } from '@/components/ui/sonner'

const inputClass =
  fieldClass

export const Route = createFileRoute('/_admin/shop/vendors/')({
  loader: () => getAdminVendors(),
  component: VendorsPage,
})

type FormState = {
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

const DEFAULT_FORM: FormState = {
  name: '',
  countryCode: 'NG',
  currencyCode: 'NGN',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  notes: '',
  commissionPercent: '',
  isActive: true,
}

function VendorsPage() {
  const vendors = Route.useLoaderData()
  const router = useRouter()
  const [isAdding, setIsAdding] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [nameError, setNameError] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [form, setForm] = useState<FormState>(DEFAULT_FORM)

  function openAdd() {
    setForm(DEFAULT_FORM)
    setIsAdding(true)
  }

  function cancel() {
    setIsAdding(false)
    setNameError('')
  }

  async function handleSave() {
    if (!form.name.trim()) return
    const lower = form.name.trim().toLowerCase()
    const dup = vendors.some((v) => v.name.toLowerCase() === lower)
    if (dup) {
      setNameError('A vendor with this name already exists')
      return
    }
    setNameError('')
    setIsPending(true)
    try {
      await upsertAdminVendor({
        data: {
          name: form.name.trim(),
          countryCode: form.countryCode,
          currencyCode: form.currencyCode,
          contactName: form.contactName || null,
          contactEmail: form.contactEmail || null,
          contactPhone: form.contactPhone || null,
          notes: form.notes || null,
          commissionPercent: form.commissionPercent || null,
          isActive: form.isActive,
        },
      })
      await router.invalidate()
      cancel()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save vendor')
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    setDeleteError('')
    try {
      await deleteAdminVendor({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Failed to delete vendor',
      )
    } finally {
      setIsPending(false)
    }
  }

  return (
    <Page>
      <PageHeader
        title="Vendors"
        count={vendors.length}
        description="Manage product suppliers and vendors"
        actions={
          <RequireRole>
            <Button variant="brand" onClick={openAdd}>
              <Plus />
              Add vendor
            </Button>
          </RequireRole>
        }
      />

      <SidePanel
        open={isAdding}
        onClose={cancel}
        busy={isPending}
        title="Add vendor"
        footer={
          <PanelActions onCancel={cancel} onSave={handleSave} saving={isPending} disabled={!form.name} label="Create vendor" />
        }
      >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label className="block text-body font-medium text-foreground">Business Name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => {
                    setForm({ ...form, name: e.target.value })
                    setNameError('')
                  }}
                  placeholder="e.g. Lagos Flowers Co."
                  className={cn(inputClass, nameError && 'border-destructive')}
                />
                {nameError && (
                  <p className="text-caption text-destructive">{nameError}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <label className="block text-body font-medium text-foreground">Country *</label>
                <select
                  value={form.countryCode}
                  onChange={(e) => {
                    const code = e.target.value
                    setForm({
                      ...form,
                      countryCode: code,
                      currencyCode: getCurrencyForCountry(code),
                    })
                  }}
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
                  value={form.currencyCode}
                  onChange={(e) =>
                    setForm({ ...form, currencyCode: e.target.value })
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
                  value={form.contactName}
                  onChange={(e) =>
                    setForm({ ...form, contactName: e.target.value })
                  }
                  placeholder="Full name"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-body font-medium text-foreground">Contact Email</label>
                <input
                  type="email"
                  value={form.contactEmail}
                  onChange={(e) =>
                    setForm({ ...form, contactEmail: e.target.value })
                  }
                  placeholder="email@example.com"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-body font-medium text-foreground">Contact Phone</label>
                <input
                  type="text"
                  value={form.contactPhone}
                  onChange={(e) =>
                    setForm({ ...form, contactPhone: e.target.value })
                  }
                  placeholder="+234..."
                  className={inputClass}
                />
              </div>
              <CommissionField
                value={form.commissionPercent}
                onChange={(commissionPercent) => setForm({ ...form, commissionPercent })}
                help="For products with none of their own, or from a category."
              />
              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-body font-medium text-foreground">Notes</label>
                <textarea
                  value={form.notes}
                  onChange={(e) =>
                    setForm({ ...form, notes: e.target.value })
                  }
                  placeholder="Internal notes about this vendor..."
                  rows={2}
                  className={textareaFieldClass}
                />
              </div>
            </div>
      </SidePanel>

      <div className="mt-4">
        {deleteError && (
          <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2 text-body text-destructive">
            {deleteError}
          </div>
        )}

        {vendors.length === 0 ? (
          <EmptyState icon={Building2} title="No vendors yet" />
        ) : (
          <div className="rounded-xl border border-border bg-card divide-y divide-border">
            {vendors.map((vendor) => (
              <div key={vendor.id}>
                {confirmDeleteId === vendor.id ? (
                  <div className="flex items-center gap-4 px-5 py-3.5">
                    <div className="flex-1 text-body text-foreground">
                      Delete <span className="font-medium">{vendor.name}</span>
                      ?
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(vendor.id)}
                      disabled={isPending}
                      className="text-caption font-semibold text-destructive hover:underline"
                    >
                      Yes, delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="text-caption text-muted-foreground hover:underline"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <Link
                    to="/shop/vendors/$vendorId"
                    params={{ vendorId: vendor.id }}
                    className="group flex items-center gap-4 px-5 py-3.5 hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                      <Building2 className="size-4 text-muted-foreground" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-body font-medium text-foreground">
                        {vendor.name}
                      </p>
                      <p className="text-caption text-muted-foreground">
                        {COUNTRY_OPTIONS.find(
                          (c) => c.code === vendor.countryCode,
                        )?.name ?? vendor.countryCode}{' '}
                        &middot; {vendor.currencyCode}
                        {vendor.commissionPercent && <> &middot; {percentText(vendor.commissionPercent)} commission</>}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 text-caption text-muted-foreground">
                      <Package className="size-3" />
                      {vendor.productCount}
                    </div>

                    {vendor.isActive ? (
                      <span className="flex items-center gap-1 text-caption text-success-strong">
                        <Eye className="size-3" />
                        Active
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-caption text-muted-foreground">
                        <EyeOff className="size-3" />
                        Inactive
                      </span>
                    )}

                    <RequireRole>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          setConfirmDeleteId(vendor.id)
                        }}
                        className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </RequireRole>

                    <ChevronRight className="size-4 text-muted-foreground" />
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Page>
  )
}
