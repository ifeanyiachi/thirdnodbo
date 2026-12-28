import { eq, sql, type SQL } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { cancelOrder, getAdminOrderDetail, updateOrderItemFulfillment, updateOrderStatus } from './admin-orders.functions'
import { upsertAdminDiscount } from './admin-discounts.functions'
import { adminActionLogs, orderItems, orders } from './db/schema'

type Order = typeof orders.$inferInsert
const fetchMock = vi.fn(async (_url: URL, _init: RequestInit) => Response.json({ status: 'refunded', refund: 'done' }))
let customerId: string
let adminId: string

beforeAll(async () => {
  vi.stubGlobal('fetch', fetchMock)
  await createTables()
  customerId = (await createUser()).id
  const admin = await createUser({ adminRole: 'admin' })
  adminId = admin.id
  await signInAs(admin.email)
})
beforeEach(() => fetchMock.mockClear())

async function makeOrder(status: Order['status'], paymentStatus: Order['paymentStatus'], itemStatus: Order['status'] = 'pending') {
  const [order] = await testDb
    .insert(orders)
    .values({ userId: customerId, orderNumber: crypto.randomUUID().slice(0, 18), subtotal: '1000', total: '1000', currencyCode: 'NGN', status, paymentStatus })
    .returning()
  const [item] = await testDb
    .insert(orderItems)
    .values({ orderId: order.id, itemType: 'physical_nod', quantity: 1, unitPrice: '1000', totalPrice: '1000', fulfillmentStatus: itemStatus })
    .returning()
  return { id: order.id, itemId: item.id }
}
const statusOf = async (id: string) => (await testDb.select().from(orders).where(eq(orders.id, id)))[0].status
const move = (orderId: string, status: string) => updateOrderStatus({ data: { orderId, status } })
const fulfil = (itemId: string, fulfillmentStatus: string) => updateOrderItemFulfillment({ data: { itemId, fulfillmentStatus } })

describe('order status', () => {
  it('does not move past confirmed until the order is paid', async () => {
    const unpaid = await makeOrder('confirmed', 'pending')
    await expect(move(unpaid.id, 'processing')).rejects.toThrow('paid')
    await expect(fulfil(unpaid.itemId, 'shipped')).rejects.toThrow('paid')
    expect((await getAdminOrderDetail({ data: { orderId: unpaid.id } })).allowedTransitions).toEqual([])
    const paid = await makeOrder('confirmed', 'completed')
    await move(paid.id, 'processing')
    await fulfil(paid.itemId, 'shipped')
    expect(await statusOf(paid.id)).toBe('processing')
  })

  it('does not ship until the recipient has added their address', async () => {
    const { id, itemId } = await makeOrder('confirmed', 'completed')
    await testDb.update(orders).set({ awaitingAddress: true }).where(eq(orders.id, id))
    await expect(move(id, 'processing')).rejects.toThrow('address')
    await expect(fulfil(itemId, 'shipped')).rejects.toThrow('address')
    const detail = await getAdminOrderDetail({ data: { orderId: id } })
    expect(detail).toMatchObject({ allowedTransitions: [], canCancel: true, order: { awaitingAddress: true } })

    await testDb.update(orders).set({ awaitingAddress: false }).where(eq(orders.id, id))
    await move(id, 'processing')
    await fulfil(itemId, 'shipped')
  })

  /** Runs `change` after the function has read the row, just before it saves. */
  function changeFirst(change: SQL) {
    const update = testDb.update.bind(testDb)
    vi.spyOn(testDb, 'update').mockImplementationOnce(((table: typeof orders) => {
      // Queries run in the order they are started.
      void testDb.execute(change).then(() => {})
      return update(table)
    }) as typeof testDb.update)
  }

  it('does not overwrite a change made at the same moment', async () => {
    const { id, itemId } = await makeOrder('confirmed', 'completed')
    changeFirst(sql`update orders set status = 'cancelled' where id = ${id}`)
    await expect(move(id, 'processing')).rejects.toThrow('Someone else')
    expect(await statusOf(id)).toBe('cancelled')

    await testDb.update(orders).set({ status: 'confirmed' }).where(eq(orders.id, id))
    changeFirst(sql`update orders set payment_status = 'refunded' where id = ${id}`)
    await expect(move(id, 'processing')).rejects.toThrow('Someone else')

    await testDb.update(orders).set({ paymentStatus: 'completed' }).where(eq(orders.id, id))
    changeFirst(sql`update order_items set fulfillment_status = 'cancelled' where id = ${itemId}`)
    await expect(fulfil(itemId, 'shipped')).rejects.toThrow('Someone else')
  })

  it('cannot be used to cancel, which would skip the money and stock', async () => {
    const { id } = await makeOrder('confirmed', 'completed')
    await expect(move(id, 'cancelled')).rejects.toThrow('Cannot transition')
    expect(await statusOf(id)).toBe('confirmed')
  })

  it('does not ship an item of a cancelled order', async () => {
    const { itemId } = await makeOrder('cancelled', 'completed')
    await expect(fulfil(itemId, 'shipped')).rejects.toThrow('cancelled')
  })
})

