import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { getDeliveryPrices, getNodCopyPrices, getUnknownAddressPrice } from '@/lib/admin-shipping.functions'
import { formatDays, type CountryPrices, type DeliveryRate, type PlacePrice } from '@/lib/delivery-prices'
import { NodCopyPricesSection } from '@/components/admin/shop/nod-copy-prices-section'
import { UnknownAddressPriceSection } from '@/components/admin/shop/unknown-address-price-section'
import { StatePricesDialog, type EditTarget } from '@/components/admin/shop/state-prices-dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { RequireRole } from '@/components/admin/require-role'

export const Route = createFileRoute('/_admin/shop/shipping')({
  loader: async () => {
    const [countries, copyPrices, unknownAddressPrice] = await Promise.all([getDeliveryPrices(), getNodCopyPrices(), getUnknownAddressPrice()])
    return { countries, copyPrices, unknownAddressPrice }
  },
  component: ShippingPage,
})

const COUNTRIES: { code: string; name: string }[] = [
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
  return COUNTRIES.find((c) => c.code === code)?.name ?? code
}

function ShippingPage() {
  const { countries, copyPrices, unknownAddressPrice } = Route.useLoaderData()
  // Countries opened with "Add country" but not priced yet. They are saved with their first price.
  const [added, setAdded] = useState<string[]>([])
  const [selected, setSelected] = useState(countries.some((c) => c.country === 'NG') ? 'NG' : countries[0]?.country ?? 'NG')
  const [editing, setEditing] = useState<EditTarget | null>(null)

  const codes = [...new Set(['NG', ...countries.map((c) => c.country), ...added])]
  const prices: CountryPrices = countries.find((c) => c.country === selected) ?? { country: selected, states: [], allOthers: null }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Shipping</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Prices for nod copies and for delivery, by state</p>
      </div>

      <div className="flex-1 px-8 py-6">
        <NodCopyPricesSection prices={copyPrices} />
        <UnknownAddressPriceSection price={unknownAddressPrice} />

        <h2 className="text-base font-semibold text-foreground">Delivery prices</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">What senders pay to deliver a gift, by state.</p>

        <div role="group" aria-label="Country" className="mt-4 flex flex-wrap items-center gap-2">
          {codes.map((code) => (
            <button
              key={code}
              type="button"
              aria-pressed={code === selected}
              onClick={() => setSelected(code)}
              className={cn(
                'h-9 rounded-full border px-3.5 text-sm font-medium',
                code === selected ? 'border-foreground bg-foreground text-background' : 'border-border text-foreground hover:bg-muted',
              )}
            >
              {countryName(code)}
            </button>
          ))}
          <RequireRole>
            <select
              aria-label="Add country"
              value=""
              onChange={(e) => {
                setAdded([...added, e.target.value])
                setSelected(e.target.value)
              }}
              className="h-9 rounded-full border border-border bg-background px-3 text-sm font-medium text-foreground"
            >
              <option value="">Add country…</option>
              {COUNTRIES.filter((c) => !codes.includes(c.code)).map((c) => (
                <option key={c.code} value={c.code}>{c.name}</option>
              ))}
            </select>
          </RequireRole>
        </div>

        <div className="mt-6 mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">States in {countryName(selected)}</h3>
          <RequireRole>
            <Button size="lg" onClick={() => setEditing({ kind: 'add' })}>
              <Plus />
              Add state
            </Button>
          </RequireRole>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th scope="col" className="px-4 py-2.5 text-left font-medium">State</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Standard</th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">Express</th>
                <th scope="col" className="w-28"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {prices.states.map(({ state, places }) => {
                const areas = places.filter((p) => p.area !== null).length
                return (
                  <PriceRow
                    key={state}
                    name={state}
                    note={areas === 0 ? 'One price' : areas === 1 ? '1 area' : `${areas} areas`}
                    places={places}
                    onEdit={() => setEditing({ kind: 'state', state, places })}
                  />
                )
              })}
              <PriceRow
                name="All other states"
                note={prices.allOthers ? 'Every state you haven’t added' : 'No price: only the states you add can be delivered to'}
                places={prices.allOthers ? [prices.allOthers] : []}
                onEdit={() => setEditing({ kind: 'others', price: prices.allOthers })}
                className="bg-muted/50"
              />
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <StatePricesDialog
          country={selected}
          countryName={countryName(selected)}
          target={editing}
          takenStates={prices.states.map((s) => s.state)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

function PriceRow({
  name,
  note,
  places,
  onEdit,
  className,
}: {
  name: string
  note: string
  places: PlacePrice[]
  onEdit: () => void
  className?: string
}) {
  return (
    <tr className={cn('border-b border-border last:border-b-0', className)}>
      <th scope="row" className="px-4 py-3 text-left font-medium text-foreground">
        {name}
        <span className="block text-xs font-normal text-muted-foreground">{note}</span>
      </th>
      <PriceCell rates={places.map((p) => p.standard)} />
      <PriceCell rates={places.map((p) => p.express)} />
      <td className="px-4 py-3 text-right">
        <RequireRole>
          <Button variant="ghost" onClick={onEdit} aria-label={`${places.length > 0 ? 'Edit' : 'Set a price for'} ${name}`}>
            {places.length > 0 ? <><Pencil />Edit</> : 'Set a price'}
          </Button>
        </RequireRole>
      </td>
    </tr>
  )
}

/** The price, or the lowest of several. */
function PriceCell({ rates }: { rates: (DeliveryRate | null)[] }) {
  const priced = rates.filter((r) => r !== null).sort((a, b) => Number(a.price) - Number(b.price))
  const lowest = priced[0]
  if (!lowest) return <td className="px-4 py-3 text-right text-muted-foreground">Not offered</td>
  const days = formatDays(lowest)
  return (
    <td className="px-4 py-3 text-right text-foreground">
      {rates.length > 1 && 'from '}₦{Number(lowest.price).toLocaleString('en-NG')}
      {days && <span className="block text-xs text-muted-foreground">{days} {days === '1' ? 'day' : 'days'}</span>}
    </td>
  )
}
