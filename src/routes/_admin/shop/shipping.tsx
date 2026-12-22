import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Globe,
  Truck,
  ChevronDown,
  ChevronRight,
  X,
} from 'lucide-react'
import {
  getAdminShippingData,
  getNodCopyPrices,
  upsertAdminShippingZone,
  deleteAdminShippingZone,
  upsertAdminShippingRate,
  deleteAdminShippingRate,
} from '@/lib/admin-shipping.functions'
import { NodCopyPricesSection } from '@/components/admin/shop/nod-copy-prices-section'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

export const Route = createFileRoute('/_admin/shop/shipping')({
  loader: async () => {
    const [shipping, copyPrices] = await Promise.all([getAdminShippingData(), getNodCopyPrices()])
    return { ...shipping, copyPrices }
  },
  component: ShippingPage,
})

type ShippingData = Awaited<ReturnType<typeof getAdminShippingData>>
type Zone = ShippingData['zones'][number]
type Rate = ShippingData['rates'][number]

const COMMON_COUNTRIES: { code: string; name: string }[] = [
  { code: 'NG', name: 'Nigeria' },
  { code: 'GH', name: 'Ghana' },
  { code: 'KE', name: 'Kenya' },
  { code: 'ZA', name: 'South Africa' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'US', name: 'United States' },
  { code: 'CA', name: 'Canada' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'AE', name: 'UAE' },
  { code: 'IN', name: 'India' },
  { code: 'AU', name: 'Australia' },
]

function countryName(code: string): string {
  return COMMON_COUNTRIES.find((c) => c.code === code)?.name ?? code
}

type ZoneFormState = {
  name: string
  isActive: boolean
  countryCodes: string[]
  customCode: string
}

const DEFAULT_ZONE_FORM: ZoneFormState = {
  name: '',
  isActive: true,
  countryCodes: [],
  customCode: '',
}

type RateFormState = {
  name: string
  minWeightGrams: string
  maxWeightGrams: string
  price: string
  currencyCode: string
  estimatedDaysMin: string
  estimatedDaysMax: string
  isActive: boolean
}

const DEFAULT_RATE_FORM: RateFormState = {
  name: '',
  minWeightGrams: '0',
  maxWeightGrams: '',
  price: '',
  currencyCode: 'NGN',
  estimatedDaysMin: '',
  estimatedDaysMax: '',
  isActive: true,
}

