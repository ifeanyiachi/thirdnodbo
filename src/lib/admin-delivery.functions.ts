import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, desc, count, and, or, ilike, sql, isNull } from 'drizzle-orm'
import { requireAdmin } from './admin-session'
import { logView } from './personal-data'
import { byId, checked, filter, optionalDate, optionalText, page, search, text } from './input'
import { changes, logAdminAction } from './admin-log'
import { db } from './db'
import {
  physicalDeliveryOrders,
  deliveryPartners,
  deliveryStatusHistory,
  orders,
  users,
} from './db/schema'
import { escapeLike, isEnumValue } from './utils'

const VALID_TRANSITIONS: Record<string, string[]> = {
  ordered: ['in_production', 'failed'],
  in_production: ['shipped', 'failed'],
  shipped: ['delivered', 'failed'],
  delivered: [],
  failed: [],
}

export const getAdminDeliveries = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ page, status: filter, search })))
  .handler(async ({ data }) => {
    await requireAdmin('support_agent')

    const page = data.page ?? 1
    const limit = 25
    const offset = (page - 1) * limit

    const conditions = []
    if (data.status && isEnumValue(physicalDeliveryOrders.status.enumValues, data.status)) {
      conditions.push(eq(physicalDeliveryOrders.status, data.status))
    }
    if (data.search?.trim()) {
      const term = `%${escapeLike(data.search.trim())}%`
      conditions.push(
        or(
          ilike(physicalDeliveryOrders.recipientName, term),
          ilike(physicalDeliveryOrders.trackingNumber, term),
          ilike(orders.orderNumber, term),
        ),
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [rows, [totalRow]] = await Promise.all([
      db
        .select({
          id: physicalDeliveryOrders.id,
          orderId: physicalDeliveryOrders.orderId,
          orderNumber: orders.orderNumber,
          recipientName: physicalDeliveryOrders.recipientName,
          status: physicalDeliveryOrders.status,
          trackingNumber: physicalDeliveryOrders.trackingNumber,
          partnerName: deliveryPartners.name,
          estimatedDeliveryDate: physicalDeliveryOrders.estimatedDeliveryDate,
          actualDeliveryDate: physicalDeliveryOrders.actualDeliveryDate,
          createdAt: physicalDeliveryOrders.createdAt,
        })
        .from(physicalDeliveryOrders)
        .leftJoin(orders, eq(physicalDeliveryOrders.orderId, orders.id))
        .leftJoin(
          deliveryPartners,
          eq(physicalDeliveryOrders.deliveryPartnerId, deliveryPartners.id),
        )
        .where(where)
        .orderBy(desc(physicalDeliveryOrders.createdAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ value: count() })
        .from(physicalDeliveryOrders)
        .leftJoin(orders, eq(physicalDeliveryOrders.orderId, orders.id))
        .where(where),
    ])

    return {
      deliveries: rows,
      total: totalRow?.value ?? 0,
      page,
      totalPages: Math.ceil((totalRow?.value ?? 0) / limit),
    }
  })

export const getAdminDeliveryDetail = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ deliveryId: z.uuid() })))
  .handler(async ({ data }) => {
    const caller = await requireAdmin('support_agent')

    const [delivery] = await db
      .select({
        id: physicalDeliveryOrders.id,
        orderId: physicalDeliveryOrders.orderId,
        orderNumber: orders.orderNumber,
        nodId: physicalDeliveryOrders.nodId,
        groupNodId: physicalDeliveryOrders.groupNodId,
        deliveryPartnerId: physicalDeliveryOrders.deliveryPartnerId,
        partnerName: deliveryPartners.name,
        status: physicalDeliveryOrders.status,
        recipientName: physicalDeliveryOrders.recipientName,
        deliveryAddress:
          sql<Record<string, string> | null>`${physicalDeliveryOrders.deliveryAddress}`.as(
            'delivery_address',
          ),
        trackingNumber: physicalDeliveryOrders.trackingNumber,
        estimatedDeliveryDate: physicalDeliveryOrders.estimatedDeliveryDate,
        actualDeliveryDate: physicalDeliveryOrders.actualDeliveryDate,
        adminNotes: physicalDeliveryOrders.adminNotes,
        assignedToUserId: physicalDeliveryOrders.assignedToUserId,
        assignedToName: users.name,
        createdAt: physicalDeliveryOrders.createdAt,
        updatedAt: physicalDeliveryOrders.updatedAt,
      })
      .from(physicalDeliveryOrders)
      .leftJoin(orders, eq(physicalDeliveryOrders.orderId, orders.id))
      .leftJoin(
        deliveryPartners,
        eq(physicalDeliveryOrders.deliveryPartnerId, deliveryPartners.id),
      )
      .leftJoin(users, eq(physicalDeliveryOrders.assignedToUserId, users.id))
      .where(eq(physicalDeliveryOrders.id, data.deliveryId))
      .limit(1)

    if (!delivery) throw new Error('Delivery not found')
    await logView(caller, 'delivery', data.deliveryId)

    const history = await db
      .select({
        id: deliveryStatusHistory.id,
        status: deliveryStatusHistory.status,
        note: deliveryStatusHistory.note,
        changedByName: users.name,
        createdAt: deliveryStatusHistory.createdAt,
      })
      .from(deliveryStatusHistory)
      .leftJoin(users, eq(deliveryStatusHistory.changedByUserId, users.id))
      .where(eq(deliveryStatusHistory.physicalDeliveryOrderId, data.deliveryId))
      .orderBy(desc(deliveryStatusHistory.createdAt))

    const allowedTransitions =
      VALID_TRANSITIONS[delivery.status ?? 'ordered'] ?? []

    return { delivery, history, allowedTransitions }
  })