describe('cancelling', () => {
  it('asks the main app, and logs what was chosen', async () => {
    const { id } = await makeOrder('confirmed', 'completed')
    expect(await cancelOrder({ data: { orderId: id, refund: 'full', reason: 'Asked' } })).toEqual({ refund: 'done' })
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe('http://localhost:3000/api/admin/orders/cancel')
    expect(init).toMatchObject({ redirect: 'error', headers: { 'x-thirdnod-admin-user-id': adminId } })
    expect(JSON.parse(String(init.body))).toEqual({ orderId: id, refund: 'full', reason: 'Asked' })
    const [log] = await testDb.select().from(adminActionLogs).where(eq(adminActionLogs.targetId, id))
    expect(log).toMatchObject({ action: 'cancel_order', details: { refundAsked: 'full', refund: 'done', reason: 'Asked' } })
  })

  it("shows the main app's reason, and logs nothing, when it refuses", async () => {
    const { id } = await makeOrder('confirmed', 'completed')
    fetchMock.mockResolvedValueOnce(Response.json({ error: 'Choose whether to refund it.' }, { status: 400 }))
    await expect(cancelOrder({ data: { orderId: id, reason: 'x' } })).rejects.toThrow('Choose whether to refund')
    fetchMock.mockResolvedValueOnce(new Response('<html>', { status: 404 }))
    await expect(cancelOrder({ data: { orderId: id, reason: 'x' } })).rejects.toThrow('could not do this')
    expect(await testDb.select().from(adminActionLogs).where(eq(adminActionLogs.targetId, id))).toEqual([])
  })

  it.each([
    ['confirmed', 'completed', 'pending', true],
    ['pending', 'pending', 'pending', true],
    ['processing', 'completed', 'shipped', false],
    ['shipped', 'completed', 'shipped', false],
    ['refunded', 'refunded', 'pending', false],
  ] as const)('is offered for a %s, %s order with a %s item: %4$s', async (status, payment, item, canCancel) => {
    const { id } = await makeOrder(status, payment, item)
    expect((await getAdminOrderDetail({ data: { orderId: id } })).canCancel).toBe(canCancel)
  })
})

describe('discounts', () => {
  const discount = { code: 'save10', discountType: 'percentage' as const, discountValue: '10' }
  it.each([{ discountValue: '-5' }, { discountValue: '0' }, { discountValue: '101' }, { discountValue: 'ten' }, { startsAt: 'soon' }])(
    'refuse %j',
    async (change) => {
      expect(() => upsertAdminDiscount({ data: { ...discount, ...change } })).rejects.toThrow()
    },
  )
  it('accept what the form sends, including empty fields', async () => {
    await upsertAdminDiscount({ data: { ...discount, description: '', minOrderAmount: '', startsAt: null, expiresAt: '' } })
    await upsertAdminDiscount({ data: { ...discount, code: 'big', discountType: 'fixed_amount', discountValue: '5000' } })
  })
})
