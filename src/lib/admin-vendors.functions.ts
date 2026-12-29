import { createServerFn } from '@tanstack/react-start'
import { eq, and, isNull, inArray, desc, asc, count, sql } from 'drizzle-orm'
import { z } from 'zod/v4'
import { changes, logAdminAction } from './admin-log'
import { requireAdmin } from './admin-session'
import { COMMISSION_PERCENT } from './commission'
import { db } from './db'
import { withTransaction } from './db/transaction'
import { products, productImages, vendors } from './db/schema'
import { repriceProducts } from './services/shop-prices'

export const getAdminVendors = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')

    const rows = await db
      .select({
        id: vendors.id,
        name: vendors.name,
        countryCode: vendors.countryCode,
        currencyCode: vendors.currencyCode,
        contactName: vendors.contactName,
        contactEmail: vendors.contactEmail,
        contactPhone: vendors.contactPhone,
        notes: vendors.notes,
        commissionPercent: vendors.commissionPercent,
        isActive: vendors.isActive,
        createdAt: vendors.createdAt,
        productCount: count(products.id),
      })
      .from(vendors)
      .leftJoin(
        products,
        and(eq(products.vendorId, vendors.id), isNull(products.deletedAt)),
      )
      .groupBy(vendors.id)
      .orderBy(asc(vendors.name))

    return rows
  },
)

const vendorIdSchema = z.uuid()

export const getAdminVendorDetail = createServerFn({ method: 'GET' })
  .validator((input: unknown) => vendorIdSchema.parse(input))
  .handler(async ({ data: vendorId }) => {
    await requireAdmin('support_agent')

    const [vendor] = await db
      .select({
        id: vendors.id,
        name: vendors.name,
        countryCode: vendors.countryCode,
        currencyCode: vendors.currencyCode,
        contactName: vendors.contactName,
        contactEmail: vendors.contactEmail,
        contactPhone: vendors.contactPhone,
        address: sql<Record<string, string> | null>`${vendors.address}`.as(
          'address',
        ),
        notes: vendors.notes,
        commissionPercent: vendors.commissionPercent,
        isActive: vendors.isActive,
        createdAt: vendors.createdAt,
        updatedAt: vendors.updatedAt,
      })
      .from(vendors)
      .where(eq(vendors.id, vendorId))
      .limit(1)

    if (!vendor) throw new Error('Vendor not found')

    const vendorProducts = await db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        sku: products.sku,
        basePrice: products.basePrice,
        salePrice: products.salePrice,
        status: products.status,
        stockQuantity: products.stockQuantity,
        isFeatured: products.isFeatured,
        createdAt: products.createdAt,
        primaryImageUrl: productImages.imageUrl,
      })
      .from(products)
      .leftJoin(
        productImages,
        and(
          eq(productImages.productId, products.id),
          eq(productImages.isPrimary, true),
        ),
      )
      .where(and(eq(products.vendorId, vendorId), isNull(products.deletedAt)))
      .orderBy(desc(products.createdAt))

    return { vendor, products: vendorProducts }
  })

const upsertVendorSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().min(1).max(255),
  countryCode: z.string().min(2).max(2),
  currencyCode: z.string().min(3).max(3),
  contactName: z.string().nullable().optional(),
  contactEmail: z.string().email().nullable().optional(),
  contactPhone: z.string().nullable().optional(),
  address: z.record(z.string(), z.unknown()).nullable().optional(),
  notes: z.string().nullable().optional(),
  commissionPercent: z.string().regex(COMMISSION_PERCENT).nullable().optional(),
  isActive: z.boolean(),
})

export const upsertAdminVendor = createServerFn({ method: 'POST' })
  .validator((input: unknown) => upsertVendorSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const { id } = data
    if (id) {
      const { changed, repriced } = await withTransaction(async (tx) => {
        const [existing] = await tx.select().from(vendors).where(eq(vendors.id, id)).limit(1)

        await tx
          .update(vendors)
          .set({
            name: data.name,
            countryCode: data.countryCode,
            currencyCode: data.currencyCode,
            contactName: data.contactName ?? null,
            contactEmail: data.contactEmail ?? null,
            contactPhone: data.contactPhone ?? null,
            address: data.address ?? null,
            notes: data.notes ?? null,
            commissionPercent: data.commissionPercent ?? null,
            isActive: data.isActive,
            updatedAt: new Date(),
          })
          .where(eq(vendors.id, id))

        if (existing?.isActive && !data.isActive) {
          await tx
            .update(products)
            .set({ status: 'archived', updatedAt: new Date() })
            .where(
              and(
                eq(products.vendorId, id),
                eq(products.status, 'active'),
                isNull(products.deletedAt),
              ),
            )
        }

        return { changed: changes(existing, data), repriced: (await repriceProducts(tx)).length }
      })

      await logAdminAction(userId, 'update_vendor', 'vendor', id, {
        // Contact details stay out of the log.
        commissionPercent: changed.commissionPercent,
        productsRepriced: repriced,
      })

      return { id, repriced }
    }

    const [row] = await db
      .insert(vendors)
      .values({
        name: data.name,
        countryCode: data.countryCode,
        currencyCode: data.currencyCode,
        contactName: data.contactName ?? null,
        contactEmail: data.contactEmail ?? null,
        contactPhone: data.contactPhone ?? null,
        address: data.address ?? null,
        notes: data.notes ?? null,
        commissionPercent: data.commissionPercent ?? null,
        isActive: data.isActive,
      })
      .returning({ id: vendors.id })

    await logAdminAction(userId, 'create_vendor', 'vendor', row.id)

    return { id: row.id, repriced: 0 }
  })

const deleteVendorSchema = z.uuid()

export const deleteAdminVendor = createServerFn({ method: 'POST' })
  .validator((input: unknown) => deleteVendorSchema.parse(input))
  .handler(async ({ data: vendorId }) => {
    const { userId } = await requireAdmin('admin')

    const [productCount] = await db
      .select({ value: count() })
      .from(products)
      .where(
        and(eq(products.vendorId, vendorId), isNull(products.deletedAt)),
      )

    if ((productCount?.value ?? 0) > 0) {
      throw new Error(
        'Cannot delete vendor with existing products. Remove or reassign products first.',
      )
    }

    await db.delete(vendors).where(eq(vendors.id, vendorId))

    await logAdminAction(userId, 'delete_vendor', 'vendor', vendorId)

    return { ok: true }
  })

const transferProductsSchema = z.object({
  productIds: z.array(z.uuid()).min(1),
  targetVendorId: z.uuid(),
})

export const transferProducts = createServerFn({ method: 'POST' })
  .validator((input: unknown) => transferProductsSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const [target] = await db
      .select({ id: vendors.id })
      .from(vendors)
      .where(eq(vendors.id, data.targetVendorId))
      .limit(1)

    if (!target) throw new Error('Target vendor not found')

    const repriced = await withTransaction(async (tx) => {
      await tx
        .update(products)
        .set({ vendorId: data.targetVendorId, updatedAt: new Date() })
        .where(inArray(products.id, data.productIds))
      return (await repriceProducts(tx, data.productIds)).length
    })

    await logAdminAction(userId, 'transfer_products', 'vendor', data.targetVendorId, {
      productIds: data.productIds,
      productsRepriced: repriced,
    })

    return { ok: true, count: data.productIds.length }
  })