export const updateDeliveryStatus = createServerFn({ method: 'POST' })
  .validator(checked(z.object({ deliveryId: z.uuid(), status: text(50), note: optionalText(1000) })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const [current] = await db
      .select({ status: physicalDeliveryOrders.status })
      .from(physicalDeliveryOrders)
      .where(eq(physicalDeliveryOrders.id, data.deliveryId))
      .limit(1)

    if (!current) throw new Error('Delivery not found')

    if (!isEnumValue(physicalDeliveryOrders.status.enumValues, data.status)) {
      throw new Error(`Invalid delivery status: ${data.status}`)
    }

    const allowed = VALID_TRANSITIONS[current.status ?? 'ordered'] ?? []
    if (!allowed.includes(data.status)) {
      throw new Error(
        `Cannot transition from ${current.status} to ${data.status}`,
      )
    }

    const updates: Partial<typeof physicalDeliveryOrders.$inferInsert> = {
      status: data.status,
      updatedAt: new Date(),
    }
    if (data.status === 'delivered') {
      updates.actualDeliveryDate = new Date()
    }

    // Only if nobody changed it since the check above.
    const [updated] = await db
      .update(physicalDeliveryOrders)
      .set(updates)
      .where(
        and(
          eq(physicalDeliveryOrders.id, data.deliveryId),
          current.status ? eq(physicalDeliveryOrders.status, current.status) : isNull(physicalDeliveryOrders.status),
        ),
      )
      .returning({ id: physicalDeliveryOrders.id })
    if (!updated) throw new Error('Someone else just changed this. Reload it and try again.')

    await db.insert(deliveryStatusHistory).values({
      physicalDeliveryOrderId: data.deliveryId,
      status: data.status,
      note: data.note || null,
      changedByUserId: userId,
    })

    await logAdminAction(userId, 'update_delivery_status', 'delivery', data.deliveryId, changes(current, { status: data.status }))

    return { success: true }
  })

export const updateDeliveryDetails = createServerFn({ method: 'POST' })
  .validator(checked(z.object({
      deliveryId: z.uuid(),
      trackingNumber: optionalText(255),
      deliveryPartnerId: z.union([z.uuid(), z.literal('')]).nullish(),
      adminNotes: optionalText(5000),
      estimatedDeliveryDate: optionalDate,
    })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const updates: Partial<typeof physicalDeliveryOrders.$inferInsert> = {
      updatedAt: new Date(),
    }

    if (data.trackingNumber !== undefined) {
      updates.trackingNumber = data.trackingNumber || null
    }
    if (data.deliveryPartnerId !== undefined) {
      updates.deliveryPartnerId = data.deliveryPartnerId || null
    }
    if (data.adminNotes !== undefined) {
      updates.adminNotes = data.adminNotes || null
    }
    if (data.estimatedDeliveryDate !== undefined) {
      updates.estimatedDeliveryDate = data.estimatedDeliveryDate
        ? new Date(data.estimatedDeliveryDate)
        : null
    }

    await db
      .update(physicalDeliveryOrders)
      .set(updates)
      .where(eq(physicalDeliveryOrders.id, data.deliveryId))

    await logAdminAction(userId, 'update_delivery_details', 'delivery', data.deliveryId)

    return { success: true }
  })

export const getDeliveryPartners = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')

    const partners = await db
      .select({
        id: deliveryPartners.id,
        name: deliveryPartners.name,
        contactEmail: deliveryPartners.contactEmail,
        contactPhone: deliveryPartners.contactPhone,
        isActive: deliveryPartners.isActive,
        createdAt: deliveryPartners.createdAt,
      })
      .from(deliveryPartners)
      .orderBy(deliveryPartners.name)

    return partners
  },
)

export const upsertDeliveryPartner = createServerFn({ method: 'POST' })
  .validator(checked(z.object({
      id: z.uuid().optional(),
      name: text(255),
      contactEmail: optionalText(255),
      contactPhone: optionalText(50),
      isActive: z.boolean().optional(),
    })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    if (data.id) {
      await db
        .update(deliveryPartners)
        .set({
          name: data.name,
          contactEmail: data.contactEmail || null,
          contactPhone: data.contactPhone || null,
          isActive: data.isActive ?? true,
          updatedAt: new Date(),
        })
        .where(eq(deliveryPartners.id, data.id))

      await logAdminAction(userId, 'update_delivery_partner', 'delivery_partner', data.id)

      return { id: data.id }
    }

    const [partner] = await db
      .insert(deliveryPartners)
      .values({
        name: data.name,
        contactEmail: data.contactEmail || null,
        contactPhone: data.contactPhone || null,
        isActive: data.isActive ?? true,
      })
      .returning({ id: deliveryPartners.id })

    await logAdminAction(userId, 'create_delivery_partner', 'delivery_partner', partner.id)

    return { id: partner.id }
  })

export const deleteDeliveryPartner = createServerFn({ method: 'POST' })
  .validator(checked(byId))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const [inUse] = await db
      .select({ value: count() })
      .from(physicalDeliveryOrders)
      .where(eq(physicalDeliveryOrders.deliveryPartnerId, data.id))

    if ((inUse?.value ?? 0) > 0) {
      throw new Error(
        'Cannot delete partner with existing deliveries. Deactivate instead.',
      )
    }

    await db
      .delete(deliveryPartners)
      .where(eq(deliveryPartners.id, data.id))

    await logAdminAction(userId, 'delete_delivery_partner', 'delivery_partner', data.id)

    return { success: true }
  })
