import { createServerFn } from '@tanstack/react-start'
import { eq, desc, count, and, or, ilike, sql } from 'drizzle-orm'
import { requireAdmin } from './admin-session'
import { changes, logAdminAction } from './admin-log'
import { db } from './db'
import {
  orders,
  orderItems,
  users,
  payments,
  products,
  productVariants,
  giftCardProducts,
} from './db/schema'
import { escapeLike, isEnumValue } from './utils'
import { env } from './env'

function getRefundVisibility(value: unknown) {
  const record = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
  const refund = record.refund && typeof record.refund === 'object' && !Array.isArray(record.refund)
    ? record.refund as Record<string, unknown>
    : {}
  return {
    refundStatus: typeof refund.status === 'string' ? refund.status : null,
    refundProviderId: typeof refund.providerRefundId === 'string' ? refund.providerRefundId : null,
    lastProviderError: typeof refund.error === 'string' ? refund.error : null,
  }
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
  refunded: [],
}

export const getAdminOrders = createServerFn({ method: 'GET' })
  .validator(
    (input: { page?: number; status?: string; search?: string }) => input,
  )
  .handler(async ({ data }) => {
    await requireAdmin('support_agent')

    const page = data.page ?? 1
    const limit = 25
    const offset = (page - 1) * limit

    const conditions = []
    if (data.status && isEnumValue(orders.status.enumValues, data.status)) {
      conditions.push(eq(orders.status, data.status))
    }
    if (data.search?.trim()) {
      const term = `%${escapeLike(data.search.trim())}%`
      conditions.push(
        or(
          ilike(orders.orderNumber, term),
          ilike(users.name, term),
          ilike(users.email, term),
        ),
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [rows, [totalRow]] = await Promise.all([
      db
        .select({
          id: orders.id,
          orderNumber: orders.orderNumber,
          userId: orders.userId,
          userName: users.name,
          userEmail: users.email,
          status: orders.status,
          paymentStatus: orders.paymentStatus,
          subtotal: orders.subtotal,
          shippingCost: orders.shippingCost,
          discountAmount: orders.discountAmount,
          total: orders.total,
          currencyCode: orders.currencyCode,
          createdAt: orders.createdAt,
          itemCount: sql<number>`(select count(*) from order_items where order_id = ${orders.id})`.as('item_count'),
        })
        .from(orders)
        .leftJoin(users, eq(orders.userId, users.id))
        .where(where)
        .orderBy(desc(orders.createdAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ value: count() })
        .from(orders)
        .leftJoin(users, eq(orders.userId, users.id))
        .where(where),
    ])

    return {
      orders: rows,
      total: totalRow?.value ?? 0,
      page,
      totalPages: Math.ceil((totalRow?.value ?? 0) / limit),
    }
  })

export const getAdminOrderDetail = createServerFn({ method: 'GET' })
  .validator((input: { orderId: string }) => input)
  .handler(async ({ data }) => {
    await requireAdmin('support_agent')

    const [order] = await db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        userId: orders.userId,
        nodId: orders.nodId,
        groupNodId: orders.groupNodId,
        userName: users.name,
        userEmail: users.email,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        subtotal: orders.subtotal,
        shippingCost: orders.shippingCost,
        discountAmount: orders.discountAmount,
        total: orders.total,
        currencyCode: orders.currencyCode,
        shippingAddress:
          sql<Record<string, string> | null>`${orders.shippingAddress}`.as(
            'shipping_address',
          ),
        notesInternal: orders.notesInternal,
        createdAt: orders.createdAt,
        updatedAt: orders.updatedAt,
      })
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .where(eq(orders.id, data.orderId))
      .limit(1)

    if (!order) throw new Error('Order not found')

    const items = await db
      .select({
        id: orderItems.id,
        itemType: orderItems.itemType,
        productId: orderItems.productId,
        variantId: orderItems.variantId,
        giftCardProductId: orderItems.giftCardProductId,
        giftCardValue: orderItems.giftCardValue,
        quantity: orderItems.quantity,
        unitPrice: orderItems.unitPrice,
        totalPrice: orderItems.totalPrice,
        fulfillmentStatus: orderItems.fulfillmentStatus,
        trackingNumber: orderItems.trackingNumber,
        carrier: orderItems.carrier,
        shippedAt: orderItems.shippedAt,
        deliveredAt: orderItems.deliveredAt,
        productName: products.name,
        productSku: products.sku,
        variantName: productVariants.name,
        variantSku: productVariants.sku,
        giftCardName: giftCardProducts.name,
      })
      .from(orderItems)
      .leftJoin(products, eq(orderItems.productId, products.id))
      .leftJoin(productVariants, eq(orderItems.variantId, productVariants.id))
      .leftJoin(
        giftCardProducts,
        eq(orderItems.giftCardProductId, giftCardProducts.id),
      )
      .where(eq(orderItems.orderId, data.orderId))

    const paymentRows = await db
      .select({
        id: payments.id,
        provider: payments.provider,
        externalPaymentId: payments.externalPaymentId,
        amount: payments.amount,
        currencyCode: payments.currencyCode,
        status: payments.status,
        refundAmount: payments.refundAmount,
        refundReason: payments.refundReason,
        paidAt: payments.paidAt,
        refundedAt: payments.refundedAt,
        createdAt: payments.createdAt,
        providerResponse: payments.providerResponse,
      })
      .from(payments)
      .where(eq(payments.orderId, data.orderId))
      .orderBy(desc(payments.createdAt))

    const allowedTransitions = VALID_TRANSITIONS[order.status ?? 'pending'] ?? []

    return {
      order,
      items,
      payments: paymentRows.map(({ providerResponse, ...payment }) => ({
        ...payment,
        ...getRefundVisibility(providerResponse),
        remainingRefundAmount: Math.max(
          0,
          Number(payment.amount ?? 0) - Number(payment.refundAmount ?? 0),
        ).toFixed(2),
      })),
      allowedTransitions,
    }
  })

