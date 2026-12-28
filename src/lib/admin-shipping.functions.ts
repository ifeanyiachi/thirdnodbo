import { createServerFn } from '@tanstack/react-start'
import { eq, inArray } from 'drizzle-orm'
import { z } from 'zod/v4'
import { changes, logAdminAction } from './admin-log'
import { requireAdmin } from './admin-session'
import { getPlatformSettingValue, upsertPlatformSetting } from './services/platform-settings'
import { groupDeliveryPrices, type CountryPrices } from './delivery-prices'
import { db } from './db'
import { shippingZones, shippingZoneCountries, shippingRates } from './db/schema'

// Each price is a zone in the database: one country, and a state (none: every state without a
// price of its own), and maybe an area of that state. Checkout reads the same rows
// (src/lib/shipping-zones.ts in the main app).

export const getDeliveryPrices = createServerFn({ method: 'GET' }).handler(async (): Promise<CountryPrices[]> => {
  await requireAdmin('support_agent')
  const [zones, rates] = await Promise.all([
    db
      .select({
        id: shippingZones.id,
        country: shippingZoneCountries.countryCode,
        states: shippingZones.states,
        area: shippingZones.area,
      })
      .from(shippingZones)
      .innerJoin(shippingZoneCountries, eq(shippingZoneCountries.zoneId, shippingZones.id))
      .where(eq(shippingZones.isActive, true))
      .orderBy(shippingZones.createdAt, shippingZones.id),
    db.select().from(shippingRates).where(eq(shippingRates.isActive, true)).orderBy(shippingRates.price),
  ])
  return groupDeliveryPrices(zones, rates)
})

const rateSchema = z
  .object({
    price: z.string().regex(/^\d{1,8}(\.\d{1,2})?$/, 'Enter prices as numbers, like 3500'),
    daysMin: z.int().min(0).max(365).nullable(),
    daysMax: z.int().min(0).max(365).nullable(),
  })
  .refine((r) => r.daysMin === null || r.daysMax === null || r.daysMax >= r.daysMin, 'Enter days from low to high, like 1–2')

const placeSchema = z.object({
  /** Null: the whole state, or anywhere else in it when other places name areas. */
  area: z.string().trim().min(1).max(100).nullable(),
  standard: rateSchema,
  express: rateSchema.nullable(),
})

const countrySchema = z.string().regex(/^[A-Z]{2}$/)
const stateSchema = z.string().trim().min(1).max(80).nullable()

const savePricesSchema = z
  .object({ country: countrySchema, state: stateSchema, places: z.array(placeSchema).min(1).max(100) })
  .refine((d) => d.state !== null || (d.places.length === 1 && d.places[0]!.area === null), 'Only a state can have areas')
  .refine(
    (d) => new Set(d.places.map((p) => p.area?.toLowerCase() ?? '')).size === d.places.length,
    'Two areas have the same name',
  )

/** The zones holding a state's prices (or, with no state, the price for all other states). */
async function findZoneIds(country: string, state: string | null) {
  const zones = await db
    .select({ id: shippingZones.id, states: shippingZones.states })
    .from(shippingZones)
    .innerJoin(shippingZoneCountries, eq(shippingZoneCountries.zoneId, shippingZones.id))
    .where(eq(shippingZoneCountries.countryCode, country))
  return zones
    .filter((zone) =>
      state === null ? !zone.states?.length : zone.states?.some((s) => s.toLowerCase() === state.toLowerCase()),
    )
    .map((zone) => zone.id)
}

