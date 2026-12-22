import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { logAdminAction } from './admin-audit.functions'
import { requireAdmin } from './auth.functions'
import { getPlatformSettingValue, upsertPlatformSetting } from './services/platform-settings'
import { db } from './db'
import { shippingZones, shippingZoneCountries, shippingRates } from './db/schema'

export const getAdminShippingData = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin()

    const [zones, countries, rates] = await Promise.all([
      db.select().from(shippingZones),
      db.select().from(shippingZoneCountries),
      db.select().from(shippingRates),
    ])

    return { zones, countries, rates }
  },
)

const upsertZoneSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().min(1).max(255),
  isActive: z.boolean(),
  countryCodes: z.array(z.string()),
})

export const upsertAdminShippingZone = createServerFn({ method: 'POST' })
  .validator((input: unknown) => upsertZoneSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const result = await db.transaction(async (tx) => {
      let zoneId: string

      if (data.id) {
        await tx
          .update(shippingZones)
          .set({
            name: data.name,
            isActive: data.isActive,
            updatedAt: new Date(),
          })
          .where(eq(shippingZones.id, data.id))

        zoneId = data.id

        await tx
          .delete(shippingZoneCountries)
          .where(eq(shippingZoneCountries.zoneId, zoneId))
      } else {
        const [row] = await tx
          .insert(shippingZones)
          .values({
            name: data.name,
            isActive: data.isActive,
          })
          .returning({ id: shippingZones.id })

        zoneId = row.id
      }

      if (data.countryCodes.length > 0) {
        await tx.insert(shippingZoneCountries).values(
          data.countryCodes.map((code) => ({
            zoneId,
            countryCode: code,
          })),
        )
      }

      return { id: zoneId }
    })

    await logAdminAction(userId, data.id ? 'update_shipping_zone' : 'create_shipping_zone', 'shipping_zone', result.id)

    return result
  })

const deleteZoneSchema = z.uuid()

export const deleteAdminShippingZone = createServerFn({ method: 'POST' })
  .validator((input: unknown) => deleteZoneSchema.parse(input))
  .handler(async ({ data: zoneId }) => {
    const { userId } = await requireAdmin('admin')

    await db.delete(shippingZones).where(eq(shippingZones.id, zoneId))

    await logAdminAction(userId, 'delete_shipping_zone', 'shipping_zone', zoneId)

    return { ok: true }
  })

const upsertRateSchema = z
  .object({
    id: z.uuid().optional(),
    zoneId: z.uuid(),
    name: z.string().min(1).max(100),
    minWeightGrams: z.int().min(0).default(0),
    maxWeightGrams: z.int().min(0).nullable().optional(),
    price: z.string().regex(/^\d+(\.\d{1,2})?$/),
    currencyCode: z.string().min(1).max(3),
    estimatedDaysMin: z.int().min(0).nullable().optional(),
    estimatedDaysMax: z.int().min(0).nullable().optional(),
    isActive: z.boolean(),
  })
  .refine(
    (d) => d.maxWeightGrams == null || d.maxWeightGrams >= d.minWeightGrams,
    { message: 'maxWeightGrams must be >= minWeightGrams' },
  )

export const upsertAdminShippingRate = createServerFn({ method: 'POST' })
  .validator((input: unknown) => upsertRateSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    if (data.id) {
      await db
        .update(shippingRates)
        .set({
          zoneId: data.zoneId,
          name: data.name,
          minWeightGrams: data.minWeightGrams,
          maxWeightGrams: data.maxWeightGrams ?? null,
          price: data.price,
          currencyCode: data.currencyCode,
          estimatedDaysMin: data.estimatedDaysMin ?? null,
          estimatedDaysMax: data.estimatedDaysMax ?? null,
          isActive: data.isActive,
          updatedAt: new Date(),
        })
        .where(eq(shippingRates.id, data.id))

      await logAdminAction(userId, 'update_shipping_rate', 'shipping_rate', data.id)

      return { id: data.id }
    }

    const [row] = await db
      .insert(shippingRates)
      .values({
        zoneId: data.zoneId,
        name: data.name,
        minWeightGrams: data.minWeightGrams,
        maxWeightGrams: data.maxWeightGrams ?? null,
        price: data.price,
        currencyCode: data.currencyCode,
        estimatedDaysMin: data.estimatedDaysMin ?? null,
        estimatedDaysMax: data.estimatedDaysMax ?? null,
        isActive: data.isActive,
      })
      .returning({ id: shippingRates.id })

    await logAdminAction(userId, 'create_shipping_rate', 'shipping_rate', row.id)

    return { id: row.id }
  })

const deleteRateSchema = z.uuid()

export const deleteAdminShippingRate = createServerFn({ method: 'POST' })
  .validator((input: unknown) => deleteRateSchema.parse(input))
  .handler(async ({ data: rateId }) => {
    const { userId } = await requireAdmin('admin')

    await db.delete(shippingRates).where(eq(shippingRates.id, rateId))

    await logAdminAction(userId, 'delete_shipping_rate', 'shipping_rate', rateId)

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
  await requireAdmin()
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
    await upsertPlatformSetting(NOD_COPY_PRICES_KEY, data, 'Price of a printed or handwritten copy of a nod (NGN, before delivery)')
    await logAdminAction(userId, 'update_nod_copy_prices', 'platform_setting', undefined, data)
    return { ok: true }
  })
