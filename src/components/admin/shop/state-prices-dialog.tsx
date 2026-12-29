import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Plus, X } from 'lucide-react'
import { removeDeliveryPrices, saveDeliveryPrices } from '@/lib/admin-shipping.functions'
import { formatDays, parseDays, type DeliveryRate, type PlacePrice } from '@/lib/delivery-prices'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { fieldClass } from '@/components/ui/input'
import { SidePanel } from '@/components/admin/panel'

// Spelled as the main app's checkout lists them (country-state-city): prices match by name.
const NIGERIAN_STATES = [
  'Abia', 'Abuja Federal Capital Territory', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue',
  'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano',
  'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau',
  'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara',
]

/** A new state, an existing one, or the price for all other states. */
export type EditTarget =
  | { kind: 'add' }
  | { kind: 'state'; state: string; places: PlacePrice[] }
  | { kind: 'others'; price: PlacePrice | null }

type Row = { key: string; area: string; standard: string; standardDays: string; express: string; expressDays: string }

const inputClass =
  fieldClass
const areaGrid = 'grid grid-cols-[minmax(0,1fr)_92px_68px_92px_68px_32px] items-center gap-2'

function toRow(place?: PlacePrice | null): Row {
  return {
    key: crypto.randomUUID(),
    area: place?.area ?? '',
    standard: place?.standard?.price ?? '',
    standardDays: place?.standard ? formatDays(place.standard) : '',
    express: place?.express?.price ?? '',
    expressDays: place?.express ? formatDays(place.express) : '',
  }
}

/** Reads a price and its days, or throws what to fix. Null when left empty. */
function readRate(price: string, days: string, where: string): DeliveryRate | null {
  const amount = price.replace(/[₦,\s]/g, '')
  if (!amount) {
    if (days.trim()) throw new Error(`${where}: add a price, or clear the days`)
    return null
  }
  if (!/^\d+(\.\d{1,2})?$/.test(amount)) throw new Error(`${where}: enter the price as a number, like 3500`)
  const parsed = parseDays(days)
  if (!parsed) throw new Error(`${where}: enter days like 2 or 1–2`)
  return { price: amount, ...parsed }
}

function readPlace(row: Row, area: string | null, where: string) {
  const standard = readRate(row.standard, row.standardDays, `${where} standard`)
  if (!standard) throw new Error(`${where}: add a standard price`)
  return { area, standard, express: readRate(row.express, row.expressDays, `${where} express`) }
}

