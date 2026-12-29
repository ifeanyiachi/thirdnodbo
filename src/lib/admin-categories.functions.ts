import { createServerFn } from '@tanstack/react-start'
import { eq, asc } from 'drizzle-orm'
import { z } from 'zod/v4'
import { requireAdmin } from './admin-session'
import { changes, logAdminAction } from './admin-log'
import { COMMISSION_PERCENT } from './commission'
import { db } from './db'
import { withTransaction } from './db/transaction'
import { productCategories, productCategoryAssignments } from './db/schema'
import { repriceProducts } from './services/shop-prices'

export const getAdminCategories = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')

    return db
      .select()
      .from(productCategories)
      .orderBy(asc(productCategories.displayOrder), asc(productCategories.name))
  },
)

const upsertCategorySchema = z.object({
  id: z.uuid().optional(),
  name: z.string().min(1).max(200),
  description: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  parentId: z.uuid().nullable().optional(),
  displayOrder: z.int().min(0),
  isActive: z.boolean(),
  commissionPercent: z.string().regex(COMMISSION_PERCENT).nullable().optional(),
})

export const upsertAdminCategory = createServerFn({ method: 'POST' })
  .validator((input: unknown) => upsertCategorySchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const { id } = data
    if (id) {
      const { changed, repriced } = await withTransaction(async (tx) => {
        const [before] = await tx.select().from(productCategories).where(eq(productCategories.id, id)).limit(1)
        await tx
          .update(productCategories)
          .set({
            name: data.name,
            description: data.description ?? null,
            imageUrl: data.imageUrl ?? null,
            parentId: data.parentId ?? null,
            displayOrder: data.displayOrder,
            isActive: data.isActive,
            commissionPercent: data.commissionPercent ?? null,
            updatedAt: new Date(),
          })
          .where(eq(productCategories.id, id))
        return { changed: changes(before, data), repriced: (await repriceProducts(tx)).length }
      })

      await logAdminAction(userId, 'update_category', 'category', id, { ...changed, productsRepriced: repriced })

      return { id, repriced }
    }

    const [row] = await db
      .insert(productCategories)
      .values({
        name: data.name,
        description: data.description ?? null,
        imageUrl: data.imageUrl ?? null,
        parentId: data.parentId ?? null,
        displayOrder: data.displayOrder,
        isActive: data.isActive,
        commissionPercent: data.commissionPercent ?? null,
      })
      .returning({ id: productCategories.id })

    await logAdminAction(userId, 'create_category', 'category', row.id)

    // Nothing is in a new category yet.
    return { id: row.id, repriced: 0 }
  })

const deleteCategorySchema = z.uuid()

export const deleteAdminCategory = createServerFn({ method: 'POST' })
  .validator((input: unknown) => deleteCategorySchema.parse(input))
  .handler(async ({ data: categoryId }) => {
    const { userId } = await requireAdmin('admin')

    const repriced = await withTransaction(async (tx) => {
      await tx
        .delete(productCategoryAssignments)
        .where(eq(productCategoryAssignments.categoryId, categoryId))

      await tx
        .delete(productCategories)
        .where(eq(productCategories.id, categoryId))

      return (await repriceProducts(tx)).length
    })

    await logAdminAction(userId, 'delete_category', 'category', categoryId, { productsRepriced: repriced })

    return { ok: true }
  })