/** Replaces everything priced for a state (or for all other states) with these prices. */
export const saveDeliveryPrices = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    const parsed = savePricesSchema.safeParse(input)
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Check the prices')
    return parsed.data
  })
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')
    const oldIds = await findZoneIds(data.country, data.state)
    const places = data.places.map((place) => ({ ...place, zoneId: crypto.randomUUID() }))

    // One atomic batch: the neon-http driver has no interactive transactions. Deleting a zone
    // deletes its country and rates with it.
    await db.batch([
      db.delete(shippingZones).where(inArray(shippingZones.id, oldIds)),
      db.insert(shippingZones).values(
        places.map(({ zoneId, area }) => ({
          id: zoneId,
          name: [data.state ?? 'All other states', area].filter(Boolean).join(', ').slice(0, 100),
          states: data.state === null ? null : [data.state],
          area,
        })),
      ),
      db.insert(shippingZoneCountries).values(places.map(({ zoneId }) => ({ zoneId, countryCode: data.country }))),
      db.insert(shippingRates).values(
        places.flatMap(({ zoneId, standard, express }) =>
          [{ name: 'Standard', rate: standard }, { name: 'Express', rate: express }].flatMap(({ name, rate }) =>
            rate
              ? [{ zoneId, name, price: rate.price, estimatedDaysMin: rate.daysMin, estimatedDaysMax: rate.daysMax }]
              : [],
          ),
        ),
      ),
    ])

    await logAdminAction(userId, 'save_delivery_prices', 'shipping_zone', undefined, {
      country: data.country,
      state: data.state,
      places: data.places,
    })
    return { ok: true }
  })

/** Removes a state's own prices, so it takes the price for all other states. */
export const removeDeliveryPrices = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.object({ country: countrySchema, state: stateSchema }).parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')
    const ids = await findZoneIds(data.country, data.state)
    if (ids.length > 0) await db.delete(shippingZones).where(inArray(shippingZones.id, ids))
    await logAdminAction(userId, 'remove_delivery_prices', 'shipping_zone', undefined, data)
    return { ok: true }
  })

// -- Nod copies --------------------------------------------------------------

/** Read by the main app (src/lib/physical-copy.ts there): keep the key and shape in sync. */
const NOD_COPY_PRICES_KEY = 'physical_copy_prices'

/** Naira amounts as strings, or null when that copy isn't offered. */
export type NodCopyPrices = { printed: string | null; handwritten: string | null }

const copyPriceSchema = z
  .string()
  .regex(/^\d{1,7}(\.\d{1,2})?$/, 'Enter a price like 3500, without commas')
  .refine((v) => Number(v) > 0, 'Enter a price above 0, or leave it empty')
  .nullable()

export const getNodCopyPrices = createServerFn({ method: 'GET' }).handler(async (): Promise<NodCopyPrices> => {
  await requireAdmin('support_agent')
  const value = await getPlatformSettingValue<Partial<NodCopyPrices>>(NOD_COPY_PRICES_KEY)
  return { printed: value?.printed ?? null, handwritten: value?.handwritten ?? null }
})

export const saveNodCopyPrices = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    const parsed = z.object({ printed: copyPriceSchema, handwritten: copyPriceSchema }).safeParse(input)
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Check the prices')
    return parsed.data
  })
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')
    const before = await getPlatformSettingValue<object>(NOD_COPY_PRICES_KEY)
    await upsertPlatformSetting(NOD_COPY_PRICES_KEY, data, 'Price of a printed or handwritten copy of a nod (NGN, before delivery)')
    await logAdminAction(userId, 'update_nod_copy_prices', 'platform_setting', NOD_COPY_PRICES_KEY, changes(before, data))
    return { ok: true }
  })

// -- Unknown addresses -------------------------------------------------------

/** Read by the main app (src/lib/unknown-address.ts there): keep the key and shape in sync. */
const UNKNOWN_ADDRESS_PRICE_KEY = 'unknown_address_delivery_price'

/** What delivery costs when the sender doesn't know the address, in naira. Null when that isn't offered. */
export const getUnknownAddressPrice = createServerFn({ method: 'GET' }).handler(async (): Promise<string | null> => {
  await requireAdmin('support_agent')
  return (await getPlatformSettingValue<{ price?: string | null }>(UNKNOWN_ADDRESS_PRICE_KEY))?.price ?? null
})

export const saveUnknownAddressPrice = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    const parsed = z.object({ price: copyPriceSchema }).safeParse(input)
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Check the price')
    return parsed.data
  })
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')
    const before = await getPlatformSettingValue<object>(UNKNOWN_ADDRESS_PRICE_KEY)
    await upsertPlatformSetting(UNKNOWN_ADDRESS_PRICE_KEY, data, 'Delivery price for a gift whose sender doesn’t know the address (NGN, anywhere in Nigeria)')
    await logAdminAction(userId, 'update_unknown_address_price', 'platform_setting', UNKNOWN_ADDRESS_PRICE_KEY, changes(before, data))
    return { ok: true }
  })
