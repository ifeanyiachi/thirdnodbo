import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  index,
} from 'drizzle-orm/pg-core'
import { giftLinkStatusEnum } from './enums'
import { users } from './users'
import { orders } from './orders'

export const giftLinks = pgTable(
  'gift_links',
  {
    id: uuid().primaryKey().defaultRandom(),
    token: varchar({ length: 64 }).unique().notNull(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id),
    status: giftLinkStatusEnum().notNull().default('pending'),
    claimPasswordHash: varchar('claim_password_hash', { length: 255 }),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id),
    claimedByUserId: uuid('claimed_by_user_id').references(() => users.id),
    claimedAt: timestamp('claimed_at'),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_gift_links_token').on(t.token),
    index('idx_gift_links_order').on(t.orderId),
    index('idx_gift_links_status').on(t.status),
    index('idx_gift_links_created_by').on(t.createdByUserId),
    index('idx_gift_links_claimed_by').on(t.claimedByUserId),
    index('idx_gift_links_expires').on(t.expiresAt),
  ],
)
