import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  decimal,
  timestamp,
  jsonb,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import { giftCardTxStatusEnum } from './enums'
import { encryptedSecret, encryptedText } from './custom-types'
import { users } from './users'
import { nods } from './nods'
import { groupNods } from './group-nods'
import { orders } from './orders'

export const giftCardProviders = pgTable('gift_card_providers', {
  id: uuid().primaryKey().defaultRandom(),
  name: varchar({ length: 100 }).notNull(),
  apiBaseUrl: varchar('api_base_url', { length: 500 }),
  apiKeyEncrypted: encryptedSecret('gift-card.provider-key')('api_key_encrypted'),
  status: varchar({ length: 20 }).default('active'),
  lastHealthCheck: timestamp('last_health_check'),
  totalTransactions: integer('total_transactions').default(0),
  notes: text(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
})

export const giftCardProviderCountries = pgTable(
  'gift_card_provider_countries',
  {
    id: uuid().primaryKey().defaultRandom(),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => giftCardProviders.id, { onDelete: 'cascade' }),
    countryCode: varchar('country_code', { length: 3 }).notNull(),
    currencyCode: varchar('currency_code', { length: 3 }).notNull(),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [unique('uq_provider_country').on(t.providerId, t.countryCode)],
)

export const giftCardProducts = pgTable(
  'gift_card_products',
  {
    id: uuid().primaryKey().defaultRandom(),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => giftCardProviders.id, { onDelete: 'cascade' }),
    externalProductId: varchar('external_product_id', {
      length: 255,
    }).notNull(),
    name: varchar({ length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 255 }),
    description: text(),
    displayDescription: text('display_description'),
    imageUrl: varchar('image_url', { length: 500 }),
    category: varchar({ length: 100 }),
    countryCode: varchar('country_code', { length: 3 }).notNull(),
    currencyCode: varchar('currency_code', { length: 3 }).notNull(),
    minValue: decimal('min_value', { precision: 10, scale: 2 }),
    maxValue: decimal('max_value', { precision: 10, scale: 2 }),
    fixedValues: jsonb('fixed_values'),
    isVisible: boolean('is_visible').default(true),
    isFeatured: boolean('is_featured').default(false),
    displayOrder: integer('display_order').default(0),
    lastSyncedAt: timestamp('last_synced_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_provider_product').on(t.providerId, t.externalProductId),
    index('idx_gift_products_provider').on(t.providerId),
    index('idx_gift_products_country').on(t.countryCode),
    index('idx_gift_products_category').on(t.category),
    index('idx_gift_products_visible').on(t.isVisible),
    index('idx_gift_products_featured').on(t.isFeatured),
  ],
)

export const giftCardTransactions = pgTable(
  'gift_card_transactions',
  {
    id: uuid().primaryKey().defaultRandom(),
    buyerId: uuid('buyer_id')
      .notNull()
      .references(() => users.id),
    recipientEmail: encryptedText('recipient_email'),
    nodId: uuid('nod_id').references(() => nods.id),
    groupNodId: uuid('group_nod_id').references(() => groupNods.id),
    orderId: uuid('order_id').references(() => orders.id),
    giftCardProductId: uuid('gift_card_product_id')
      .notNull()
      .references(() => giftCardProducts.id),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => giftCardProviders.id),
    externalTxId: varchar('external_tx_id', { length: 255 }),
    value: decimal({ precision: 10, scale: 2 }).notNull(),
    currencyCode: varchar('currency_code', { length: 3 }).notNull(),
    commissionAmount: decimal('commission_amount', {
      precision: 10,
      scale: 2,
    }),
    commissionRate: decimal('commission_rate', { precision: 5, scale: 4 }),
    status: giftCardTxStatusEnum().default('pending'),
    errorMessage: text('error_message'),
    deliveredAt: timestamp('delivered_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_gift_tx_buyer').on(t.buyerId),
    index('idx_gift_tx_nod').on(t.nodId),
    index('idx_gift_tx_order').on(t.orderId),
    index('idx_gift_tx_provider').on(t.providerId),
    index('idx_gift_tx_status').on(t.status),
    index('idx_gift_tx_created').on(t.createdAt),
  ],
)
