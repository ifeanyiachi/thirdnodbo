import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import {
  eq,
  and,
  desc,
  ilike,
  or,
  count,
  sql,
  type SQL,
} from 'drizzle-orm'
import { requireAdmin } from './admin-session'
import { forRole } from './personal-data'
import { byId, checked, filter, offset, optionalDate, optionalMoney, optionalText, search, text } from './input'
import { changes, logAdminAction } from './admin-log'
import { db } from './db'
import { discountCodes, discountUsage, users, orders } from './db/schema'
import { escapeLike, isEnumValue } from './utils'

const PAGE_SIZE = 25

export const getAdminDiscounts = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ search, status: filter, type: filter, offset })))
  .handler(async ({ data: filters }) => {
    await requireAdmin('support_agent')

    const conditions: SQL[] = []

    if (filters.status && filters.status !== 'all') {
      if (filters.status === 'active') {
        conditions.push(eq(discountCodes.isActive, true))
      } else if (filters.status === 'inactive') {
        conditions.push(eq(discountCodes.isActive, false))
      } else if (filters.status === 'expired') {
        conditions.push(sql`${discountCodes.expiresAt} < now()`)
      } else if (filters.status === 'scheduled') {
        conditions.push(sql`${discountCodes.startsAt} > now()`)
      }
    }

    if (filters.type && isEnumValue(discountCodes.discountType.enumValues, filters.type)) {
      conditions.push(eq(discountCodes.discountType, filters.type))
    }

    if (filters.search?.trim()) {
      const term = `%${escapeLike(filters.search.trim())}%`
      conditions.push(
        or(
          ilike(discountCodes.code, term),
          ilike(discountCodes.description, term),
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [rows, [totalRow]] = await Promise.all([
      db
        .select({
          id: discountCodes.id,
          code: discountCodes.code,
          description: discountCodes.description,
          discountType: discountCodes.discountType,
          discountValue: discountCodes.discountValue,
          minOrderAmount: discountCodes.minOrderAmount,
          maxDiscountAmount: discountCodes.maxDiscountAmount,
          usageLimitTotal: discountCodes.usageLimitTotal,
          usageLimitPerUser: discountCodes.usageLimitPerUser,
          usageCount: discountCodes.usageCount,
          isActive: discountCodes.isActive,
          startsAt: discountCodes.startsAt,
          expiresAt: discountCodes.expiresAt,
          createdAt: discountCodes.createdAt,
        })
        .from(discountCodes)
        .where(where)
        .orderBy(desc(discountCodes.createdAt))
        .limit(PAGE_SIZE + 1)
        .offset(filters.offset ?? 0),
      db.select({ value: count() }).from(discountCodes).where(where),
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

export const getAdminDiscountDetail = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ discountId: z.uuid() })))
  .handler(async ({ data }) => {
    const { role } = await requireAdmin('support_agent')

    const [discount] = await db
      .select()
      .from(discountCodes)
      .where(eq(discountCodes.id, data.discountId))
      .limit(1)

    if (!discount) throw new Error('Discount code not found')

    const usage = await db
      .select({
        id: discountUsage.id,
        userId: discountUsage.userId,
        orderId: discountUsage.orderId,
        createdAt: discountUsage.createdAt,
        userName: users.name,
        userEmail: users.email,
        orderNumber: orders.orderNumber,
      })
      .from(discountUsage)
      .leftJoin(users, eq(discountUsage.userId, users.id))
      .leftJoin(orders, eq(discountUsage.orderId, orders.id))
      .where(eq(discountUsage.discountCodeId, data.discountId))
      .orderBy(desc(discountUsage.createdAt))
      .limit(100)

    return forRole(role, { discount, usage })
  })

const discountSchema = z
  .object({
    id: z.uuid().optional(),
    code: text(50),
    description: optionalText(500),
    discountType: z.enum(['percentage', 'fixed_amount']),
    discountValue: z.string().trim().regex(/^\d{1,8}(\.\d{1,2})?$/, 'Enter a valid amount'),
    minOrderAmount: optionalMoney,
    maxDiscountAmount: optionalMoney,
    usageLimitTotal: z.number().int().min(1).max(10_000_000).nullish(),
    usageLimitPerUser: z.number().int().min(1).max(10_000_000).nullish(),
    isActive: z.boolean().optional(),
    startsAt: optionalDate,
    expiresAt: optionalDate,
  })
  .refine((d) => Number(d.discountValue) > 0, { path: ['discountValue'], message: 'Must be more than zero' })
  .refine((d) => d.discountType !== 'percentage' || Number(d.discountValue) <= 100, {
    path: ['discountValue'],
    message: 'A percentage can’t be more than 100',
  })

export const upsertAdminDiscount = createServerFn({ method: 'POST' })
  .validator(checked(discountSchema))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const values = {
      code: data.code.toUpperCase().trim(),
      description: data.description?.trim() || null,
      discountType: data.discountType,
      discountValue: data.discountValue,
      minOrderAmount: data.minOrderAmount || null,
      maxDiscountAmount: data.maxDiscountAmount || null,
      usageLimitTotal: data.usageLimitTotal ?? null,
      usageLimitPerUser: data.usageLimitPerUser ?? 1,
      isActive: data.isActive ?? true,
      startsAt: data.startsAt ? new Date(data.startsAt) : null,
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      updatedAt: new Date(),
    }

    if (data.id) {
      const [before] = await db.select().from(discountCodes).where(eq(discountCodes.id, data.id)).limit(1)
      await db
        .update(discountCodes)
        .set(values)
        .where(eq(discountCodes.id, data.id))
      await logAdminAction(userId, 'update_discount', 'discount_code', data.id, {
        code: values.code,
        ...changes(before, values),
      })
      return { ok: true }
    }

    await db.insert(discountCodes).values(values)
    await logAdminAction(userId, 'create_discount', 'discount_code', data.id, {
      code: values.code,
      discountType: values.discountType,
      discountValue: values.discountValue,
    })
    return { ok: true }
  })

export const deleteAdminDiscount = createServerFn({ method: 'POST' })
  .validator(checked(byId))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const [usageRow] = await db
      .select({ value: count() })
      .from(discountUsage)
      .where(eq(discountUsage.discountCodeId, data.id))

    if ((usageRow?.value ?? 0) > 0) {
      throw new Error(
        'Cannot delete a discount code that has been used. Deactivate it instead.',
      )
    }

    await db.delete(discountCodes).where(eq(discountCodes.id, data.id))
    await logAdminAction(userId, 'delete_discount', 'discount_code', data.id)
    return { ok: true }
  })

export const toggleAdminDiscountActive = createServerFn({ method: 'POST' })
  .validator(checked(byId.extend({ isActive: z.boolean() })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    await db
      .update(discountCodes)
      .set({ isActive: data.isActive, updatedAt: new Date() })
      .where(eq(discountCodes.id, data.id))

    await logAdminAction(userId, 'toggle_discount_active', 'discount_code', data.id, { isActive: data.isActive })
    return { ok: true }
  })