export const updateOrderStatus = createServerFn({ method: 'POST' })
  .validator(
    (input: { orderId: string; status: string }) => input,
  )
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const [current] = await db
      .select({ status: orders.status })
      .from(orders)
      .where(eq(orders.id, data.orderId))
      .limit(1)

    if (!current) throw new Error('Order not found')

    if (!isEnumValue(orders.status.enumValues, data.status)) {
      throw new Error(`Invalid order status: ${data.status}`)
    }

    const allowed = VALID_TRANSITIONS[current.status ?? 'pending'] ?? []
    if (!allowed.includes(data.status)) {
      throw new Error(
        `Cannot transition from ${current.status} to ${data.status}`,
      )
    }

    await db
      .update(orders)
      .set({ status: data.status, updatedAt: new Date() })
      .where(eq(orders.id, data.orderId))

    await logAdminAction(userId, 'update_order_status', 'order', data.orderId, changes(current, { status: data.status }))

    return { success: true }
  })

export const updateOrderItemFulfillment = createServerFn({ method: 'POST' })
  .validator(
    (input: {
      itemId: string
      fulfillmentStatus: string
      trackingNumber?: string
      carrier?: string
    }) => input,
  )
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    if (!isEnumValue(orderItems.fulfillmentStatus.enumValues, data.fulfillmentStatus)) {
      throw new Error(`Invalid fulfillment status: ${data.fulfillmentStatus}`)
    }

    const updates: Partial<typeof orderItems.$inferInsert> = {
      fulfillmentStatus: data.fulfillmentStatus,
      updatedAt: new Date(),
    }

    if (data.trackingNumber !== undefined) {
      updates.trackingNumber = data.trackingNumber || null
    }
    if (data.carrier !== undefined) {
      updates.carrier = data.carrier || null
    }
    if (data.fulfillmentStatus === 'shipped') {
      updates.shippedAt = new Date()
    }
    if (data.fulfillmentStatus === 'delivered') {
      updates.deliveredAt = new Date()
    }

    const [before] = await db.select().from(orderItems).where(eq(orderItems.id, data.itemId)).limit(1)
    await db
      .update(orderItems)
      .set(updates)
      .where(eq(orderItems.id, data.itemId))

    await logAdminAction(userId, 'update_fulfillment', 'order_item', data.itemId, changes(before, updates))

    return { success: true }
  })

export const initiateRefund = createServerFn({ method: 'POST' })
  .validator(
    (input: {
      orderId: string
      paymentId: string
      amount: string
      reason: string
      type: 'full' | 'partial'
    }) => input,
  )
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin', { recentCode: true })

    if (!env.THIRDNOD_PAYMENT_API_SECRET) {
      throw new Error('Payment service boundary is not configured')
    }

    const response = await fetch(`${env.THIRDNOD_URL.replace(/\/$/, '')}/api/admin/payments/refund`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-thirdnod-admin-secret': env.THIRDNOD_PAYMENT_API_SECRET,
        'x-thirdnod-admin-user-id': userId,
      },
      body: JSON.stringify({
        orderId: data.orderId,
        paymentId: data.paymentId,
        amount: data.amount,
        reason: data.reason,
      }),
    })

    const payload = await response.json() as Record<string, unknown>
    if (!response.ok) {
      throw new Error(typeof payload.error === 'string' ? payload.error : 'Refund request failed')
    }

    await logAdminAction(userId, 'initiate_refund', 'order', data.orderId, {
      paymentId: data.paymentId,
      amount: data.amount,
      reason: data.reason,
      provider: payload.provider,
      providerRefundId: payload.providerRefundId,
      refundStatus: payload.status,
    })

    return { success: true, ...payload }
  })

export const updateOrderNotes = createServerFn({ method: 'POST' })
  .validator(
    (input: { orderId: string; notes: string }) => input,
  )
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('support_agent')

    await db
      .update(orders)
      .set({ notesInternal: data.notes, updatedAt: new Date() })
      .where(eq(orders.id, data.orderId))

    await logAdminAction(userId, 'update_order_notes', 'order', data.orderId)

    return { success: true }
  })
