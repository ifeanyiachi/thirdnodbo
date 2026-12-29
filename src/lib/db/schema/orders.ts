import {
  boolean,
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  decimal,
  timestamp,
  jsonb,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import {
  orderStatusEnum,
  paymentStatusEnum,
  paymentProviderEnum,
  cartItemTypeEnum,
} from './enums'
import { users } from './users'
import { nods } from './nods'
import { groupNods } from './group-nods'
import { workspaces } from './workspaces'
import { products } from './shop'
import { productVariants } from './shop'
import { giftCardProducts } from './gift-cards'
import { discountCodes } from './discounts'

export const orders = pgTable(
  'orders',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    nodId: uuid('nod_id').references(() => nods.id),
    groupNodId: uuid('group_nod_id').references(() => groupNods.id),
    workspaceId: uuid('workspace_id').references(() => workspaces.id),
    orderNumber: varchar('order_number', { length: 20 }).unique().notNull(),
    subtotal: decimal({ precision: 10, scale: 2 }).notNull(),
    shippingCost: decimal('shipping_cost', {
      precision: 10,
      scale: 2,
    }).default('0'),
    discountAmount: decimal('discount_amount', {
      precision: 10,
      scale: 2,
    }).default('0'),
    total: decimal({ precision: 10, scale: 2 }).notNull(),
    currencyCode: varchar('currency_code', { length: 3 }).notNull(),
    discountCodeId: uuid('discount_code_id').references(() => discountCodes.id),
    storeCreditApplied: decimal('store_credit_applied', {
      precision: 12,
      scale: 2,
    }).default('0'),
    shippingAddress: jsonb('shipping_address'),
    // The recipient adds it when they claim the gift (main app). Nothing ships while this is true.
    awaitingAddress: boolean('awaiting_address').default(false).notNull(),
    status: orderStatusEnum().default('pending'),
    paymentStatus: paymentStatusEnum('payment_status').default('pending'),
    notesInternal: text('notes_internal'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_orders_user').on(t.userId),
    index('idx_orders_nod').on(t.nodId),
    index('idx_orders_number').on(t.orderNumber),
    index('idx_orders_status').on(t.status),
    index('idx_orders_payment_status').on(t.paymentStatus),
    index('idx_orders_created').on(t.createdAt),
    index('idx_orders_discount_code').on(t.discountCodeId),
    index('idx_orders_workspace').on(t.workspaceId),
  ],
)

export const orderItems = pgTable(
  'order_items',
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    itemType: cartItemTypeEnum('item_type').notNull(),
    productId: uuid('product_id').references(() => products.id),
    variantId: uuid('variant_id').references(() => productVariants.id),
    giftCardProductId: uuid('gift_card_product_id').references(
      () => giftCardProducts.id,
    ),
    giftCardValue: decimal('gift_card_value', { precision: 10, scale: 2 }),
    storeCreditAmount: decimal('store_credit_amount', {
      precision: 10,
      scale: 2,
    }),
    quantity: integer().notNull(),
    unitPrice: decimal('unit_price', { precision: 10, scale: 2 }).notNull(),
    totalPrice: decimal('total_price', { precision: 10, scale: 2 }).notNull(),
    fulfillmentStatus: orderStatusEnum('fulfillment_status').default(
      'pending',
    ),
    trackingNumber: varchar('tracking_number', { length: 255 }),
    carrier: varchar({ length: 100 }),
    shippedAt: timestamp('shipped_at'),
    deliveredAt: timestamp('delivered_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_order_items_order').on(t.orderId),
    index('idx_order_items_type').on(t.itemType),
    index('idx_order_items_fulfillment').on(t.fulfillmentStatus),
    index('idx_order_items_product').on(t.productId),
    index('idx_order_items_variant').on(t.variantId),
  ],
)

export const payments = pgTable(
  'payments',
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    provider: paymentProviderEnum().notNull(),
    externalPaymentId: varchar('external_payment_id', { length: 255 }),
    amount: decimal({ precision: 10, scale: 2 }).notNull(),
    currencyCode: varchar('currency_code', { length: 3 }).notNull(),
    status: paymentStatusEnum().default('pending'),
    providerResponse: jsonb('provider_response'),
    refundAmount: decimal('refund_amount', { precision: 10, scale: 2 }),
    refundReason: text('refund_reason'),
    paidAt: timestamp('paid_at'),
    refundedAt: timestamp('refunded_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_payments_order').on(t.orderId),
    index('idx_payments_user').on(t.userId),
    index('idx_payments_external_id').on(t.externalPaymentId),
    index('idx_payments_status').on(t.status),
    index('idx_payments_created').on(t.createdAt),
  ],
)

export const carts = pgTable(
  'carts',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    nodId: uuid('nod_id').references(() => nods.id),
    groupNodId: uuid('group_nod_id').references(() => groupNods.id),
    discountCodeId: uuid('discount_code_id').references(() => discountCodes.id),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_cart_user_nod').on(t.userId, t.nodId).nullsNotDistinct(),
    index('idx_carts_user').on(t.userId),
    index('idx_carts_nod').on(t.nodId),
    index('idx_carts_discount_code').on(t.discountCodeId),
  ],
)

export const cartItems = pgTable(
  'cart_items',
  {
    id: uuid().primaryKey().defaultRandom(),
    cartId: uuid('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),
    itemType: cartItemTypeEnum('item_type').notNull(),
    productId: uuid('product_id').references(() => products.id),
    variantId: uuid('variant_id').references(() => productVariants.id),
    giftCardProductId: uuid('gift_card_product_id').references(
      () => giftCardProducts.id,
    ),
    giftCardValue: decimal('gift_card_value', { precision: 10, scale: 2 }),
    storeCreditAmount: decimal('store_credit_amount', {
      precision: 10,
      scale: 2,
    }),
    quantity: integer().notNull().default(1),
    unitPrice: decimal('unit_price', { precision: 10, scale: 2 }).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_cart_items_cart').on(t.cartId),
    index('idx_cart_items_type').on(t.itemType),
  ],
)
