import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, desc, sql, count } from 'drizzle-orm'
import { db } from './db'
import { wishlists, wishlistItems, users } from './db/schema'
import { requireAdmin } from './admin-session'
import { forRole, logView } from './personal-data'
import { logAdminAction } from './admin-log'

export const getAdminWishlists = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { role } = await requireAdmin('support_agent')

    const rows = await db
      .select({
        id: wishlists.id,
        title: wishlists.title,
        isActive: wishlists.isActive,
        createdAt: wishlists.createdAt,
        userName: users.name,
        userEmail: users.email,
        userId: wishlists.userId,
        itemCount: count(wishlistItems.id),
      })
      .from(wishlists)
      .innerJoin(users, eq(wishlists.userId, users.id))
      .leftJoin(wishlistItems, eq(wishlists.id, wishlistItems.wishlistId))
      .groupBy(wishlists.id, users.name, users.email)
      .orderBy(desc(wishlists.createdAt))

    return forRole(role, rows.map((r) => ({
      ...r,
      itemCount: Number(r.itemCount),
      createdAt: r.createdAt?.toISOString() ?? null,
    })))
  },
)

export const getAdminWishlistDetails = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ wishlistId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const caller = await requireAdmin('support_agent')

    const [wishlist] = await db
      .select({
        id: wishlists.id,
        title: wishlists.title,
        isActive: wishlists.isActive,
        createdAt: wishlists.createdAt,
        updatedAt: wishlists.updatedAt,
        userId: wishlists.userId,
        userName: users.name,
        userEmail: users.email,
      })
      .from(wishlists)
      .innerJoin(users, eq(wishlists.userId, users.id))
      .where(eq(wishlists.id, data.wishlistId))
      .limit(1)

    if (!wishlist) throw new Error('Wishlist not found')
    await logView(caller, 'wishlist', data.wishlistId)

    const items = await db
      .select()
      .from(wishlistItems)
      .where(eq(wishlistItems.wishlistId, data.wishlistId))
      .orderBy(wishlistItems.displayOrder)

    return {
      ...wishlist,
      createdAt: wishlist.createdAt?.toISOString() ?? null,
      updatedAt: wishlist.updatedAt?.toISOString() ?? null,
      items: items.map((item) => ({
        ...item,
        price: item.price ? Number(item.price) : null,
        fulfilledAt: item.fulfilledAt?.toISOString() ?? null,
        createdAt: item.createdAt?.toISOString() ?? null,
      })),
    }
  })

export const removeWishlistItem = createServerFn({ method: 'POST' })
  .validator((data: unknown) => z.object({ itemId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('support_agent')

    const [item] = await db
      .select({
        id: wishlistItems.id,
        name: wishlistItems.name,
        wishlistId: wishlistItems.wishlistId,
      })
      .from(wishlistItems)
      .where(eq(wishlistItems.id, data.itemId))
      .limit(1)

    if (!item) throw new Error('Item not found')

    await db.delete(wishlistItems).where(eq(wishlistItems.id, data.itemId))

    await logAdminAction(
      userId,
      'remove_wishlist_item',
      'wishlist_item',
      data.itemId,
      { itemName: item.name, wishlistId: item.wishlistId },
    )

    return { success: true }
  })

export const deactivateWishlist = createServerFn({ method: 'POST' })
  .validator((data: unknown) => z.object({ wishlistId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('support_agent')

    await db
      .update(wishlists)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(wishlists.id, data.wishlistId))

    await logAdminAction(
      userId,
      'deactivate_wishlist',
      'wishlist',
      data.wishlistId,
    )

    return { success: true }
  })

export const getWishlistStats = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')

    const [stats] = await db
      .select({
        total: count(),
        active: sql<number>`count(*) filter (where ${wishlists.isActive} = true)`,
      })
      .from(wishlists)

    const [itemStats] = await db
      .select({
        total: count(),
        fulfilled: sql<number>`count(*) filter (where ${wishlistItems.isFulfilled} = true)`,
      })
      .from(wishlistItems)

    return {
      totalWishlists: Number(stats?.total ?? 0),
      activeWishlists: Number(stats?.active ?? 0),
      totalItems: Number(itemStats?.total ?? 0),
      fulfilledItems: Number(itemStats?.fulfilled ?? 0),
    }
  },
)
