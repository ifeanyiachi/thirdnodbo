import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, desc, count, and, or, ilike, sql } from 'drizzle-orm'
import { requireAdmin } from './admin-session'
import { forRole } from './personal-data'
import { byId, checked, countryCode, currencyCode, filter, optionalMoney, optionalText, page, search, text } from './input'
import { db } from './db'
import {
  giftCardProviders,
  giftCardProviderCountries,
  giftCardProducts,
  giftCardTransactions,
  users,
} from './db/schema'
import { changes, insertAdminLog, logAdminAction } from './admin-log'
import { withTransaction } from './db/transaction'
import { escapeLike, isEnumValue } from './utils'

// ── Providers ──

export const getAdminProviders = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')

    const rows = await db
      .select({
        id: giftCardProviders.id,
        name: giftCardProviders.name,
        apiBaseUrl: giftCardProviders.apiBaseUrl,
        status: giftCardProviders.status,
        lastHealthCheck: giftCardProviders.lastHealthCheck,
        totalTransactions: giftCardProviders.totalTransactions,
        notes: giftCardProviders.notes,
        createdAt: giftCardProviders.createdAt,
        productCount:
          sql<number>`(select count(*) from gift_card_products where provider_id = ${giftCardProviders.id})`.as(
            'product_count',
          ),
        countryCount:
          sql<number>`(select count(*) from gift_card_provider_countries where provider_id = ${giftCardProviders.id})`.as(
            'country_count',
          ),
      })
      .from(giftCardProviders)
      .orderBy(giftCardProviders.name)

    return rows
  },
)

export const getAdminProviderDetail = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ providerId: z.uuid() })))
  .handler(async ({ data }) => {
    await requireAdmin('support_agent')

    const [provider] = await db
      .select({
        id: giftCardProviders.id,
        name: giftCardProviders.name,
        apiBaseUrl: giftCardProviders.apiBaseUrl,
        status: giftCardProviders.status,
        lastHealthCheck: giftCardProviders.lastHealthCheck,
        totalTransactions: giftCardProviders.totalTransactions,
        notes: giftCardProviders.notes,
        createdAt: giftCardProviders.createdAt,
        updatedAt: giftCardProviders.updatedAt,
      })
      .from(giftCardProviders)
      .where(eq(giftCardProviders.id, data.providerId))
      .limit(1)

    if (!provider) throw new Error('Provider not found')

    const countries = await db
      .select({
        id: giftCardProviderCountries.id,
        countryCode: giftCardProviderCountries.countryCode,
        currencyCode: giftCardProviderCountries.currencyCode,
        isActive: giftCardProviderCountries.isActive,
      })
      .from(giftCardProviderCountries)
      .where(eq(giftCardProviderCountries.providerId, data.providerId))
      .orderBy(giftCardProviderCountries.countryCode)

    return { provider, countries }
  })

export const upsertAdminProvider = createServerFn({ method: 'POST' })
  .validator(checked(z.object({
      id: z.uuid().optional(),
      name: text(255),
      apiBaseUrl: z.union([z.url({ protocol: /^https$/ }), z.literal('')]).optional(),
      apiKey: optionalText(500),
      status: optionalText(20),
      notes: optionalText(5000),
    })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin', { recentCode: true })

    const base = {
      name: data.name,
      apiBaseUrl: data.apiBaseUrl || null,
      status: data.status ?? 'active',
      notes: data.notes || null,
      updatedAt: new Date(),
      ...(data.apiKey ? { apiKeyEncrypted: data.apiKey } : {}),
    }

    return withTransaction(async (tx) => {
      if (data.id) {
        const [before] = await tx.select().from(giftCardProviders).where(eq(giftCardProviders.id, data.id)).limit(1)
        await tx.update(giftCardProviders).set(base).where(eq(giftCardProviders.id, data.id))
        await insertAdminLog(tx, userId, 'update_gift_card_provider', 'gift_card_provider', data.id, {
          name: data.name,
          ...changes(before, base),
        })
        return { id: data.id }
      }

      const [provider] = await tx.insert(giftCardProviders).values(base).returning({ id: giftCardProviders.id })
      await insertAdminLog(tx, userId, 'create_gift_card_provider', 'gift_card_provider', provider.id, { name: data.name })
      return { id: provider.id }
    })
  })

export const deleteAdminProvider = createServerFn({ method: 'POST' })
  .validator(checked(byId))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const [txCount] = await db
      .select({ value: count() })
      .from(giftCardTransactions)
      .where(eq(giftCardTransactions.providerId, data.id))

    if ((txCount?.value ?? 0) > 0) {
      throw new Error(
        'Cannot delete provider with existing transactions. Deactivate instead.',
      )
    }

    await db
      .delete(giftCardProviders)
      .where(eq(giftCardProviders.id, data.id))

    await logAdminAction(userId, 'delete_gift_card_provider', 'gift_card_provider', data.id)
    return { success: true }
  })

// ── Provider Countries ──

