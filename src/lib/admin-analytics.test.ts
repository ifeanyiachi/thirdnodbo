import { beforeAll, expect, it } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { getNodActivityData, getRevenueData, getUserGrowthData } from './admin-analytics.functions'
import { nods, orders, payments } from './db/schema'

const DAY = 86_400_000
const midnight = (at: Date) => `${at.toISOString().slice(0, 10)}T00:00:00.000Z`

beforeAll(async () => {
  await createTables()
  const user = await createUser({ adminRole: 'support_agent' })
  await signInAs(user.email)
  const yesterday = new Date(Date.now() - DAY)
  await testDb.insert(nods).values([
    { senderId: user.id, messageBody: 'a', status: 'published', createdAt: yesterday, publishedAt: new Date() },
    { senderId: user.id, messageBody: 'b', status: 'draft', createdAt: new Date() },
  ])
  const [order] = await testDb
    .insert(orders)
    .values({ userId: user.id, orderNumber: 'A-1', subtotal: '1500', total: '1500', currencyCode: 'NGN' })
    .returning()
  await testDb.insert(payments).values({
    orderId: order.id, userId: user.id, provider: 'bachs', amount: '1500.50', currencyCode: 'NGN', status: 'completed', paidAt: new Date(),
  })
})

// The page crashed as soon as there was anything to show.
it('charts work when there is data', async () => {
  const today = midnight(new Date())
  expect(await getUserGrowthData({ data: { period: 'daily' } })).toEqual([{ date: today, count: 1 }])
  expect(await getNodActivityData({ data: { period: 'daily' } })).toEqual([
    { date: midnight(new Date(Date.now() - DAY)), created: 1, published: 0 },
    { date: today, created: 1, published: 1 },
  ])
  expect(await getRevenueData({ data: { period: 'daily' } })).toEqual([{ date: today, revenue: 1500.5, orders: 1 }])
})

it.each(['weekly', 'monthly'] as const)('charts group by %s', async (period) => {
  for (const load of [getUserGrowthData, getNodActivityData, getRevenueData]) {
    const rows = await load({ data: { period } })
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) expect(row.date).toMatch(/^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/)
  }
})