function ShippingPage() {
  const { zones, countries, rates, copyPrices } = Route.useLoaderData()
  const router = useRouter()
  const [isAddingZone, setIsAddingZone] = useState(false)
  const [editZone, setEditZone] = useState<Zone | null>(null)
  const [zoneForm, setZoneForm] = useState<ZoneFormState>(DEFAULT_ZONE_FORM)
  const [isPending, setIsPending] = useState(false)
  const [nameError, setNameError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [expandedZone, setExpandedZone] = useState<string | null>(
    zones[0]?.id ?? null,
  )

  const countryMap = new Map<string, string[]>()
  for (const c of countries) {
    const arr = countryMap.get(c.zoneId) ?? []
    arr.push(c.countryCode)
    countryMap.set(c.zoneId, arr)
  }

  const rateMap = new Map<string, Rate[]>()
  for (const r of rates) {
    const arr = rateMap.get(r.zoneId) ?? []
    arr.push(r)
    rateMap.set(r.zoneId, arr)
  }

  function openAddZone() {
    setZoneForm(DEFAULT_ZONE_FORM)
    setEditZone(null)
    setIsAddingZone(true)
  }

  function openEditZone(zone: Zone) {
    setZoneForm({
      name: zone.name,
      isActive: zone.isActive ?? true,
      countryCodes: countryMap.get(zone.id) ?? [],
      customCode: '',
    })
    setEditZone(zone)
    setIsAddingZone(true)
  }

  function cancelZone() {
    setIsAddingZone(false)
    setEditZone(null)
    setNameError('')
  }

  async function handleSaveZone() {
    if (!zoneForm.name.trim()) return
    const dup = zones.some(
      (z) =>
        z.name.toLowerCase() === zoneForm.name.trim().toLowerCase() &&
        z.id !== editZone?.id,
    )
    if (dup) {
      setNameError('A zone with this name already exists')
      return
    }
    setNameError('')
    setSaveError('')
    setIsPending(true)
    try {
      await upsertAdminShippingZone({
        data: {
          id: editZone?.id,
          name: zoneForm.name.trim(),
          isActive: zoneForm.isActive,
          countryCodes: zoneForm.countryCodes,
        },
      })
      await router.invalidate()
      cancelZone()
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save zone')
    } finally {
      setIsPending(false)
    }
  }

  async function handleDeleteZone(id: string) {
    setIsPending(true)
    try {
      await deleteAdminShippingZone({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to delete zone')
    } finally {
      setIsPending(false)
    }
  }

  function addCountryCode(code: string) {
    const upper = code.toUpperCase().trim()
    if (!upper || zoneForm.countryCodes.includes(upper)) return
    setZoneForm({
      ...zoneForm,
      countryCodes: [...zoneForm.countryCodes, upper],
      customCode: '',
    })
  }

  function removeCountryCode(code: string) {
    setZoneForm({
      ...zoneForm,
      countryCodes: zoneForm.countryCodes.filter((c) => c !== code),
    })
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Shipping
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Configure nod copy prices, shipping zones, countries, and rates
        </p>
      </div>

      <div className="flex-1 px-8 py-6">
        <NodCopyPricesSection prices={copyPrices} />
        {isAddingZone && (
          <div className="mb-6 rounded-xl border border-border bg-card p-6">
            <h3 className="mb-4 text-sm font-semibold text-foreground">
              {editZone ? 'Edit Zone' : 'Add Zone'}
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Zone Name *</label>
                <input
                  type="text"
                  value={zoneForm.name}
                  onChange={(e) => {
                    setZoneForm({ ...zoneForm, name: e.target.value })
                    setNameError('')
                  }}
                  placeholder="e.g. Lagos Metro, Nigeria, International"
                  className={nameError ? cn(inputClass, 'border-destructive') : inputClass}
                />
                {nameError && (
                  <p className="text-xs text-destructive">{nameError}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Countries</label>
                <div className="flex flex-wrap gap-1.5">
                  {zoneForm.countryCodes.map((code) => (
                    <span
                      key={code}
                      className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground"
                    >
                      {countryName(code)}
                      <button
                        type="button"
                        onClick={() => removeCountryCode(code)}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {COMMON_COUNTRIES.filter(
                    (c) => !zoneForm.countryCodes.includes(c.code),
                  ).map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => addCountryCode(c.code)}
                      className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      + {c.name}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 mt-1">
                  <input
                    type="text"
                    value={zoneForm.customCode}
                    onChange={(e) =>
                      setZoneForm({ ...zoneForm, customCode: e.target.value })
                    }
                    placeholder="Custom code (e.g. TZ)"
                    className={cn(inputClass, 'h-7 w-32 text-xs')}
                    maxLength={3}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        addCountryCode(zoneForm.customCode)
                      }
                    }}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => addCountryCode(zoneForm.customCode)}
                    disabled={!zoneForm.customCode.trim()}
                  >
                    Add
                  </Button>
                </div>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={zoneForm.isActive}
                  onChange={(e) =>
                    setZoneForm({ ...zoneForm, isActive: e.target.checked })
                  }
                  className="rounded border-border"
                />
                <span className="text-sm text-foreground">Active</span>
              </label>
              {saveError && (
                <p className="text-xs text-destructive">{saveError}</p>
              )}
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={cancelZone}
                  disabled={isPending}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveZone}
                  disabled={isPending || !zoneForm.name}
                >
                  {isPending ? 'Saving...' : 'Save'}
                </Button>
              </div>
            </div>
          </div>
        )}

        <div className="mb-4 flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {zones.length} {zones.length === 1 ? 'zone' : 'zones'}
          </p>
          {!isAddingZone && (
            <Button size="sm" onClick={openAddZone} className="gap-1.5">
              <Plus className="size-3.5" />
              Add zone
            </Button>
          )}
        </div>

        {zones.length === 0 && !isAddingZone ? (
          <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
            <div className="text-center">
              <Globe className="mx-auto mb-1 size-5 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                No shipping zones yet
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {zones.map((zone) => (
              <ZoneCard
                key={zone.id}
                zone={zone}
                countryCodes={countryMap.get(zone.id) ?? []}
                rates={rateMap.get(zone.id) ?? []}
                isExpanded={expandedZone === zone.id}
                onToggle={() =>
                  setExpandedZone(
                    expandedZone === zone.id ? null : zone.id,
                  )
                }
                onEdit={() => openEditZone(zone)}
                confirmDelete={confirmDeleteId === zone.id}
                onDelete={() => setConfirmDeleteId(zone.id)}
                onConfirmDelete={() => handleDeleteZone(zone.id)}
                onCancelDelete={() => setConfirmDeleteId(null)}
                isPending={isPending}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function ZoneCard({
  zone,
  countryCodes,
  rates,
  isExpanded,
  onToggle,
  onEdit,
  confirmDelete,
  onDelete,
  onConfirmDelete,
  onCancelDelete,
  isPending,
}: {
  zone: Zone
  countryCodes: string[]
  rates: Rate[]
  isExpanded: boolean
  onToggle: () => void
  onEdit: () => void
  confirmDelete: boolean
  onDelete: () => void
  onConfirmDelete: () => void
  onCancelDelete: () => void
  isPending: boolean
}) {
  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="group flex items-center gap-3 px-5 py-3.5">
        <button
          type="button"
          onClick={onToggle}
          className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
        >
          {isExpanded ? (
            <ChevronDown className="size-4" />
          ) : (
            <ChevronRight className="size-4" />
          )}
        </button>

        <Globe className="size-4 shrink-0 text-muted-foreground" />

        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">{zone.name}</p>
          <div className="flex flex-wrap gap-1 mt-0.5">
            {countryCodes.length === 0 ? (
              <span className="text-xs text-muted-foreground/60">
                No countries assigned
              </span>
            ) : (
              countryCodes.map((code) => (
                <Badge
                  key={code}
                  variant="secondary"
                  className="text-[10px] px-1.5 py-0"
                >
                  {code}
                </Badge>
              ))
            )}
          </div>
        </div>

        <span className="text-xs text-muted-foreground tabular-nums">
          {rates.length} rate{rates.length !== 1 ? 's' : ''}
        </span>

        {zone.isActive ? (
          <Eye className="size-3.5 text-emerald-500" />
        ) : (
          <EyeOff className="size-3.5 text-muted-foreground/40" />
        )}

        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-destructive">Delete zone?</span>
            <button
              type="button"
              onClick={onConfirmDelete}
              disabled={isPending}
              className="text-xs font-semibold text-destructive hover:underline"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              className="text-xs text-muted-foreground hover:underline"
            >
              No
            </button>
          </div>
        ) : (
          <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              onClick={onEdit}
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        )}
      </div>

      {isExpanded && (
        <div className="border-t border-border">
          <RatesSection zoneId={zone.id} rates={rates} />
        </div>
      )}
    </div>
  )
}

function RatesSection({
  zoneId,
  rates,
}: {
  zoneId: string
  rates: Rate[]
}) {
  const router = useRouter()
  const [isAdding, setIsAdding] = useState(false)
  const [editRate, setEditRate] = useState<Rate | null>(null)
  const [form, setForm] = useState<RateFormState>(DEFAULT_RATE_FORM)
  const [isPending, setIsPending] = useState(false)
  const [rateError, setRateError] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  function openAdd() {
    setForm(DEFAULT_RATE_FORM)
    setEditRate(null)
    setIsAdding(true)
  }

  function openEdit(rate: Rate) {
    setForm({
      name: rate.name,
      minWeightGrams: (rate.minWeightGrams ?? 0).toString(),
      maxWeightGrams: rate.maxWeightGrams?.toString() ?? '',
      price: rate.price,
      currencyCode: rate.currencyCode,
      estimatedDaysMin: rate.estimatedDaysMin?.toString() ?? '',
      estimatedDaysMax: rate.estimatedDaysMax?.toString() ?? '',
      isActive: rate.isActive ?? true,
    })
    setEditRate(rate)
    setIsAdding(true)
  }

  function cancel() {
    setIsAdding(false)
    setEditRate(null)
  }

  async function handleSave() {
    if (!form.name.trim() || !form.price.trim()) return
    setRateError('')
    setIsPending(true)
    try {
      await upsertAdminShippingRate({
        data: {
          id: editRate?.id,
          zoneId,
          name: form.name.trim(),
          minWeightGrams: Number(form.minWeightGrams) || 0,
          maxWeightGrams: form.maxWeightGrams
            ? Number(form.maxWeightGrams)
            : null,
          price: form.price,
          currencyCode: form.currencyCode,
          estimatedDaysMin: form.estimatedDaysMin
            ? Number(form.estimatedDaysMin)
            : null,
          estimatedDaysMax: form.estimatedDaysMax
            ? Number(form.estimatedDaysMax)
            : null,
          isActive: form.isActive,
        },
      })
      await router.invalidate()
      cancel()
    } catch (err) {
      setRateError(err instanceof Error ? err.message : 'Failed to save rate')
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteAdminShippingRate({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } catch (err) {
      setRateError(err instanceof Error ? err.message : 'Failed to delete rate')
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="px-5 py-4">
      {isAdding && (
        <div className="mb-4 rounded-lg border border-border bg-muted/30 p-4">
          <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {editRate ? 'Edit Rate' : 'Add Rate'}
          </h4>
          <div className="grid grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="text-sm font-medium text-foreground">Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Standard, Express"
                className={cn(inputClass, 'h-8 text-sm')}
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-foreground">Price *</label>
              <input
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                placeholder="0.00"
                type="number"
                step="0.01"
                min="0"
                className={cn(inputClass, 'h-8 text-sm')}
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-foreground">Currency</label>
              <select
                value={form.currencyCode}
                onChange={(e) =>
                  setForm({ ...form, currencyCode: e.target.value })
                }
                className="h-8 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
              >
                <option value="NGN">NGN</option>
                <option value="USD">USD</option>
                <option value="GBP">GBP</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-foreground">Min Weight (g)</label>
              <input
                value={form.minWeightGrams}
                onChange={(e) =>
                  setForm({ ...form, minWeightGrams: e.target.value })
                }
                type="number"
                min="0"
                className={cn(inputClass, 'h-8 text-sm')}
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-foreground">Max Weight (g)</label>
              <input
                value={form.maxWeightGrams}
                onChange={(e) =>
                  setForm({ ...form, maxWeightGrams: e.target.value })
                }
                placeholder="No limit"
                type="number"
                min="0"
                className={cn(inputClass, 'h-8 text-sm')}
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-foreground">Est. Days (min)</label>
              <input
                value={form.estimatedDaysMin}
                onChange={(e) =>
                  setForm({ ...form, estimatedDaysMin: e.target.value })
                }
                placeholder="e.g. 2"
                type="number"
                min="0"
                className={cn(inputClass, 'h-8 text-sm')}
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-foreground">Est. Days (max)</label>
              <input
                value={form.estimatedDaysMax}
                onChange={(e) =>
                  setForm({ ...form, estimatedDaysMax: e.target.value })
                }
                placeholder="e.g. 5"
                type="number"
                min="0"
                className={cn(inputClass, 'h-8 text-sm')}
              />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) =>
                  setForm({ ...form, isActive: e.target.checked })
                }
                className="rounded border-border"
              />
              <span className="text-xs text-foreground">Active</span>
            </label>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={cancel}
                disabled={isPending}
                className="h-7 text-xs"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSave}
                disabled={isPending || !form.name || !form.price}
                className="h-7 text-xs"
              >
                {isPending ? 'Saving...' : 'Save'}
              </Button>
            </div>
            {rateError && (
              <p className="text-xs text-destructive">{rateError}</p>
            )}
          </div>
        </div>
      )}

      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Shipping Rates
        </p>
        {!isAdding && (
          <Button
            size="sm"
            variant="outline"
            onClick={openAdd}
            className="h-7 gap-1 text-xs"
          >
            <Plus className="size-3" />
            Add rate
          </Button>
        )}
      </div>

      {rates.length === 0 && !isAdding ? (
        <p className="py-4 text-center text-xs text-muted-foreground">
          No rates configured for this zone
        </p>
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border">
          {rates.map((rate) => (
            <div
              key={rate.id}
              className="group flex items-center gap-3 px-4 py-2.5"
            >
              <Truck className="size-3.5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">
                  {rate.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {rate.currencyCode} {rate.price}
                  {rate.minWeightGrams || rate.maxWeightGrams
                    ? ` · ${rate.minWeightGrams ?? 0}g${rate.maxWeightGrams ? `–${rate.maxWeightGrams}g` : '+'}`
                    : ''}
                  {rate.estimatedDaysMin
                    ? ` · ${rate.estimatedDaysMin}${rate.estimatedDaysMax ? `–${rate.estimatedDaysMax}` : '+'} days`
                    : ''}
                </p>
              </div>

              {rate.isActive ? (
                <Eye className="size-3 text-emerald-500" />
              ) : (
                <EyeOff className="size-3 text-muted-foreground/40" />
              )}

              {confirmDeleteId === rate.id ? (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-destructive">Delete?</span>
                  <button
                    type="button"
                    onClick={() => handleDelete(rate.id)}
                    disabled={isPending}
                    className="text-[11px] font-semibold text-destructive hover:underline"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="text-[11px] text-muted-foreground hover:underline"
                  >
                    No
                  </button>
                </div>
              ) : (
                <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => openEdit(rate)}
                    className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Pencil className="size-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(rate.id)}
                    className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
