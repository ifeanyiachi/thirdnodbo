export type DeliveryRate = { price: string; daysMin: number | null; daysMax: number | null }

export type PlacePrice = {
  /** Null: the whole state, or anywhere else in it when other places name areas. */
  area: string | null
  standard: DeliveryRate | null
  express: DeliveryRate | null
  /** Rates from before Standard and Express were the only two. Saving drops them. */
  others: string[]
}

export type StatePrices = { state: string; places: PlacePrice[] }

export type CountryPrices = { country: string; states: StatePrices[]; allOthers: PlacePrice | null }

type ZoneRow = { id: string; country: string; states: string[] | null; area: string | null }
type RateRow = {
  zoneId: string
  name: string
  price: string
  estimatedDaysMin: number | null
  estimatedDaysMax: number | null
}

/** Zones and rates as an admin reads them: country, then state, then area. Areas come before the rest of the state. */
export function groupDeliveryPrices(zones: ZoneRow[], rates: RateRow[]): CountryPrices[] {
  const countries = new Map<string, CountryPrices>()
  for (const zone of zones) {
    const entry = countries.get(zone.country) ?? { country: zone.country, states: [], allOthers: null }
    countries.set(zone.country, entry)
    const place = readPlace(zone.area, rates.filter((r) => r.zoneId === zone.id))
    const name = zone.states?.[0]
    if (!name) {
      // Checkout uses the first one too.
      entry.allOthers ??= place
      continue
    }
    let state = entry.states.find((s) => s.state.toLowerCase() === name.toLowerCase())
    if (!state) entry.states.push((state = { state: name, places: [] }))
    if (!state.places.some((p) => p.area === place.area)) state.places.push(place)
  }
  for (const { states } of countries.values()) {
    states.sort((a, b) => a.state.localeCompare(b.state))
    for (const { places } of states) {
      places.sort((a, b) => (a.area === null ? 1 : b.area === null ? -1 : a.area.localeCompare(b.area)))
    }
  }
  return [...countries.values()]
}

function readPlace(area: string | null, rates: RateRow[]): PlacePrice {
  const express = rates.find((r) => /express/i.test(r.name))
  const standard = rates.find((r) => r !== express)
  const read = (r: RateRow | undefined): DeliveryRate | null =>
    r ? { price: r.price.replace(/\.00$/, ''), daysMin: r.estimatedDaysMin, daysMax: r.estimatedDaysMax } : null
  return {
    area,
    standard: read(standard),
    express: read(express),
    others: rates.filter((r) => r !== express && r !== standard).map((r) => r.name),
  }
}

/** "1–2", "3" or nothing. Null when it can't be read. */
export function parseDays(text: string): { daysMin: number | null; daysMax: number | null } | null {
  if (!text.trim()) return { daysMin: null, daysMax: null }
  const match = text.trim().match(/^(\d{1,3})(?:\s*(?:-|–|to)\s*(\d{1,3}))?$/)
  if (!match) return null
  const daysMin = Number(match[1])
  return { daysMin, daysMax: match[2] ? Number(match[2]) : daysMin }
}

export function formatDays({ daysMin, daysMax }: Pick<DeliveryRate, 'daysMin' | 'daysMax'>) {
  if (daysMin === null) return ''
  return daysMax === null || daysMax === daysMin ? String(daysMin) : `${daysMin}–${daysMax}`
}
