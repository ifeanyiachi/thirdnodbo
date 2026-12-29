import { createServerFn } from '@tanstack/react-start'
import { eq, and, isNull, ilike, inArray, desc, asc, count, sql } from 'drizzle-orm'
import { z } from 'zod/v4'
import { requireAdmin } from './admin-session'
import { checked, filter, offset, search } from './input'
import { changes, logAdminAction } from './admin-log'
import { COMMISSION_PERCENT, COST_PRICE, rateToField } from './commission'
import { db } from './db'
import { withTransaction } from './db/transaction'
import {
  products,
  productVariants,
  productImages,
  productCategories,
  productCategoryAssignments,
  vendors,
  productStatusEnum,
} from './db/schema'
import { MAX_IMPORT_ROWS, PRODUCT_COLUMN_KEYS, type ProductColumn } from './product-csv'
import { STATUS_NAMES, categoryPaths, checkImport, runImport } from './services/product-import'
import { repriceProducts } from './services/shop-prices'
import { escapeLike, groupBy } from './utils'

type ProductStatus = 'draft' | 'active' | 'out_of_stock' | 'archived'

const productStatusValues = z.enum(
  productStatusEnum.enumValues as [string, ...string[]],
)

const PAGE_SIZE = 25

const listFilters = { search, status: filter, categoryId: filter }

function matching(filters: { search?: string; status?: string; categoryId?: string }) {
  const conditions = [isNull(products.deletedAt)]

  if (filters.status && filters.status !== 'all') {
    conditions.push(eq(products.status, filters.status as ProductStatus))
  }

  if (filters.search?.trim()) {
    const term = `%${escapeLike(filters.search.trim())}%`
    conditions.push(
      sql`(${ilike(products.name, term)} OR ${ilike(products.sku, term)})`,
    )
  }

  if (filters.categoryId) {
    const productIdsInCategory = db
      .select({ productId: productCategoryAssignments.productId })
      .from(productCategoryAssignments)
      .where(eq(productCategoryAssignments.categoryId, filters.categoryId))

    conditions.push(inArray(products.id, productIdsInCategory))
  }

  return and(...conditions)
}

export const getAdminProducts = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ ...listFilters, offset })))
  .handler(async ({ data: filters }) => {
    await requireAdmin('support_agent')

    const where = matching(filters)

    const variantCountSq = db
      .select({
        productId: productVariants.productId,
        cnt: count().as('cnt'),
      })
      .from(productVariants)
      .groupBy(productVariants.productId)
      .as('vc')

    const [rows, [totalRow]] = await Promise.all([
      db
        .select({
          id: products.id,
          name: products.name,
          slug: products.slug,
          sku: products.sku,
          vendorId: products.vendorId,
          vendorName: vendors.name,
          vendorCountryCode: vendors.countryCode,
          vendorCurrencyCode: vendors.currencyCode,
          basePrice: products.basePrice,
          salePrice: products.salePrice,
          status: products.status,
          stockQuantity: products.stockQuantity,
          isFeatured: products.isFeatured,
          displayOrder: products.displayOrder,
          createdAt: products.createdAt,
          primaryImageUrl: productImages.imageUrl,
          variantCount: sql<number>`coalesce(${variantCountSq.cnt}, 0)`.as('variant_count'),
        })
        .from(products)
        .leftJoin(vendors, eq(vendors.id, products.vendorId))
        .leftJoin(
          productImages,
          and(
            eq(productImages.productId, products.id),
            eq(productImages.isPrimary, true),
          ),
        )
        .leftJoin(variantCountSq, eq(variantCountSq.productId, products.id))
        .where(where)
        .orderBy(desc(products.createdAt), desc(products.id))
        .limit(PAGE_SIZE + 1)
        .offset(filters.offset ?? 0),
      db.select({ value: count() }).from(products).where(where),
    ])

    const hasMore = rows.length > PAGE_SIZE
    const items = rows.slice(0, PAGE_SIZE)

    return {
      items,
      total: totalRow?.value ?? 0,
      hasMore,
      nextOffset: hasMore ? (filters.offset ?? 0) + PAGE_SIZE : null,
    }
  })

