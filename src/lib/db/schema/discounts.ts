import {
  pgTable,
  uuid,
  varchar,
  boolean,
  integer,
  decimal,
  timestamp,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import { discountTypeEnum } from './enums'
import { users } from './users'
import { orders } from './orders'

export const discountCodes = pgTable(
  'discount_codes',
  {
    id: uuid().primaryKey().defaultRandom(),
    code: varchar({ length: 50 }).unique().notNull(),
    description: varchar({ length: 255 }),
    discountType: discountTypeEnum('discount_type').notNull(),
    discountValue: decimal('discount_value', {
      precision: 10,
      scale: 2,
    }).notNull(),
    minOrderAmount: decimal('min_order_amount', { precision: 10, scale: 2 }),
    maxDiscountAmount: decimal('max_discount_amount', {
      precision: 10,
      scale: 2,
    }),
    usageLimitTotal: integer('usage_limit_total'),
    usageLimitPerUser: integer('usage_limit_per_user').default(1),
    usageCount: integer('usage_count').default(0),
    isActive: boolean('is_active').default(true),
    startsAt: timestamp('starts_at'),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_discount_codes_code').on(t.code),
    index('idx_discount_codes_active').on(t.isActive),
    index('idx_discount_codes_expires').on(t.expiresAt),
  ],
)

export const discountUsage = pgTable(
  'discount_usage',
  {
    id: uuid().primaryKey().defaultRandom(),
    discountCodeId: uuid('discount_code_id')
      .notNull()
      .references(() => discountCodes.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    orderId: uuid('order_id').references(() => orders.id),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_discount_usage_code').on(t.discountCodeId),
    index('idx_discount_usage_user').on(t.userId),
    unique('uq_discount_usage_order').on(t.discountCodeId, t.orderId),
  ],
)
