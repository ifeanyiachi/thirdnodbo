import { createServerFn } from '@tanstack/react-start'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { count, eq, and, isNull, gte, lte, sql, desc, type SQL } from 'drizzle-orm'
import { requireAdmin } from './admin-session'
import { db } from './db'
import {
  users,
  nodDeliveries,
  nods,
  orders,
  payments,
  searchQueryLogs,
  whatsappOptOuts,
} from './db/schema'

type Period = 'daily' | 'weekly' | 'monthly'

function getDateRange(period: Period): { start: Date; buckets: number } {
  const now = new Date()
  switch (period) {
    case 'daily':
      return {
        start: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29),
        buckets: 30,
      }
    case 'weekly':
      return {
        start: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 83),
        buckets: 12,
      }
    case 'monthly':
      return {
        start: new Date(now.getFullYear() - 1, now.getMonth(), 1),
        buckets: 12,
      }
  }
}

const PERIOD_UNIT = { daily: 'day', weekly: 'week', monthly: 'month' } as const

/** Start of the day, week or month. Uses the column's own decoder: the driver returns dates as text. */
function dateTrunc(period: Period, column: AnyPgColumn) {
  return sql`date_trunc('${sql.raw(PERIOD_UNIT[period])}', ${column})`.mapWith((value: string) =>
    column.mapFromDriverValue(value) as Date,
  )
}

const periodSchema = z.object({
  period: z.enum(['daily', 'weekly', 'monthly']).default('daily'),
})

export const getUserGrowthData = createServerFn({
  method: 'GET',
})
  .validator(periodSchema)
  .handler(async ({ data }) => {
    await requireAdmin('support_agent')
    const { period } = data
    const { start } = getDateRange(period)
    const bucket = dateTrunc(period, users.createdAt)

    const rows = await db
      .select({
        date: bucket.as('bucket'),
        count: count(),
      })
      .from(users)
      .where(and(isNull(users.deletedAt), gte(users.createdAt, start)))
      .groupBy(bucket)
      .orderBy(bucket)

    return rows.map((r) => ({
      date: r.date.toISOString(),
      count: r.count,
    }))
  })

export const getNodActivityData = createServerFn({
  method: 'GET',
})
  .validator(periodSchema)
  .handler(async ({ data }) => {
    await requireAdmin('support_agent')
    const { period } = data
    const { start } = getDateRange(period)
    const bucket = dateTrunc(period, nods.createdAt)

    const [created, published] = await Promise.all([
      db
        .select({
          date: bucket.as('bucket'),
          count: count(),
        })
        .from(nods)
        .where(and(isNull(nods.deletedAt), gte(nods.createdAt, start)))
        .groupBy(bucket)
        .orderBy(bucket),
      db
        .select({
          date: dateTrunc(period, nods.publishedAt).as('bucket'),
          count: count(),
        })
        .from(nods)
        .where(
          and(
            isNull(nods.deletedAt),
            eq(nods.status, 'published'),
            gte(nods.publishedAt, start),
          ),
        )
        .groupBy(sql`bucket`)
        .orderBy(sql`bucket`),
    ])

    const dateMap = new Map<string, { created: number; published: number }>()

    for (const r of created) {
      const key = r.date.toISOString()
      dateMap.set(key, { created: r.count, published: 0 })
    }
    for (const r of published) {
      const key = r.date.toISOString()
      const existing = dateMap.get(key) ?? { created: 0, published: 0 }
      existing.published = r.count
      dateMap.set(key, existing)
    }

    return Array.from(dateMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, values]) => ({ date, ...values }))
  })

export const getRevenueData = createServerFn({
  method: 'GET',
})
  .validator(periodSchema)
  .handler(async ({ data }) => {
    await requireAdmin('support_agent')
    const { period } = data
    const { start } = getDateRange(period)
    const truncExpr = dateTrunc(period, payments.paidAt)

    const rows = await db
      .select({
        date: truncExpr.as('bucket'),
        revenue: sql<string>`coalesce(sum(${payments.amount}::numeric), 0)`.as(
          'revenue',
        ),
        orderCount: count(),
      })
      .from(payments)
      .where(
        and(eq(payments.status, 'completed'), gte(payments.paidAt, start)),
      )
      .groupBy(truncExpr)
      .orderBy(truncExpr)

    return rows.map((r) => ({
      date: r.date.toISOString(),
      revenue: Number(r.revenue),
      orders: r.orderCount,
    }))
  })

export const getTopSearchQueries = createServerFn({
  method: 'GET',
}).handler(async () => {
  await requireAdmin('support_agent')

  const rows = await db
    .select({
      query: searchQueryLogs.query,
      searchCount: count().as('search_count'),
      avgResults:
        sql<string>`coalesce(round(avg(${searchQueryLogs.resultCount})::numeric, 1), 0)`.as(
          'avg_results',
        ),
    })
    .from(searchQueryLogs)
    .groupBy(searchQueryLogs.query)
    .orderBy(desc(sql`search_count`))
    .limit(20)

  return rows.map((r) => ({
    query: r.query,
    count: r.searchCount,
    avgResults: Number(r.avgResults),
  }))
})

