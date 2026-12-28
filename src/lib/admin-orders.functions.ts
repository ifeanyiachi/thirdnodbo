import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, desc, count, and, or, ilike, isNull, sql } from 'drizzle-orm'
import { requireAdmin } from './admin-session'
import { forRole, logView } from './personal-data'
import { checked, filter, optionalText, page, search, text } from './input'
import { changes, logAdminAction } from './admin-log'
import { db } from './db'
import { postToMainApp } from './main-app'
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

/** Cancelling isn't here: it also has to deal with the money and stock. See cancelOrder. */
const VALID_TRANSITIONS: Record<string, string[]> = {
  pending: ['confirmed'],
  confirmed: ['processing'],
  processing: ['shipped'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
  refunded: [],
}

const CANCELLABLE = ['pending', 'confirmed', 'processing']

/** Whether the order's money is in. Goods don't move until it is. */
const isPaid = (order: { paymentStatus: string | null }) =>
  order.paymentStatus === 'completed' || order.paymentStatus === 'partially_refunded'

const NOT_PAID = 'This order hasn’t been paid for yet'
const NO_ADDRESS = 'The recipient hasn’t added their address yet. They do that when they claim the gift.'
const CHANGED = 'Someone else just changed this. Reload it and try again.'

export const getAdminOrders = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ page, status: filter, search })))
  .handler(async ({ data }) => {
    const { role } = await requireAdmin('support_agent')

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
          awaitingAddress: orders.awaitingAddress,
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

    return forRole(role, {
      orders: rows,
      total: totalRow?.value ?? 0,
      page,
      totalPages: Math.ceil((totalRow?.value ?? 0) / limit),
    })
  })

export const getAdminOrderDetail = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ orderId: z.uuid() })))
  .handler(async ({ data }) => {
    const caller = await requireAdmin('support_agent')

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
        awaitingAddress: orders.awaitingAddress,
        notesInternal: orders.notesInternal,
        createdAt: orders.createdAt,
        updatedAt: orders.updatedAt,
      })
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .where(eq(orders.id, data.orderId))
      .limit(1)

    if (!order) throw new Error('Order not found')
    await logView(caller, 'order', data.orderId)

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

    const paid = isPaid(order)
    const allowedTransitions = (VALID_TRANSITIONS[order.status ?? 'pending'] ?? []).filter(
      (status) => status === 'confirmed' || (paid && !order.awaitingAddress),
    )
    const canCancel =
      CANCELLABLE.includes(order.status ?? 'pending') &&
      !items.some((item) => item.fulfillmentStatus === 'shipped' || item.fulfillmentStatus === 'delivered')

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
      canCancel,
      isPaid: paid,
    }
  })

export const updateOrderStatus = createServerFn({ method: 'POST' })
  .validator(checked(z.object({ orderId: z.uuid(), status: text(50) })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const [current] = await db
      .select({ status: orders.status, paymentStatus: orders.paymentStatus, awaitingAddress: orders.awaitingAddress })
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
    if (data.status !== 'confirmed' && !isPaid(current)) throw new Error(NOT_PAID)
    if (data.status !== 'confirmed' && current.awaitingAddress) throw new Error(NO_ADDRESS)

    // Only if nothing changed since the checks above: another admin, or a payment, may have.
    const [updated] = await db
      .update(orders)
      .set({ status: data.status, updatedAt: new Date() })
      .where(
        and(
          eq(orders.id, data.orderId),
          current.status ? eq(orders.status, current.status) : isNull(orders.status),
          current.paymentStatus ? eq(orders.paymentStatus, current.paymentStatus) : isNull(orders.paymentStatus),
        ),
      )
      .returning({ id: orders.id })
    if (!updated) throw new Error(CHANGED)

    await logAdminAction(userId, 'update_order_status', 'order', data.orderId, changes({ status: current.status }, { status: data.status }))

    return { success: true }
  })

export const updateOrderItemFulfillment = createServerFn({ method: 'POST' })
  .validator(checked(z.object({
      itemId: z.uuid(),
      fulfillmentStatus: text(50),
      trackingNumber: optionalText(255),
      carrier: optionalText(100),
    })))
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

    const [row] = await db
      .select({ item: orderItems, orderStatus: orders.status, paymentStatus: orders.paymentStatus, awaitingAddress: orders.awaitingAddress })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(eq(orderItems.id, data.itemId))
      .limit(1)
    if (!row) throw new Error('Item not found')
    if (row.orderStatus === 'cancelled' || row.orderStatus === 'refunded') {
      throw new Error(`This order is ${row.orderStatus}`)
    }
    if (!isPaid(row)) throw new Error(NOT_PAID)
    if (row.awaitingAddress) throw new Error(NO_ADDRESS)
    const before = row.item

    const [updated] = await db
      .update(orderItems)
      .set(updates)
      .where(
        and(
          eq(orderItems.id, data.itemId),
          before.fulfillmentStatus
            ? eq(orderItems.fulfillmentStatus, before.fulfillmentStatus)
            : isNull(orderItems.fulfillmentStatus),
        ),
      )
      .returning({ id: orderItems.id })
    if (!updated) throw new Error(CHANGED)

    await logAdminAction(userId, 'update_fulfillment', 'order_item', data.itemId, changes(before, updates))

    return { success: true }
  })

export const initiateRefund = createServerFn({ method: 'POST' })
  .validator(checked(z.object({
      orderId: z.uuid(),
      paymentId: z.uuid(),
      amount: z.string().trim().regex(/^\d{1,8}(\.\d{1,2})?$/, 'Enter a valid amount'),
      reason: text(500),
      type: z.enum(['full', 'partial']),
    })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin', { recentCode: true })

    const payload = await postToMainApp('/api/admin/payments/refund', userId, {
      orderId: data.orderId,
      paymentId: data.paymentId,
      amount: data.amount,
      reason: data.reason,
    })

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

/**
 * Cancels an order that hasn't shipped. The main app gives back the stock, discount and wallet
 * credit, and refunds the payment if asked. A paid order is refused without a choice.
 */
export const cancelOrder = createServerFn({ method: 'POST' })
  .validator(checked(z.object({ orderId: z.uuid(), refund: z.enum(['full', 'none']).optional(), reason: text(500) })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin', { recentCode: true })
    const result = await postToMainApp('/api/admin/orders/cancel', userId, data)
    await logAdminAction(userId, 'cancel_order', 'order', data.orderId, {
      reason: data.reason,
      refundAsked: data.refund ?? 'not paid',
      refund: result.refund,
      status: result.status,
    })
    return { refund: String(result.refund) }
  })

export const updateOrderNotes = createServerFn({ method: 'POST' })
  .validator(checked(z.object({ orderId: z.uuid(), notes: z.string().max(10_000) })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('support_agent')

    await db
      .update(orders)
      .set({ notesInternal: data.notes, updatedAt: new Date() })
      .where(eq(orders.id, data.orderId))

    await logAdminAction(userId, 'update_order_notes', 'order', data.orderId)

    return { success: true }
  })