export const upsertProviderCountry = createServerFn({ method: 'POST' })
  .validator(checked(z.object({
      id: z.uuid().optional(),
      providerId: z.uuid(),
      countryCode,
      currencyCode,
      isActive: z.boolean().optional(),
    })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    if (data.id) {
      await db
        .update(giftCardProviderCountries)
        .set({
          countryCode: data.countryCode,
          currencyCode: data.currencyCode,
          isActive: data.isActive ?? true,
        })
        .where(eq(giftCardProviderCountries.id, data.id))
      await logAdminAction(userId, 'update_provider_country', 'gift_card_provider_country', data.id)
      return { id: data.id }
    }

    const [row] = await db
      .insert(giftCardProviderCountries)
      .values({
        providerId: data.providerId,
        countryCode: data.countryCode,
        currencyCode: data.currencyCode,
        isActive: data.isActive ?? true,
      })
      .returning({ id: giftCardProviderCountries.id })

    await logAdminAction(userId, 'create_provider_country', 'gift_card_provider_country', row.id)
    return { id: row.id }
  })

export const deleteProviderCountry = createServerFn({ method: 'POST' })
  .validator(checked(byId))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    await db
      .delete(giftCardProviderCountries)
      .where(eq(giftCardProviderCountries.id, data.id))

    await logAdminAction(userId, 'delete_provider_country', 'gift_card_provider_country', data.id)
    return { success: true }
  })

// ── Products ──

export const getAdminGiftCardProducts = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ page, search, providerId: filter, visibility: filter })))
  .handler(async ({ data }) => {
    await requireAdmin('support_agent')

    const page = data.page ?? 1
    const limit = 25
    const offset = (page - 1) * limit

    const conditions = []
    if (data.providerId) {
      conditions.push(eq(giftCardProducts.providerId, data.providerId))
    }
    if (data.visibility === 'visible') {
      conditions.push(eq(giftCardProducts.isVisible, true))
    } else if (data.visibility === 'hidden') {
      conditions.push(eq(giftCardProducts.isVisible, false))
    }
    if (data.search?.trim()) {
      const term = `%${escapeLike(data.search.trim())}%`
      conditions.push(
        or(
          ilike(giftCardProducts.name, term),
          ilike(giftCardProducts.displayName, term),
          ilike(giftCardProducts.category, term),
          ilike(giftCardProducts.externalProductId, term),
        ),
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [rows, [totalRow]] = await Promise.all([
      db
        .select({
          id: giftCardProducts.id,
          providerId: giftCardProducts.providerId,
          providerName: giftCardProviders.name,
          externalProductId: giftCardProducts.externalProductId,
          name: giftCardProducts.name,
          displayName: giftCardProducts.displayName,
          imageUrl: giftCardProducts.imageUrl,
          category: giftCardProducts.category,
          countryCode: giftCardProducts.countryCode,
          currencyCode: giftCardProducts.currencyCode,
          minValue: giftCardProducts.minValue,
          maxValue: giftCardProducts.maxValue,
          fixedValues:
            sql<number[] | null>`${giftCardProducts.fixedValues}`.as(
              'fixed_values',
            ),
          isVisible: giftCardProducts.isVisible,
          isFeatured: giftCardProducts.isFeatured,
          displayOrder: giftCardProducts.displayOrder,
          lastSyncedAt: giftCardProducts.lastSyncedAt,
          createdAt: giftCardProducts.createdAt,
        })
        .from(giftCardProducts)
        .leftJoin(
          giftCardProviders,
          eq(giftCardProducts.providerId, giftCardProviders.id),
        )
        .where(where)
        .orderBy(giftCardProducts.displayOrder, giftCardProducts.name)
        .limit(limit)
        .offset(offset),
      db
        .select({ value: count() })
        .from(giftCardProducts)
        .where(where),
    ])

    return {
      products: rows,
      total: totalRow?.value ?? 0,
      page,
      totalPages: Math.ceil((totalRow?.value ?? 0) / limit),
    }
  })

export const upsertAdminGiftCardProduct = createServerFn({ method: 'POST' })
  .validator(checked(z.object({
      id: z.uuid().optional(),
      providerId: z.uuid(),
      externalProductId: text(255),
      name: text(255),
      displayName: optionalText(255),
      description: optionalText(5000),
      displayDescription: optionalText(5000),
      imageUrl: optionalText(500),
      category: optionalText(100),
      countryCode,
      currencyCode,
      minValue: optionalMoney,
      maxValue: optionalMoney,
      fixedValues: z.array(z.number().positive().max(99_999_999)).max(100).optional(),
      isVisible: z.boolean().optional(),
      isFeatured: z.boolean().optional(),
      displayOrder: z.number().int().min(0).max(1_000_000).optional(),
    })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const base = {
      providerId: data.providerId,
      externalProductId: data.externalProductId,
      name: data.name,
      displayName: data.displayName || null,
      description: data.description || null,
      displayDescription: data.displayDescription || null,
      imageUrl: data.imageUrl || null,
      category: data.category || null,
      countryCode: data.countryCode,
      currencyCode: data.currencyCode,
      minValue: data.minValue || null,
      maxValue: data.maxValue || null,
      fixedValues: data.fixedValues ?? null,
      isVisible: data.isVisible ?? true,
      isFeatured: data.isFeatured ?? false,
      displayOrder: data.displayOrder ?? 0,
      updatedAt: new Date(),
    }

    if (data.id) {
      const [before] = await db.select().from(giftCardProducts).where(eq(giftCardProducts.id, data.id)).limit(1)
      await db
        .update(giftCardProducts)
        .set(base)
        .where(eq(giftCardProducts.id, data.id))
      await logAdminAction(userId, 'update_gift_card_product', 'gift_card_product', data.id, {
        name: data.name,
        ...changes(before, base),
      })
      return { id: data.id }
    }

    const [product] = await db
      .insert(giftCardProducts)
      .values(base)
      .returning({ id: giftCardProducts.id })

    await logAdminAction(userId, 'create_gift_card_product', 'gift_card_product', product.id)
    return { id: product.id }
  })

export const deleteAdminGiftCardProduct = createServerFn({ method: 'POST' })
  .validator(checked(byId))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const [txCount] = await db
      .select({ value: count() })
      .from(giftCardTransactions)
      .where(eq(giftCardTransactions.giftCardProductId, data.id))

    if ((txCount?.value ?? 0) > 0) {
      throw new Error(
        'Cannot delete product with existing transactions. Hide it instead.',
      )
    }

    await db
      .delete(giftCardProducts)
      .where(eq(giftCardProducts.id, data.id))

    await logAdminAction(userId, 'delete_gift_card_product', 'gift_card_product', data.id)
    return { success: true }
  })