export const getAdminProduct = createServerFn({ method: 'GET' })
  .validator((input: unknown) => z.uuid().parse(input))
  .handler(async ({ data: productId }) => {
    await requireAdmin('support_agent')

    const [product] = await db
      .select({
        id: products.id,
        name: products.name,
        description: products.description,
        slug: products.slug,
        sku: products.sku,
        vendorId: products.vendorId,
        vendorName: vendors.name,
        vendorCountryCode: vendors.countryCode,
        vendorCurrencyCode: vendors.currencyCode,
        vendorCommissionPercent: vendors.commissionPercent,
        basePrice: products.basePrice,
        costPrice: products.costPrice,
        commissionPercent: products.commissionPercent,
        salePrice: products.salePrice,
        weightGrams: products.weightGrams,
        widthCm: products.widthCm,
        heightCm: products.heightCm,
        depthCm: products.depthCm,
        status: products.status,
        stockQuantity: products.stockQuantity,
        lowStockThreshold: products.lowStockThreshold,
        isFeatured: products.isFeatured,
        displayOrder: products.displayOrder,
        deletedAt: products.deletedAt,
        createdAt: products.createdAt,
        updatedAt: products.updatedAt,
      })
      .from(products)
      .leftJoin(vendors, eq(vendors.id, products.vendorId))
      .where(eq(products.id, productId))
      .limit(1)

    if (!product) throw new Error('Product not found')

    const [variants, images, categoryAssignments] = await Promise.all([
      db
        .select()
        .from(productVariants)
        .where(eq(productVariants.productId, productId))
        .orderBy(asc(productVariants.name)),
      db
        .select()
        .from(productImages)
        .where(eq(productImages.productId, productId))
        .orderBy(asc(productImages.displayOrder)),
      db
        .select({
          categoryId: productCategoryAssignments.categoryId,
        })
        .from(productCategoryAssignments)
        .where(eq(productCategoryAssignments.productId, productId)),
    ])

    return {
      product,
      variants,
      images,
      categoryIds: categoryAssignments.map((a) => a.categoryId),
    }
  })

const upsertProductSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().min(1).max(255),
  description: z.string().nullable().optional(),
  slug: z.string().min(1).max(255),
  sku: z.string().max(100).nullable().optional(),
  vendorId: z.uuid(),
  costPrice: z.string().regex(COST_PRICE),
  commissionPercent: z.string().regex(COMMISSION_PERCENT).nullable().optional(),
  salePrice: z.string().regex(/^\d+(\.\d{1,2})?$/).nullable().optional(),
  weightGrams: z.int().min(0).nullable().optional(),
  widthCm: z.string().nullable().optional(),
  heightCm: z.string().nullable().optional(),
  depthCm: z.string().nullable().optional(),
  status: productStatusValues,
  stockQuantity: z.int().min(0).default(0),
  lowStockThreshold: z.int().min(0).default(10),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
  isFeatured: z.boolean().default(false),
  displayOrder: z.int().min(0).default(0),
  categoryIds: z.array(z.uuid()).optional(),
})

export const upsertAdminProduct = createServerFn({ method: 'POST' })
  .validator((input: unknown) => upsertProductSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const { categoryIds, ...productData } = data

    const result = await withTransaction(async (tx) => {
      let productId: string
      let changed: Record<string, unknown> = {}

      if (productData.id) {
        const [before] = await tx.select().from(products).where(eq(products.id, productData.id)).limit(1)
        changed = changes(before, productData)
        await tx
          .update(products)
          .set({
            name: productData.name,
            description: productData.description ?? null,
            slug: productData.slug,
            sku: productData.sku ?? null,
            vendorId: productData.vendorId,
            costPrice: productData.costPrice,
            commissionPercent: productData.commissionPercent ?? null,
            salePrice: productData.salePrice ?? null,
            weightGrams: productData.weightGrams ?? null,
            widthCm: productData.widthCm ?? null,
            heightCm: productData.heightCm ?? null,
            depthCm: productData.depthCm ?? null,
            status: productData.status as ProductStatus,
            stockQuantity: productData.stockQuantity,
            lowStockThreshold: productData.lowStockThreshold,
            metadata: productData.metadata ?? {},
            isFeatured: productData.isFeatured,
            displayOrder: productData.displayOrder,
            updatedAt: new Date(),
          })
          .where(eq(products.id, productData.id))

        productId = productData.id
      } else {
        const [row] = await tx
          .insert(products)
          .values({
            name: productData.name,
            description: productData.description ?? null,
            slug: productData.slug,
            sku: productData.sku ?? null,
            vendorId: productData.vendorId,
            // The commission is added below, once the categories are saved.
            basePrice: productData.costPrice,
            costPrice: productData.costPrice,
            commissionPercent: productData.commissionPercent ?? null,
            salePrice: productData.salePrice ?? null,
            weightGrams: productData.weightGrams ?? null,
            widthCm: productData.widthCm ?? null,
            heightCm: productData.heightCm ?? null,
            depthCm: productData.depthCm ?? null,
            status: productData.status as ProductStatus,
            stockQuantity: productData.stockQuantity,
            lowStockThreshold: productData.lowStockThreshold,
            metadata: productData.metadata ?? {},
            isFeatured: productData.isFeatured,
            displayOrder: productData.displayOrder,
          })
          .returning({ id: products.id })

        productId = row.id
      }

      if (categoryIds !== undefined) {
        await tx
          .delete(productCategoryAssignments)
          .where(eq(productCategoryAssignments.productId, productId))

        if (categoryIds.length > 0) {
          await tx.insert(productCategoryAssignments).values(
            categoryIds.map((categoryId) => ({
              productId,
              categoryId,
            })),
          )
        }
      }

      const [price] = await repriceProducts(tx, [productId])
      if (data.id && price) changed.basePrice = { from: price.from, to: price.to }

      return { id: productId, changed }
    })

    await logAdminAction(userId, data.id ? 'update_product' : 'create_product', 'product', result.id, {
      name: data.name,
      ...result.changed,
    })

    return { id: result.id }
  })

