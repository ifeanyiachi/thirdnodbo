import { createServerFn } from '@tanstack/react-start'
import { count, eq, and, isNull, gte, inArray, desc } from 'drizzle-orm'
import { requireAdmin } from './auth.functions'
import { db } from './db'
import {
  users,
  nods,
  flagReports,
  giftCardTransactions,
  orders,
  physicalDeliveryOrders,
} from './db/schema'

export const getAdminDashboardStats = createServerFn({
  method: 'GET',
}).handler(async () => {
  await requireAdmin('support_agent')

  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfWeek = new Date(startOfToday)
  startOfWeek.setDate(startOfToday.getDate() - startOfToday.getDay())
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  const [
    [totalUsersRow],
    [todayUsersRow],
    [weekUsersRow],
    [monthUsersRow],
    [publishedNodsRow],
    [pendingNodsRow],
    [flaggedNodsRow],
    [giftCardTxRow],
    [ordersRow],
    [physicalRow],
  ] = await Promise.all([
    db.select({ value: count() }).from(users).where(isNull(users.deletedAt)),
    db.select({ value: count() }).from(users).where(and(isNull(users.deletedAt), gte(users.createdAt, startOfToday))),
    db.select({ value: count() }).from(users).where(and(isNull(users.deletedAt), gte(users.createdAt, startOfWeek))),
    db.select({ value: count() }).from(users).where(and(isNull(users.deletedAt), gte(users.createdAt, startOfMonth))),
    db.select({ value: count() }).from(nods).where(and(eq(nods.status, 'published'), isNull(nods.deletedAt))),
    db.select({ value: count() }).from(nods).where(and(inArray(nods.status, ['draft', 'pending_checkout']), isNull(nods.deletedAt))),
    db.select({ value: count() }).from(flagReports).where(eq(flagReports.status, 'pending')),
    db.select({ value: count() }).from(giftCardTransactions),
    db.select({ value: count() }).from(orders),
    db.select({ value: count() }).from(physicalDeliveryOrders),
  ])

  return {
    totalUsers: totalUsersRow?.value ?? 0,
    todayUsers: todayUsersRow?.value ?? 0,
    weekUsers: weekUsersRow?.value ?? 0,
    monthUsers: monthUsersRow?.value ?? 0,
    publishedNods: publishedNodsRow?.value ?? 0,
    pendingNods: pendingNodsRow?.value ?? 0,
    flaggedNods: flaggedNodsRow?.value ?? 0,
    giftCardTransactions: giftCardTxRow?.value ?? 0,
    shopOrders: ordersRow?.value ?? 0,
    physicalDeliveries: physicalRow?.value ?? 0,
  }
})

export const getAdminActivityFeed = createServerFn({
  method: 'GET',
}).handler(async () => {
  await requireAdmin('support_agent')

  const [recentUsers, recentNods] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, createdAt: users.createdAt })
      .from(users)
      .where(isNull(users.deletedAt))
      .orderBy(desc(users.createdAt))
      .limit(15),
    db
      .select({ id: nods.id, summary: nods.summary, publishedAt: nods.publishedAt })
      .from(nods)
      .where(and(eq(nods.status, 'published'), isNull(nods.deletedAt)))
      .orderBy(desc(nods.publishedAt))
      .limit(15),
  ])

  type FeedItem = {
    id: string
    type: 'signup' | 'nod_published'
    title: string
    time: Date | null
  }

  const feed: FeedItem[] = [
    ...recentUsers.map((u) => ({
      id: `user-${u.id}`,
      type: 'signup' as const,
      title: `${u.name} signed up`,
      time: u.createdAt,
    })),
    ...recentNods.map((n) => ({
      id: `nod-${n.id}`,
      type: 'nod_published' as const,
      title: `Nod published${n.summary ? `: "${n.summary.slice(0, 55)}"` : ''}`,
      time: n.publishedAt,
    })),
  ]

  feed.sort((a, b) => (b.time?.getTime() ?? 0) - (a.time?.getTime() ?? 0))
  return feed.slice(0, 25)
})
