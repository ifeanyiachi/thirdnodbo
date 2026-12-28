import { createServerFn } from '@tanstack/react-start'
import { Pool } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-serverless'
import { eq, and, isNull, inArray, asc, desc, sql, gt, isNotNull, between } from 'drizzle-orm'
import { z } from 'zod/v4'
import { requireAdmin } from './admin-session'
import { changes, insertAdminLog, logAdminAction } from './admin-log'
import { db } from './db'
import { withTransaction } from './db/transaction'
import { env } from './env'
import {
  products,
  productImages,
  productCategories,
  productCategoryAssignments,
  platformSettings,
  storeCreditWallets,
  storeCreditTransactions,
  giftLinks,
  users,
} from './db/schema'

function creditCents(value: string) {
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))
}

function formatCreditCents(value: bigint) {
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`
}

async function getCreditsCategory() {
  const [cat] = await db
    .select({ id: productCategories.id })
    .from(productCategories)
    .where(
      and(
        eq(productCategories.isSystemCategory, true),
        eq(productCategories.name, 'Credits'),
      ),
    )
    .limit(1)
  return cat
}

export const getStoreCreditProducts = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')
    const rows = await db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        basePrice: products.basePrice,
        isCustomAmount: products.isCustomAmount,
        customAmountMax: products.customAmountMax,
        status: products.status,
        stockQuantity: products.stockQuantity,
        displayOrder: products.displayOrder,
        createdAt: products.createdAt,
      })
      .from(products)
      .where(
        and(
          eq(products.productType, 'store_credit'),
          isNull(products.deletedAt),
        ),
      )
      .orderBy(asc(products.displayOrder), desc(products.createdAt))

    const ids = rows.map((r) => r.id)
    if (ids.length === 0) return []

    const images = await db
      .select({
        productId: productImages.productId,
        imageUrl: productImages.imageUrl,
      })
      .from(productImages)
      .where(
        and(
          inArray(productImages.productId, ids),
          eq(productImages.isPrimary, true),
        ),
      )

    const imageMap = new Map(images.map((i) => [i.productId, i.imageUrl]))
    return rows.map((r) => ({
      ...r,
      primaryImageUrl: imageMap.get(r.id) ?? null,
    }))
  },
)

const createProductSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  basePrice: z.string(),
  isCustomAmount: z.boolean().optional(),
  customAmountMax: z.string().optional(),
  imageUrl: z.string().optional(),
  displayOrder: z.number().int().min(0).optional(),
})

export const createStoreCreditProduct = createServerFn({ method: 'POST' })
  .validator((input: unknown) => createProductSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const slug =
      data.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') +
      '-' +
      Date.now().toString(36)

    const [product] = await db
      .insert(products)
      .values({
        name: data.name,
        description: data.description,
        slug,
        sku: `SC-${Date.now().toString(36).toUpperCase()}`,
        productType: 'store_credit',
        basePrice: data.basePrice,
        isCustomAmount: data.isCustomAmount ?? false,
        customAmountMax: data.customAmountMax,
        status: 'active',
        stockQuantity: 999999,
        displayOrder: data.displayOrder ?? 0,
      })
      .returning({
        id: products.id,
        name: products.name,
        slug: products.slug,
        basePrice: products.basePrice,
        isCustomAmount: products.isCustomAmount,
        customAmountMax: products.customAmountMax,
        status: products.status,
        displayOrder: products.displayOrder,
        createdAt: products.createdAt,
      })

    const creditsCat = await getCreditsCategory()
    if (creditsCat) {
      await db.insert(productCategoryAssignments).values({
        productId: product!.id,
        categoryId: creditsCat.id,
      })
    }

    if (data.imageUrl) {
      await db.insert(productImages).values({
        productId: product!.id,
        imageUrl: data.imageUrl,
        isPrimary: true,
        displayOrder: 0,
      })
    }

    await logAdminAction(
      userId,
      'create_store_credit_product',
      'product',
      product!.id,
    )

    return product!
  })

const updateProductSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(255).optional(),
  description: z.string().optional(),
  basePrice: z.string().optional(),
  isCustomAmount: z.boolean().optional(),
  customAmountMax: z.string().nullable().optional(),
  status: z.enum(['active', 'draft', 'archived']).optional(),
  displayOrder: z.number().int().min(0).optional(),
})

export const updateStoreCreditProduct = createServerFn({ method: 'POST' })
  .validator((input: unknown) => updateProductSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')
    const { id, ...fields } = data

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (fields.name !== undefined) updates.name = fields.name
    if (fields.description !== undefined) updates.description = fields.description
    if (fields.basePrice !== undefined) updates.basePrice = fields.basePrice
    if (fields.isCustomAmount !== undefined)
      updates.isCustomAmount = fields.isCustomAmount
    if (fields.customAmountMax !== undefined)
      updates.customAmountMax = fields.customAmountMax
    if (fields.status !== undefined) updates.status = fields.status
    if (fields.displayOrder !== undefined)
      updates.displayOrder = fields.displayOrder

    const [before] = await db.select().from(products).where(eq(products.id, id)).limit(1)
    const [updated] = await db
      .update(products)
      .set(updates)
      .where(
        and(
          eq(products.id, id),
          eq(products.productType, 'store_credit'),
          isNull(products.deletedAt),
        ),
      )
      .returning({ id: products.id })

    if (!updated) throw new Error('Store credit product not found')

    await logAdminAction(userId, 'update_store_credit_product', 'product', id, changes(before, updates))

    return updated
  })

export const deleteStoreCreditProduct = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.uuid().parse(input))
  .handler(async ({ data: id }) => {
    const { userId } = await requireAdmin('admin')
    const [deleted] = await db
      .update(products)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(products.id, id),
          eq(products.productType, 'store_credit'),
          isNull(products.deletedAt),
        ),
      )
      .returning({ id: products.id })

    if (!deleted) throw new Error('Store credit product not found')

    await logAdminAction(userId, 'delete_store_credit_product', 'product', id)

    return { success: true }
  })

export const getStoreCreditSettings = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')
    const rows = await db
      .select({ key: platformSettings.key, value: platformSettings.value })
      .from(platformSettings)
      .where(
        eq(platformSettings.key, 'store_credit_max_balance'),
      )

    const [expiryRow] = await db
      .select({ key: platformSettings.key, value: platformSettings.value })
      .from(platformSettings)
      .where(eq(platformSettings.key, 'gift_link_expiry_days'))

    const maxBalanceRow = rows[0]
    const maxBalance =
      (maxBalanceRow?.value as { amount?: number })?.amount ?? 500_000
    const expiryDays =
      (expiryRow?.value as { days?: number })?.days ?? 90

    return { maxBalance, expiryDays }
  },
)

const updateSettingsSchema = z.object({
  maxBalance: z.number().int().min(0).optional(),
  expiryDays: z.number().int().min(1).optional(),
})

export const updateStoreCreditSettings = createServerFn({ method: 'POST' })
  .validator((input: unknown) => updateSettingsSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin', { recentCode: true })

    const updates: { key: string; value: Record<string, string | number> }[] = []
    if (data.maxBalance !== undefined) {
      updates.push({ key: 'store_credit_max_balance', value: { amount: data.maxBalance, currency: 'NGN' } })
    }
    if (data.expiryDays !== undefined) {
      updates.push({ key: 'gift_link_expiry_days', value: { days: data.expiryDays } })
    }

    await withTransaction(async (tx) => {
      const before: Record<string, unknown> = {}
      for (const { key, value } of updates) {
        const [row] = await tx
          .select({ value: platformSettings.value })
          .from(platformSettings)
          .where(eq(platformSettings.key, key))
          .limit(1)
        before[key] = row?.value
        await tx.update(platformSettings).set({ value, updatedAt: new Date() }).where(eq(platformSettings.key, key))
      }
      const after = Object.fromEntries(updates.map(({ key, value }) => [key, value]))
      await insertAdminLog(tx, userId, 'update_store_credit_settings', 'platform_settings', null, changes(before, after))
    })

    return { success: true }
  })

const grantCreditSchema = z.object({
  userId: z.uuid(),
  requestId: z.uuid(),
  amount: z.string().regex(/^\d+(?:\.\d{1,2})?$/, 'Enter a valid amount with up to two decimal places')
    .refine((amount) => creditCents(amount) > 0n, 'Amount must be greater than zero'),
  reason: z.string().trim().min(1).max(500),
})

export const adminGrantCredit = createServerFn({ method: 'POST' })
  .validator((input: unknown) => grantCreditSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId: adminId } = await requireAdmin('admin', { recentCode: true })
    const pool = new Pool({ connectionString: env.DATABASE_URL })

    try {
      const transactionalDb = drizzle(pool)
      return await transactionalDb.transaction(async (tx) => {
        const [target] = await tx
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.id, data.userId), isNull(users.deletedAt)))
          .limit(1)
        if (!target) throw new Error('User not found')

        const [setting] = await tx
          .select({ value: platformSettings.value })
          .from(platformSettings)
          .where(eq(platformSettings.key, 'store_credit_max_balance'))
          .limit(1)
        const maxBalance = (setting?.value as { amount?: number } | undefined)?.amount ?? 500_000

        await tx.insert(storeCreditWallets)
          .values({ userId: data.userId })
          .onConflictDoNothing()

        const [wallet] = await tx
          .select({ id: storeCreditWallets.id, balance: storeCreditWallets.balance })
          .from(storeCreditWallets)
          .where(eq(storeCreditWallets.userId, data.userId))
          .for('update')
          .limit(1)
        if (!wallet) throw new Error('Could not load the user wallet')

        const [existing] = await tx
          .select({ id: storeCreditTransactions.id })
          .from(storeCreditTransactions)
          .where(and(
            eq(storeCreditTransactions.walletId, wallet.id),
            eq(storeCreditTransactions.referenceType, 'admin_grant'),
            eq(storeCreditTransactions.referenceId, data.requestId),
            eq(storeCreditTransactions.type, 'admin_adjustment'),
          ))
          .limit(1)
        if (existing) return { balance: wallet.balance, transactionId: existing.id }

        const newBalance = creditCents(wallet.balance) + creditCents(data.amount)
        if (newBalance > creditCents(String(maxBalance))) {
          throw new Error(`Would exceed maximum wallet balance of ₦${maxBalance.toLocaleString()}`)
        }

        const balance = formatCreditCents(newBalance)
        const amount = formatCreditCents(creditCents(data.amount))
        const expiresAt = new Date()
        expiresAt.setFullYear(expiresAt.getFullYear() + 1)

        await tx.update(storeCreditWallets)
          .set({ balance, updatedAt: new Date() })
          .where(eq(storeCreditWallets.id, wallet.id))

        const [transaction] = await tx.insert(storeCreditTransactions)
          .values({
            walletId: wallet.id,
            type: 'admin_adjustment',
            amount,
            balanceAfter: balance,
            referenceType: 'admin_grant',
            referenceId: data.requestId,
            description: data.reason,
            expiresAt,
          })
          .returning({ id: storeCreditTransactions.id })

        await insertAdminLog(tx, adminId, 'grant_store_credit', 'user', data.userId, {
          amount,
          reason: data.reason,
          walletId: wallet.id,
          transactionId: transaction!.id,
        })

        return { balance, transactionId: transaction!.id }
      })
    } finally {
      await pool.end()
    }
  })

const adjustCreditSchema = z.object({
  userId: z.uuid(),
  amount: z.number().refine((n) => n !== 0, 'Amount cannot be zero'),
  reason: z.string().min(1).max(500),
})

export const adminAdjustCredit = createServerFn({ method: 'POST' })
  .validator((input: unknown) => adjustCreditSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId: adminId } = await requireAdmin('admin', { recentCode: true })

    if (data.amount > 0) {
      const maxBalanceRow = await db
        .select({ value: platformSettings.value })
        .from(platformSettings)
        .where(eq(platformSettings.key, 'store_credit_max_balance'))
        .limit(1)
      const maxBalance =
        (maxBalanceRow[0]?.value as { amount?: number })?.amount ?? 500_000

      return await withTransaction(async (tx) => {
        const [wallet] = await tx
          .select()
          .from(storeCreditWallets)
          .where(eq(storeCreditWallets.userId, data.userId))
          .for('update')

        let walletId: string
        let currentBalance: number

        if (!wallet) {
          const [created] = await tx
            .insert(storeCreditWallets)
            .values({ userId: data.userId })
            .returning()
          walletId = created!.id
          currentBalance = 0
        } else {
          walletId = wallet.id
          currentBalance = Number(wallet.balance)
        }

        const newBalance = currentBalance + data.amount
        if (newBalance > maxBalance) {
          throw new Error(
            `Would exceed maximum wallet balance of ₦${maxBalance.toLocaleString()}`,
          )
        }

        await tx
          .update(storeCreditWallets)
          .set({ balance: String(newBalance), updatedAt: new Date() })
          .where(eq(storeCreditWallets.id, walletId))

        const expiresAt = new Date()
        expiresAt.setFullYear(expiresAt.getFullYear() + 1)

        await tx.insert(storeCreditTransactions).values({
          walletId,
          type: 'admin_adjustment',
          amount: String(data.amount),
          balanceAfter: String(newBalance),
          referenceType: 'admin',
          // One per adjustment: references are unique. The audit log says which admin.
          referenceId: crypto.randomUUID(),
          description: data.reason,
          expiresAt,
        })

        await logAdminAction(
          adminId,
          'adjust_credit_grant',
          'wallet',
          walletId,
        )

        return { balance: newBalance }
      })
    } else {
      return await withTransaction(async (tx) => {
        const [wallet] = await tx
          .select()
          .from(storeCreditWallets)
          .where(eq(storeCreditWallets.userId, data.userId))
          .for('update')

        if (!wallet) throw new Error('User has no wallet')

        const currentBalance = Number(wallet.balance)
        const debitAmount = Math.abs(data.amount)
        if (currentBalance < debitAmount) {
          throw new Error(
            `Insufficient balance. Available: ₦${currentBalance.toLocaleString()}`,
          )
        }

        const newBalance = currentBalance - debitAmount

        await tx
          .update(storeCreditWallets)
          .set({ balance: String(newBalance), updatedAt: new Date() })
          .where(eq(storeCreditWallets.id, wallet.id))

        await tx.insert(storeCreditTransactions).values({
          walletId: wallet.id,
          type: 'admin_adjustment',
          amount: String(data.amount),
          balanceAfter: String(newBalance),
          referenceType: 'admin',
          // One per adjustment: references are unique. The audit log says which admin.
          referenceId: crypto.randomUUID(),
          description: data.reason,
        })

        await logAdminAction(
          adminId,
          'adjust_credit_debit',
          'wallet',
          wallet.id,
        )

        return { balance: newBalance }
      })
    }
  })

export const getAdminUserWallet = createServerFn({ method: 'GET' })
  .validator((input: unknown) => z.uuid().parse(input))
  .handler(async ({ data: userId }) => {
    await requireAdmin('support_agent')
    const [wallet] = await db
      .select()
      .from(storeCreditWallets)
      .where(eq(storeCreditWallets.userId, userId))
      .limit(1)
    return wallet ?? null
  })

export const getAdminUserTransactions = createServerFn({ method: 'GET' })
  .validator(
    (input: unknown) =>
      z
        .object({
          userId: z.uuid(),
          page: z.number().int().min(1).optional(),
        })
        .parse(input),
  )
  .handler(async ({ data }) => {
    await requireAdmin('support_agent')
    const page = data.page ?? 1
    const pageSize = 20
    const offset = (page - 1) * pageSize

    const [wallet] = await db
      .select({ id: storeCreditWallets.id })
      .from(storeCreditWallets)
      .where(eq(storeCreditWallets.userId, data.userId))
      .limit(1)

    if (!wallet) return { transactions: [], total: 0, page, pageSize }

    const [countResult] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(storeCreditTransactions)
      .where(eq(storeCreditTransactions.walletId, wallet.id))

    const transactions = await db
      .select()
      .from(storeCreditTransactions)
      .where(eq(storeCreditTransactions.walletId, wallet.id))
      .orderBy(desc(storeCreditTransactions.createdAt))
      .limit(pageSize)
      .offset(offset)

    return {
      transactions,
      total: countResult?.count ?? 0,
      page,
      pageSize,
    }
  })

export const getStoreCreditOverview = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')

    const [walletStats] = await db
      .select({
        totalWallets: sql<number>`count(*)::int`,
        totalBalance: sql<string>`coalesce(sum(${storeCreditWallets.balance}), 0)`,
      })
      .from(storeCreditWallets)

    const [pendingLinks] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(giftLinks)
      .where(eq(giftLinks.status, 'pending'))

    return {
      totalWallets: walletStats?.totalWallets ?? 0,
      totalBalance: walletStats?.totalBalance ?? '0',
      pendingGiftLinks: pendingLinks?.count ?? 0,
    }
  },
)

export const getStoreCreditExpiryReport = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')

    const now = new Date()
    const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
    const sixtyDays = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000)
    const ninetyDays = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000)
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

    const [creditsExpiring30d] = await db
      .select({
        count: sql<number>`count(*)::int`,
        total: sql<string>`coalesce(sum(${storeCreditTransactions.amount}), 0)`,
      })
      .from(storeCreditTransactions)
      .where(
        and(
          gt(storeCreditTransactions.amount, '0'),
          isNotNull(storeCreditTransactions.expiresAt),
          between(storeCreditTransactions.expiresAt, now, thirtyDays),
          sql`${storeCreditTransactions.type} != 'expired'`,
        ),
      )

    const [creditsExpiring60d] = await db
      .select({
        count: sql<number>`count(*)::int`,
        total: sql<string>`coalesce(sum(${storeCreditTransactions.amount}), 0)`,
      })
      .from(storeCreditTransactions)
      .where(
        and(
          gt(storeCreditTransactions.amount, '0'),
          isNotNull(storeCreditTransactions.expiresAt),
          between(storeCreditTransactions.expiresAt, now, sixtyDays),
          sql`${storeCreditTransactions.type} != 'expired'`,
        ),
      )

    const [creditsExpiring90d] = await db
      .select({
        count: sql<number>`count(*)::int`,
        total: sql<string>`coalesce(sum(${storeCreditTransactions.amount}), 0)`,
      })
      .from(storeCreditTransactions)
      .where(
        and(
          gt(storeCreditTransactions.amount, '0'),
          isNotNull(storeCreditTransactions.expiresAt),
          between(storeCreditTransactions.expiresAt, now, ninetyDays),
          sql`${storeCreditTransactions.type} != 'expired'`,
        ),
      )

    const [recentlyExpiredCredits] = await db
      .select({
        count: sql<number>`count(*)::int`,
        total: sql<string>`coalesce(sum(abs(${storeCreditTransactions.amount})), 0)`,
      })
      .from(storeCreditTransactions)
      .where(
        and(
          eq(storeCreditTransactions.type, 'expired'),
          gt(storeCreditTransactions.createdAt, thirtyDaysAgo),
        ),
      )

    const [linksExpiring30d] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(giftLinks)
      .where(
        and(
          eq(giftLinks.status, 'pending'),
          between(giftLinks.expiresAt, now, thirtyDays),
        ),
      )

    const [recentlyExpiredLinks] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(giftLinks)
      .where(
        and(
          eq(giftLinks.status, 'expired'),
          gt(giftLinks.expiresAt, thirtyDaysAgo),
        ),
      )

    const upcomingExpirations = await db
      .select({
        txId: storeCreditTransactions.id,
        amount: storeCreditTransactions.amount,
        expiresAt: storeCreditTransactions.expiresAt,
        walletId: storeCreditTransactions.walletId,
        userName: users.name,
        userEmail: users.email,
      })
      .from(storeCreditTransactions)
      .innerJoin(
        storeCreditWallets,
        eq(storeCreditTransactions.walletId, storeCreditWallets.id),
      )
      .innerJoin(users, eq(storeCreditWallets.userId, users.id))
      .where(
        and(
          gt(storeCreditTransactions.amount, '0'),
          isNotNull(storeCreditTransactions.expiresAt),
          between(storeCreditTransactions.expiresAt, now, ninetyDays),
          sql`${storeCreditTransactions.type} != 'expired'`,
        ),
      )
      .orderBy(asc(storeCreditTransactions.expiresAt))
      .limit(25)

    return {
      credits: {
        expiring30d: { count: creditsExpiring30d?.count ?? 0, total: creditsExpiring30d?.total ?? '0' },
        expiring60d: { count: creditsExpiring60d?.count ?? 0, total: creditsExpiring60d?.total ?? '0' },
        expiring90d: { count: creditsExpiring90d?.count ?? 0, total: creditsExpiring90d?.total ?? '0' },
        recentlyExpired: { count: recentlyExpiredCredits?.count ?? 0, total: recentlyExpiredCredits?.total ?? '0' },
      },
      giftLinks: {
        expiring30d: linksExpiring30d?.count ?? 0,
        recentlyExpired: recentlyExpiredLinks?.count ?? 0,
      },
      upcomingExpirations,
    }
  },
)
