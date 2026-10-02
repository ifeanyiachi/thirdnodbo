import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  decimal,
  timestamp,
  index,
} from 'drizzle-orm/pg-core'
import { wishlistItemTypeEnum } from './enums'
import { users } from './users'
import { products } from './shop'
import { encryptedText } from './custom-types'

export const wishlists = pgTable(
  'wishlists',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .unique()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: varchar({ length: 255 }),
    isActive: boolean('is_active').default(false),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [index('idx_wishlists_user_id').on(t.userId)],
)

export const wishlistItems = pgTable(
  'wishlist_items',
  {
    id: uuid().primaryKey().defaultRandom(),
    wishlistId: uuid('wishlist_id')
      .notNull()
      .references(() => wishlists.id, { onDelete: 'cascade' }),
    itemType: wishlistItemTypeEnum('item_type').notNull(),
    name: varchar({ length: 255 }),
    description: text(),
    imageUrl: varchar('image_url', { length: 500 }),
    price: decimal({ precision: 12, scale: 2 }),
    currencyCode: varchar('currency_code', { length: 3 }).default('NGN'),
    productId: uuid('product_id').references(() => products.id, {
      onDelete: 'set null',
    }),
    isFulfilled: boolean('is_fulfilled').default(false),
    fulfilledAt: timestamp('fulfilled_at'),
    fulfilledByUserId: uuid('fulfilled_by_user_id').references(
      () => users.id,
      { onDelete: 'set null' },
    ),
    displayOrder: integer('display_order').default(0),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_wishlist_items_wishlist_id').on(t.wishlistId),
    index('idx_wishlist_items_product_id').on(t.productId),
    index('idx_wishlist_items_fulfilled').on(t.isFulfilled),
  ],
)

export const userBankDetails = pgTable('user_bank_details', {
  id: uuid().primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .unique()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  bankName: varchar('bank_name', { length: 255 }).notNull(),
  accountNumber: encryptedText('account_number').notNull(),
  accountName: varchar('account_name', { length: 255 }).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
})
