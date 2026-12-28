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
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { RequireRole } from '@/components/admin/require-role'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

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
          isActive: form.isActive,
        },
      })
      await router.invalidate()
      cancel()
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
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Vendors
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Manage product suppliers and vendors
        </p>
      </div>

      <div className="flex-1 px-8 py-6">
        {isAdding && (
          <div className="mb-6 rounded-xl border border-border bg-card p-6">
            <h3 className="mb-4 text-sm font-semibold text-foreground">
              Add Vendor
            </h3>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Business Name *</label>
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
                  <p className="text-xs text-destructive">{nameError}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Country *</label>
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
                  value={form.currencyCode}
                  onChange={(e) =>
                    setForm({ ...form, currencyCode: e.target.value })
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
                  value={form.contactName}
                  onChange={(e) =>
                    setForm({ ...form, contactName: e.target.value })
                  }
                  placeholder="Full name"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Contact Email</label>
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
                <label className="text-sm font-medium text-foreground">Contact Phone</label>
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
              <div className="col-span-3 space-y-1.5">
                <label className="text-sm font-medium text-foreground">Notes</label>
                <textarea
                  value={form.notes}
                  onChange={(e) =>
                    setForm({ ...form, notes: e.target.value })
                  }
                  placeholder="Internal notes about this vendor..."
                  rows={2}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
                />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-end gap-2">
              <Button variant="outline" onClick={cancel} disabled={isPending}>
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={isPending || !form.name}
              >
                {isPending ? 'Saving...' : 'Create Vendor'}
              </Button>
            </div>
          </div>
        )}

        <div className="mb-4 flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {vendors.length} {vendors.length === 1 ? 'vendor' : 'vendors'}
          </p>
          {!isAdding && (
            <RequireRole>
              <Button size="sm" onClick={openAdd} className="gap-1.5">
                <Plus className="size-3.5" />
                Add vendor
              </Button>
            </RequireRole>
          )}
        </div>

        {deleteError && (
          <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2 text-sm text-destructive">
            {deleteError}
          </div>
        )}

        {vendors.length === 0 && !isAdding ? (
          <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
            <div className="text-center">
              <Building2 className="mx-auto mb-1 size-5 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">No vendors yet</p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card divide-y divide-border">
            {vendors.map((vendor) => (
              <div key={vendor.id}>
                {confirmDeleteId === vendor.id ? (
                  <div className="flex items-center gap-4 px-5 py-3.5">
                    <div className="flex-1 text-sm text-foreground">
                      Delete <span className="font-medium">{vendor.name}</span>
                      ?
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(vendor.id)}
                      disabled={isPending}
                      className="text-xs font-semibold text-destructive hover:underline"
                    >
                      Yes, delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="text-xs text-muted-foreground hover:underline"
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
                      <p className="text-sm font-medium text-foreground">
                        {vendor.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {COUNTRY_OPTIONS.find(
                          (c) => c.code === vendor.countryCode,
                        )?.name ?? vendor.countryCode}{' '}
                        &middot; {vendor.currencyCode}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Package className="size-3" />
                      {vendor.productCount}
                    </div>

                    {vendor.isActive ? (
                      <span className="flex items-center gap-1 text-xs text-emerald-600">
                        <Eye className="size-3" />
                        Active
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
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
                        className="flex size-7 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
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
    </div>
  )
}