export const toggleGiftCardProductVisibility = createServerFn({
  method: 'POST',
})
  .validator(checked(byId.extend({ isVisible: z.boolean() })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    await db
      .update(giftCardProducts)
      .set({ isVisible: data.isVisible, updatedAt: new Date() })
      .where(eq(giftCardProducts.id, data.id))

    await logAdminAction(userId, 'toggle_gift_card_visibility', 'gift_card_product', data.id, { isVisible: data.isVisible })
    return { success: true }
  })

export const toggleGiftCardProductFeatured = createServerFn({
  method: 'POST',
})
  .validator(checked(byId.extend({ isFeatured: z.boolean() })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    await db
      .update(giftCardProducts)
      .set({ isFeatured: data.isFeatured, updatedAt: new Date() })
      .where(eq(giftCardProducts.id, data.id))

    await logAdminAction(userId, 'toggle_gift_card_featured', 'gift_card_product', data.id, { isFeatured: data.isFeatured })
    return { success: true }
  })

// ── Transactions ──

export const getAdminGiftCardTransactions = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ page, status: filter, providerId: filter, search })))
  .handler(async ({ data }) => {
    const { role } = await requireAdmin('support_agent')

    const page = data.page ?? 1
    const limit = 25
    const offset = (page - 1) * limit

    const conditions = []
    if (data.status && isEnumValue(giftCardTransactions.status.enumValues, data.status)) {
      conditions.push(eq(giftCardTransactions.status, data.status))
    }
    if (data.providerId) {
      conditions.push(eq(giftCardTransactions.providerId, data.providerId))
    }
    if (data.search?.trim()) {
      const term = `%${escapeLike(data.search.trim())}%`
      conditions.push(
        or(
          ilike(users.name, term),
          ilike(users.email, term),
          ilike(giftCardTransactions.externalTxId, term),
        ),
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [rows, [totalRow]] = await Promise.all([
      db
        .select({
          id: giftCardTransactions.id,
          buyerId: giftCardTransactions.buyerId,
          buyerName: users.name,
          buyerEmail: users.email,
          giftCardProductId: giftCardTransactions.giftCardProductId,
          productName: giftCardProducts.name,
          providerName: giftCardProviders.name,
          externalTxId: giftCardTransactions.externalTxId,
          value: giftCardTransactions.value,
          currencyCode: giftCardTransactions.currencyCode,
          commissionAmount: giftCardTransactions.commissionAmount,
          commissionRate: giftCardTransactions.commissionRate,
          status: giftCardTransactions.status,
          errorMessage: giftCardTransactions.errorMessage,
          deliveredAt: giftCardTransactions.deliveredAt,
          createdAt: giftCardTransactions.createdAt,
        })
        .from(giftCardTransactions)
        .leftJoin(users, eq(giftCardTransactions.buyerId, users.id))
        .leftJoin(
          giftCardProducts,
          eq(giftCardTransactions.giftCardProductId, giftCardProducts.id),
        )
        .leftJoin(
          giftCardProviders,
          eq(giftCardTransactions.providerId, giftCardProviders.id),
        )
        .where(where)
        .orderBy(desc(giftCardTransactions.createdAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ value: count() })
        .from(giftCardTransactions)
        .leftJoin(users, eq(giftCardTransactions.buyerId, users.id))
        .where(where),
    ])

    return forRole(role, {
      transactions: rows,
      total: totalRow?.value ?? 0,
      page,
      totalPages: Math.ceil((totalRow?.value ?? 0) / limit),
    })
  })