export const getGeographicDistribution = createServerFn({
  method: 'GET',
}).handler(async () => {
  await requireAdmin('support_agent')

  const rows = await db
    .select({
      country: sql<string>`coalesce(${users.countryCode}, 'Unknown')`.as(
        'country',
      ),
      userCount: count().as('user_count'),
    })
    .from(users)
    .where(isNull(users.deletedAt))
    .groupBy(sql`country`)
    .orderBy(desc(sql`user_count`))
    .limit(30)

  return rows.map((r) => ({
    country: r.country,
    count: r.userCount,
  }))
})

/**
 * How far nods sent on WhatsApp in the last 30 days got. WhatsApp under-reports delivered and read,
 * so replying YES counts as both. Opens come from the link in our message and are exact.
 */
export const getWhatsAppSummary = createServerFn({
  method: 'GET',
}).handler(async () => {
  await requireAdmin('support_agent')

  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30)
  const d = nodDeliveries
  const countWhere = (condition: SQL) => sql<number>`count(*) filter (where ${condition})`.mapWith(Number)

  const [[nodCounts], [stops]] = await Promise.all([
    db
      .select({
        sent: countWhere(sql`${d.status} in ('sent', 'delivered') or ${d.providerMessageId} is not null or ${d.repliedAt} is not null`),
        delivered: countWhere(sql`${d.deliveredAt} is not null or ${d.repliedAt} is not null`),
        read: countWhere(sql`${d.readAt} is not null or ${d.repliedAt} is not null`),
        repliedYes: countWhere(sql`${d.repliedAt} is not null`),
        opened: countWhere(sql`${d.openedAt} is not null`),
      })
      .from(d)
      // A gift's password goes out as a message of its own, which isn't another nod.
      .where(and(eq(d.channel, 'whatsapp'), isNull(d.giftLinkId), gte(d.createdAt, start))),
    db.select({ value: count() }).from(whatsappOptOuts).where(gte(whatsappOptOuts.createdAt, start)),
  ])

  return { ...nodCounts!, stopped: stops?.value ?? 0 }
})

export const getAnalyticsSummary = createServerFn({
  method: 'GET',
}).handler(async () => {
  await requireAdmin('support_agent')

  const now = new Date()
  const thirtyDaysAgo = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 30,
  )
  const sixtyDaysAgo = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 60,
  )

  const [
    [currentUsers],
    [previousUsers],
    [currentNods],
    [previousNods],
    [currentRevenue],
    [previousRevenue],
    [currentOrders],
    [previousOrders],
  ] = await Promise.all([
    db
      .select({ value: count() })
      .from(users)
      .where(
        and(isNull(users.deletedAt), gte(users.createdAt, thirtyDaysAgo)),
      ),
    db
      .select({ value: count() })
      .from(users)
      .where(
        and(
          isNull(users.deletedAt),
          gte(users.createdAt, sixtyDaysAgo),
          lte(users.createdAt, thirtyDaysAgo),
        ),
      ),
    db
      .select({ value: count() })
      .from(nods)
      .where(
        and(
          isNull(nods.deletedAt),
          eq(nods.status, 'published'),
          gte(nods.publishedAt, thirtyDaysAgo),
        ),
      ),
    db
      .select({ value: count() })
      .from(nods)
      .where(
        and(
          isNull(nods.deletedAt),
          eq(nods.status, 'published'),
          gte(nods.publishedAt, sixtyDaysAgo),
          lte(nods.publishedAt, thirtyDaysAgo),
        ),
      ),
    db
      .select({
        value:
          sql<string>`coalesce(sum(${payments.amount}::numeric), 0)`.as('rev'),
      })
      .from(payments)
      .where(
        and(
          eq(payments.status, 'completed'),
          gte(payments.paidAt, thirtyDaysAgo),
        ),
      ),
    db
      .select({
        value:
          sql<string>`coalesce(sum(${payments.amount}::numeric), 0)`.as('rev'),
      })
      .from(payments)
      .where(
        and(
          eq(payments.status, 'completed'),
          gte(payments.paidAt, sixtyDaysAgo),
          lte(payments.paidAt, thirtyDaysAgo),
        ),
      ),
    db
      .select({ value: count() })
      .from(orders)
      .where(gte(orders.createdAt, thirtyDaysAgo)),
    db
      .select({ value: count() })
      .from(orders)
      .where(
        and(
          gte(orders.createdAt, sixtyDaysAgo),
          lte(orders.createdAt, thirtyDaysAgo),
        ),
      ),
  ])

  function pctChange(current: number, previous: number): number | null {
    if (previous === 0) return current > 0 ? 100 : null
    return Math.round(((current - previous) / previous) * 100)
  }

  const curUsers = currentUsers?.value ?? 0
  const prevUsers = previousUsers?.value ?? 0
  const curNods = currentNods?.value ?? 0
  const prevNods = previousNods?.value ?? 0
  const curRev = Number(currentRevenue?.value ?? 0)
  const prevRev = Number(previousRevenue?.value ?? 0)
  const curOrders = currentOrders?.value ?? 0
  const prevOrders = previousOrders?.value ?? 0

  return {
    newUsers: { current: curUsers, change: pctChange(curUsers, prevUsers) },
    nodsPublished: {
      current: curNods,
      change: pctChange(curNods, prevNods),
    },
    revenue: { current: curRev, change: pctChange(curRev, prevRev) },
    orders: { current: curOrders, change: pctChange(curOrders, prevOrders) },
  }
})