export function StatePricesPanel({
  country,
  countryName,
  target,
  takenStates,
  onClose,
}: {
  country: string
  countryName: string
  target: EditTarget
  takenStates: string[]
  onClose: () => void
}) {
  const router = useRouter()
  const places = target.kind === 'state' ? target.places : target.kind === 'others' && target.price ? [target.price] : []
  const named = places.filter((p) => p.area !== null)
  const whole = places.find((p) => p.area === null)

  const [newState, setNewState] = useState('')
  const [byArea, setByArea] = useState(named.length > 0)
  const [one, setOne] = useState<Row>(() => toRow(whole))
  const [areas, setAreas] = useState<Row[]>(() => (named.length > 0 ? named.map(toRow) : [toRow()]))
  // The price outside the named areas. Kept apart from the single price, so switching loses neither.
  const [elsewhere, setElsewhere] = useState<Row>(() => toRow(named.length > 0 ? whole : null))
  const [pending, setPending] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [error, setError] = useState('')

  const state = target.kind === 'state' ? target.state : target.kind === 'add' ? newState.trim() : null
  const title = target.kind === 'add' ? 'Add a state' : target.kind === 'others' ? 'All other states' : target.state
  const dropped = places.flatMap((p) => p.others)

  function readForm() {
    if (state === '') throw new Error('Choose a state')
    if (target.kind === 'add' && takenStates.some((s) => s.toLowerCase() === state!.toLowerCase())) {
      throw new Error(`${state} already has a price. Edit it instead.`)
    }
    if (target.kind === 'others' || !byArea) return [readPlace(one, null, title === 'Add a state' ? state! : title)]
    const filled = areas.filter((r) => [r.area, r.standard, r.express, r.standardDays, r.expressDays].some((v) => v.trim()))
    if (filled.length === 0) throw new Error('Add at least one area')
    const read = filled.map((row) => {
      if (!row.area.trim()) throw new Error('Name every area')
      return readPlace(row, row.area.trim(), row.area.trim())
    })
    const hasElsewhere = [elsewhere.standard, elsewhere.express, elsewhere.standardDays, elsewhere.expressDays].some((v) => v.trim())
    return hasElsewhere ? [...read, readPlace(elsewhere, null, `Anywhere else in ${state}`)] : read
  }

  async function run(action: () => Promise<unknown>) {
    setError('')
    setPending(true)
    try {
      await action()
      // Wait for the new prices, so reopening the state never starts from the old ones.
      await router.invalidate({ sync: true })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the prices')
      setPending(false)
    }
  }

  const setArea = (key: string, update: Partial<Row>) =>
    setAreas((rows) => rows.map((r) => (r.key === key ? { ...r, ...update } : r)))

  return (
    <SidePanel
      open
      onClose={onClose}
      busy={pending}
      title={title}
      description={target.kind === 'others' ? `Every state in ${countryName} you haven’t added` : countryName}
      className="sm:max-w-2xl"
      footer={
        <div className="w-full space-y-3">
          {error && <p role="alert" className="text-body text-destructive">{error}</p>}
          <div className="flex items-center justify-between gap-3">
            {places.length === 0 ? (
              <span />
            ) : confirmRemove ? (
              <span className="flex items-center gap-3 text-body">
                {target.kind === 'others' ? 'Stop delivering to states you haven’t added?' : 'It will use the “All other states” price.'}
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => void run(() => removeDeliveryPrices({ data: { country, state } }))}
                  className="font-medium text-destructive hover:underline"
                >
                  Remove
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmRemove(true)} className="text-body text-destructive underline underline-offset-4">
                {target.kind === 'others' ? 'Remove price' : 'Remove state'}
              </button>
            )}
            <div className="flex shrink-0 gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={pending}>Cancel</Button>
              <Button variant="brand" type="submit" form="state-prices" disabled={pending}>
                {pending ? 'Saving...' : target.kind === 'add' ? 'Add state' : 'Save'}
              </Button>
            </div>
          </div>
        </div>
      }
    >
        <form
          id="state-prices"
          className="flex flex-col gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            void run(async () => {
              await saveDeliveryPrices({ data: { country, state, places: readForm() } })
            })
          }}
        >
          {target.kind === 'add' && (
            <div className="space-y-1.5">
              <label htmlFor="new-state" className="font-medium text-foreground">State</label>
              {country === 'NG' ? (
                <select id="new-state" value={newState} onChange={(e) => setNewState(e.target.value)} className={cn(inputClass, 'bg-background')}>
                  <option value="">Choose a state</option>
                  {NIGERIAN_STATES.filter((s) => !takenStates.some((t) => t.toLowerCase() === s.toLowerCase())).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              ) : (
                <>
                  <input id="new-state" value={newState} onChange={(e) => setNewState(e.target.value)} maxLength={80} className={inputClass} />
                  <p className="text-caption text-muted-foreground">Spell it exactly as the checkout’s state list does, or the price won’t be found.</p>
                </>
              )}
            </div>
          )}

          {target.kind !== 'others' && (
            <fieldset>
              <legend className="pb-2 font-medium text-foreground">How is delivery priced here?</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { value: false, label: 'One price', note: 'The same everywhere in the state' },
                  { value: true, label: 'Price by area', note: 'Customers choose their area' },
                ].map(({ value, label, note }) => (
                  <label
                    key={label}
                    className={cn('flex cursor-pointer gap-2.5 rounded-xl border p-3.5', byArea === value ? 'border-brand bg-brand-soft' : 'border-border')}
                  >
                    <input type="radio" name="mode" checked={byArea === value} onChange={() => setByArea(value)} className="mt-0.5 size-4 accent-brand" />
                    <span>
                      <span className="block font-medium text-foreground">{label}</span>
                      <span className="block text-caption text-muted-foreground">{note}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {target.kind === 'others' || !byArea ? (
            <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4">
              {([
                ['standard', 'Standard ₦', '3500'],
                ['standardDays', 'Days', '2–3'],
                ['express', 'Express ₦ (optional)', ''],
                ['expressDays', 'Express days', ''],
              ] as const).map(([field, label, placeholder]) => (
                <label key={field} className="space-y-1.5 text-caption font-medium text-foreground">
                  <span className="block">{label}</span>
                  <input
                    value={one[field]}
                    onChange={(e) => setOne({ ...one, [field]: e.target.value })}
                    placeholder={placeholder}
                    inputMode={field.endsWith('Days') ? 'text' : 'decimal'}
                    className={cn(inputClass, 'font-normal')}
                  />
                </label>
              ))}
            </div>
          ) : (
            <div className="-mx-1 space-y-3 overflow-x-auto px-1 *:min-w-[540px]">
              <div className={cn(areaGrid, 'text-caption text-muted-foreground')} aria-hidden="true">
                <span>Area</span><span>Standard ₦</span><span>Days</span><span>Express ₦</span><span>Days</span>
              </div>
              {areas.map((row, i) => (
                <div key={row.key} className={areaGrid}>
                  <input
                    aria-label={`Area ${i + 1} name`}
                    value={row.area}
                    onChange={(e) => setArea(row.key, { area: e.target.value })}
                    placeholder="e.g. Island"
                    maxLength={100}
                    className={inputClass}
                  />
                  <RateInputs row={row} name={row.area || `Area ${i + 1}`} onChange={(update) => setArea(row.key, update)} />
                  <button
                    type="button"
                    aria-label={`Remove ${row.area || `area ${i + 1}`}`}
                    onClick={() => setAreas((rows) => (rows.length > 1 ? rows.filter((r) => r.key !== row.key) : [toRow()]))}
                    className="flex h-10 items-center justify-center text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ))}
              <Button type="button" variant="outline" onClick={() => setAreas((rows) => [...rows, toRow()])}>
                <Plus />
                Add area
              </Button>
              <div className="space-y-2 border-t border-border pt-4">
                <div className={areaGrid}>
                  <span className="font-medium text-foreground">
                    Anywhere else{state ? ` in ${state}` : ''}
                    <span className="block text-caption font-normal text-muted-foreground">Optional</span>
                  </span>
                  <RateInputs row={elsewhere} name="Anywhere else" onChange={(update) => setElsewhere({ ...elsewhere, ...update })} />
                </div>
                <p className="text-caption text-muted-foreground">
                  Without a price here, someone whose area isn’t listed can’t order.
                </p>
              </div>
            </div>
          )}

          {dropped.length > 0 && (
            <p className="text-caption text-muted-foreground">
              Checkout also offers {dropped.join(', ')} here. Saving removes it: only Standard and Express are kept.
            </p>
          )}
        </form>

    </SidePanel>
  )
}

function RateInputs({ row, name, onChange }: { row: Row; name: string; onChange: (update: Partial<Row>) => void }) {
  return (
    <>
      <input aria-label={`${name} standard price`} inputMode="decimal" value={row.standard} onChange={(e) => onChange({ standard: e.target.value })} className={inputClass} />
      <input aria-label={`${name} standard days`} value={row.standardDays} onChange={(e) => onChange({ standardDays: e.target.value })} className={inputClass} />
      <input aria-label={`${name} express price`} inputMode="decimal" value={row.express} onChange={(e) => onChange({ express: e.target.value })} className={inputClass} />
      <input aria-label={`${name} express days`} value={row.expressDays} onChange={(e) => onChange({ expressDays: e.target.value })} className={inputClass} />
    </>
  )
}
