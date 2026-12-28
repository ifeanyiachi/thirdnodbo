import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  jsonb,
  index,
} from 'drizzle-orm/pg-core'
import { physicalDeliveryStatusEnum } from './enums'
import { encryptedSecret } from './custom-types'
import { users } from './users'
import { orders } from './orders'
import { nods } from './nods'
import { groupNods } from './group-nods'

export const deliveryPartners = pgTable('delivery_partners', {
  id: uuid().primaryKey().defaultRandom(),
  name: varchar({ length: 255 }).notNull(),
  contactEmail: varchar('contact_email', { length: 255 }),
  contactPhone: varchar('contact_phone', { length: 50 }),
  apiBaseUrl: varchar('api_base_url', { length: 500 }),
  apiKeyEncrypted: encryptedSecret('delivery.partner-key')('api_key_encrypted'),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
})

export const physicalDeliveryOrders = pgTable(
  'physical_delivery_orders',
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id),
    nodId: uuid('nod_id').references(() => nods.id),
    groupNodId: uuid('group_nod_id').references(() => groupNods.id),
    deliveryPartnerId: uuid('delivery_partner_id').references(
      () => deliveryPartners.id,
    ),
    status: physicalDeliveryStatusEnum().default('ordered'),
    recipientName: varchar('recipient_name', { length: 255 }).notNull(),
    deliveryAddress: jsonb('delivery_address').notNull(),
    trackingNumber: varchar('tracking_number', { length: 255 }),
    estimatedDeliveryDate: timestamp('estimated_delivery_date'),
    actualDeliveryDate: timestamp('actual_delivery_date'),
    adminNotes: text('admin_notes'),
    assignedToUserId: uuid('assigned_to_user_id').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_physical_delivery_order').on(t.orderId),
    index('idx_physical_delivery_nod').on(t.nodId),
    index('idx_physical_delivery_status').on(t.status),
    index('idx_physical_delivery_partner').on(t.deliveryPartnerId),
    index('idx_physical_delivery_assigned').on(t.assignedToUserId),
  ],
)

export const deliveryStatusHistory = pgTable(
  'delivery_status_history',
  {
    id: uuid().primaryKey().defaultRandom(),
    physicalDeliveryOrderId: uuid('physical_delivery_order_id')
      .notNull()
      .references(() => physicalDeliveryOrders.id, { onDelete: 'cascade' }),
    status: physicalDeliveryStatusEnum().notNull(),
    note: text(),
    changedByUserId: uuid('changed_by_user_id').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_delivery_status_history_order').on(t.physicalDeliveryOrderId),
    index('idx_delivery_status_history_created').on(t.createdAt),
  ],
)