/** Every product the list shows, in the import's layout. In parts, so a big shop fits in the response. */
const EXPORT_PART = 500

export const getProductsForExport = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ ...listFilters, offset })))
  .handler(async ({ data: filters }) => {
    await requireAdmin('support_agent')

    const start = filters.offset ?? 0
    const found = await db
      .select({ product: products, vendor: vendors.name })
      .from(products)
      .leftJoin(vendors, eq(vendors.id, products.vendorId))
      // Store credit has a page of its own, and the import can't change it.
      .where(and(matching(filters), sql`${products.productType} is distinct from 'store_credit'`))
      .orderBy(asc(products.name), asc(products.id))
      .limit(EXPORT_PART + 1)
      .offset(start)
    const part = found.slice(0, EXPORT_PART)
    const ids = part.map((r) => r.product.id)

    const [categories, assignments, images] = await Promise.all([
      db.select().from(productCategories),
      db.select().from(productCategoryAssignments).where(inArray(productCategoryAssignments.productId, ids)),
      db.select().from(productImages).where(and(inArray(productImages.productId, ids), eq(productImages.isPrimary, true))),
    ])
    const paths = categoryPaths(categories)
    const categoriesOf = groupBy(assignments, (a) => a.productId)
    const imageOf = new Map(images.map((i) => [i.productId, i.imageUrl]))

    return {
      rows: part.map(({ product: p, vendor }): Record<ProductColumn, string> => ({
        id: p.id,
        name: p.name,
        sku: p.sku ?? '',
        vendor: vendor ?? '',
        categories: (categoriesOf.get(p.id) ?? []).map((a) => paths.get(a.categoryId)).filter(Boolean).sort().join('; '),
        description: p.description ?? '',
        costPrice: p.costPrice ?? p.basePrice,
        commissionPercent: rateToField(p.commissionPercent),
        salePrice: p.salePrice ?? '',
        stockQuantity: String(p.stockQuantity ?? 0),
        lowStockThreshold: String(p.lowStockThreshold ?? 10),
        weightGrams: p.weightGrams?.toString() ?? '',
        status: STATUS_NAMES[p.status ?? 'draft'],
        isFeatured: p.isFeatured ? 'Yes' : 'No',
        displayOrder: String(p.displayOrder ?? 0),
        imageUrl: imageOf.get(p.id) ?? '',
      })),
      nextOffset: found.length > EXPORT_PART ? start + EXPORT_PART : null,
    }
  })

const importRows = z.object({
  rows: z
    .array(
      z.object({
        row: z.int().min(2),
        cells: z.partialRecord(z.enum(PRODUCT_COLUMN_KEYS), z.string().max(50_000)),
      }),
    )
    .min(1)
    .max(MAX_IMPORT_ROWS),
})

/** Says what each row would do. Changes nothing. */
export const checkProductImport = createServerFn({ method: 'POST' })
  .validator(checked(importRows))
  .handler(async ({ data }) => {
    await requireAdmin('admin')
    return checkImport(db, data.rows)
  })

/** Saves every row or none. */
export const importProducts = createServerFn({ method: 'POST' })
  .validator(checked(importRows))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')
    return withTransaction((tx) => runImport(tx, data.rows, userId))
  })

const deleteProductSchema = z.uuid()

export const deleteAdminProduct = createServerFn({ method: 'POST' })
  .validator((input: unknown) => deleteProductSchema.parse(input))
  .handler(async ({ data: productId }) => {
    const { userId } = await requireAdmin('admin')

    await db
      .update(products)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(products.id, productId))

    await logAdminAction(userId, 'delete_product', 'product', productId)

    return { ok: true }
  })

const bulkDeleteSchema = z.object({
  productIds: z.array(z.uuid()).min(1),
})

export const bulkDeleteAdminProducts = createServerFn({ method: 'POST' })
  .validator(checked(bulkDeleteSchema))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    await db
      .update(products)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(inArray(products.id, data.productIds))

    await logAdminAction(userId, 'bulk_delete_products', 'product', undefined, { count: data.productIds.length })

    return { ok: true, count: data.productIds.length }
  })

