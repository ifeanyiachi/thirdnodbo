import { createServerFn } from '@tanstack/react-start'
import { eq, asc } from 'drizzle-orm'
import { z } from 'zod/v4'
import { requireAdmin } from './auth.functions'
import { logAdminAction } from './admin-audit.functions'
import { db } from './db'
import { productCategories, productCategoryAssignments } from './db/schema'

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
})

export const upsertAdminCategory = createServerFn({ method: 'POST' })
  .validator((input: unknown) => upsertCategorySchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    if (data.id) {
      await db
        .update(productCategories)
        .set({
          name: data.name,
          description: data.description ?? null,
          imageUrl: data.imageUrl ?? null,
          parentId: data.parentId ?? null,
          displayOrder: data.displayOrder,
          isActive: data.isActive,
          updatedAt: new Date(),
        })
        .where(eq(productCategories.id, data.id))

      await logAdminAction(userId, 'update_category', 'category', data.id)

      return { id: data.id }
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
      })
      .returning({ id: productCategories.id })

    await logAdminAction(userId, 'create_category', 'category', row.id)

    return { id: row.id }
  })

const deleteCategorySchema = z.uuid()

export const deleteAdminCategory = createServerFn({ method: 'POST' })
  .validator((input: unknown) => deleteCategorySchema.parse(input))
  .handler(async ({ data: categoryId }) => {
    const { userId } = await requireAdmin('admin')

    await db
      .delete(productCategoryAssignments)
      .where(eq(productCategoryAssignments.categoryId, categoryId))

    await db
      .delete(productCategories)
      .where(eq(productCategories.id, categoryId))

    await logAdminAction(userId, 'delete_category', 'category', categoryId)

    return { ok: true }
  })