const upsertVariantSchema = z.object({
  id: z.uuid().optional(),
  productId: z.uuid(),
  name: z.string().min(1).max(100),
  sku: z.string().max(100).nullable().optional(),
  priceAdjustment: z.string().regex(/^-?\d+(\.\d{1,2})?$/).default('0'),
  stockQuantity: z.int().min(0).default(0),
  weightGrams: z.int().min(0).nullable().optional(),
  isActive: z.boolean().default(true),
})

export const upsertAdminVariant = createServerFn({ method: 'POST' })
  .validator((input: unknown) => upsertVariantSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    if (data.id) {
      const [before] = await db.select().from(productVariants).where(eq(productVariants.id, data.id)).limit(1)
      await db
        .update(productVariants)
        .set({
          name: data.name,
          sku: data.sku ?? null,
          priceAdjustment: data.priceAdjustment,
          stockQuantity: data.stockQuantity,
          weightGrams: data.weightGrams ?? null,
          isActive: data.isActive,
          updatedAt: new Date(),
        })
        .where(eq(productVariants.id, data.id))

      await logAdminAction(userId, 'update_variant', 'product_variant', data.id, {
        name: data.name,
        ...changes(before, data),
      })

      return { id: data.id }
    }

    const [row] = await db
      .insert(productVariants)
      .values({
        productId: data.productId,
        name: data.name,
        sku: data.sku ?? null,
        priceAdjustment: data.priceAdjustment,
        stockQuantity: data.stockQuantity,
        weightGrams: data.weightGrams ?? null,
        isActive: data.isActive,
      })
      .returning({ id: productVariants.id })

    await logAdminAction(userId, 'create_variant', 'product_variant', row.id, { name: data.name })

    return { id: row.id }
  })

const deleteVariantSchema = z.uuid()

export const deleteAdminVariant = createServerFn({ method: 'POST' })
  .validator((input: unknown) => deleteVariantSchema.parse(input))
  .handler(async ({ data: variantId }) => {
    const { userId } = await requireAdmin('admin')

    await db
      .delete(productVariants)
      .where(eq(productVariants.id, variantId))

    await logAdminAction(userId, 'delete_variant', 'product_variant', variantId)

    return { ok: true }
  })

const addImageSchema = z.object({
  productId: z.uuid(),
  imageUrl: z.string().min(1).max(500),
  altText: z.string().max(255).nullable().optional(),
  isPrimary: z.boolean().default(false),
})

export const addAdminProductImage = createServerFn({ method: 'POST' })
  .validator((input: unknown) => addImageSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const existing = await db
      .select({ displayOrder: productImages.displayOrder })
      .from(productImages)
      .where(eq(productImages.productId, data.productId))
      .orderBy(desc(productImages.displayOrder))
      .limit(1)

    const nextOrder = existing.length > 0 ? (existing[0].displayOrder ?? 0) + 1 : 0

    const [row] = await db
      .insert(productImages)
      .values({
        productId: data.productId,
        imageUrl: data.imageUrl,
        altText: data.altText ?? null,
        isPrimary: data.isPrimary,
        displayOrder: nextOrder,
      })
      .returning({ id: productImages.id })

    await logAdminAction(userId, 'add_product_image', 'product_image', data.productId, { imageId: row.id })

    return { id: row.id }
  })

const updateImageSchema = z.object({
  id: z.uuid(),
  altText: z.string().max(255).nullable().optional(),
  isPrimary: z.boolean().optional(),
  displayOrder: z.int().min(0).optional(),
})

export const updateAdminProductImage = createServerFn({ method: 'POST' })
  .validator((input: unknown) => updateImageSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const updates: Record<string, unknown> = {}

    if (data.altText !== undefined) updates.altText = data.altText ?? null
    if (data.isPrimary !== undefined) updates.isPrimary = data.isPrimary
    if (data.displayOrder !== undefined) updates.displayOrder = data.displayOrder

    if (Object.keys(updates).length > 0) {
      await db
        .update(productImages)
        .set(updates)
        .where(eq(productImages.id, data.id))
    }

    await logAdminAction(userId, 'update_product_image', 'product_image', data.id)

    return { ok: true }
  })

const deleteImageSchema = z.uuid()

export const deleteAdminProductImage = createServerFn({ method: 'POST' })
  .validator((input: unknown) => deleteImageSchema.parse(input))
  .handler(async ({ data: imageId }) => {
    const { userId } = await requireAdmin('admin')

    await db
      .delete(productImages)
      .where(eq(productImages.id, imageId))

    await logAdminAction(userId, 'delete_product_image', 'product_image', imageId)

    return { ok: true }
  })
