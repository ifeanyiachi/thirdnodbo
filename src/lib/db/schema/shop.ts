import { sql } from 'drizzle-orm'
import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  decimal,
  timestamp,
  date,
  primaryKey,
  jsonb,
  index,
  unique,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core'
import { productStatusEnum, productTypeEnum, stockChangeReasonEnum } from './enums'
import { users } from './users'

export const productCategories = pgTable(
  'product_categories',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 100 }).notNull(),
    description: text(),
    imageUrl: varchar('image_url', { length: 500 }),
    parentId: uuid('parent_id').references((): AnyPgColumn => productCategories.id),
    /** Admin only. Empty uses the next level's: product, then category, then vendor. */
    commissionPercent: decimal('commission_percent', { precision: 5, scale: 2 }),
    displayOrder: integer('display_order').default(0),
    isActive: boolean('is_active').default(true),
    isSystemCategory: boolean('is_system_category').default(false),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_categories_parent').on(t.parentId),
    index('idx_categories_active').on(t.isActive),
  ],
)

export const vendors = pgTable(
  'vendors',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 255 }).notNull(),
    countryCode: varchar('country_code', { length: 2 }).notNull(),
    currencyCode: varchar('currency_code', { length: 3 }).notNull().default('NGN'),
    contactName: varchar('contact_name', { length: 255 }),
    contactEmail: varchar('contact_email', { length: 255 }),
    contactPhone: varchar('contact_phone', { length: 50 }),
    address: jsonb(),
    notes: text(),
    /** Admin only. Empty uses the next level's: product, then category, then vendor. */
    commissionPercent: decimal('commission_percent', { precision: 5, scale: 2 }),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_vendors_country').on(t.countryCode),
  ],
)

export const products = pgTable(
  'products',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 255 }).notNull(),
    description: text(),
    slug: varchar({ length: 255 }).unique().notNull(),
    sku: varchar({ length: 100 }).unique(),
    productType: productTypeEnum('product_type').default('physical'),
    vendorId: uuid('vendor_id').references(() => vendors.id),
    /** What customers pay: the cost price with the commission added. */
    basePrice: decimal('base_price', { precision: 10, scale: 2 }).notNull(),
    /** What the vendor charges. Admin only. */
    costPrice: decimal('cost_price', { precision: 10, scale: 2 }),
    /** Admin only. Empty uses the next level's: product, then category, then vendor. */
    commissionPercent: decimal('commission_percent', { precision: 5, scale: 2 }),
    isCustomAmount: boolean('is_custom_amount').default(false),
    customAmountMax: decimal('custom_amount_max', { precision: 10, scale: 2 }),
    salePrice: decimal('sale_price', { precision: 10, scale: 2 }),
    weightGrams: integer('weight_grams'),
    widthCm: decimal('width_cm', { precision: 6, scale: 2 }),
    heightCm: decimal('height_cm', { precision: 6, scale: 2 }),
    depthCm: decimal('depth_cm', { precision: 6, scale: 2 }),
    status: productStatusEnum().default('draft'),
    stockQuantity: integer('stock_quantity').default(0),
    lowStockThreshold: integer('low_stock_threshold').default(10),
    metadata: jsonb().default({}),
    isFeatured: boolean('is_featured').default(false),
    displayOrder: integer('display_order').default(0),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_products_slug').on(t.slug),
    index('idx_products_sku').on(t.sku),
    index('idx_products_vendor').on(t.vendorId),
    index('idx_products_status').on(t.status),
    index('idx_products_featured').on(t.isFeatured),
    index('idx_products_created').on(t.createdAt),
  ],
)

export const productCategoryAssignments = pgTable(
  'product_category_assignments',
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => productCategories.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    unique('uq_product_category').on(t.productId, t.categoryId),
    index('idx_product_category_assignments_category_id').on(t.categoryId),
  ],
)

export const productImages = pgTable(
  'product_images',
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    imageUrl: varchar('image_url', { length: 500 }).notNull(),
    altText: varchar('alt_text', { length: 255 }),
    isPrimary: boolean('is_primary').default(false),
    displayOrder: integer('display_order').default(0),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [index('idx_product_images_product').on(t.productId)],
)

export const productVariants = pgTable(
  'product_variants',
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    name: varchar({ length: 100 }).notNull(),
    sku: varchar({ length: 100 }).unique(),
    priceAdjustment: decimal('price_adjustment', {
      precision: 10,
      scale: 2,
    }).default('0'),
    stockQuantity: integer('stock_quantity').default(0),
    weightGrams: integer('weight_grams'),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_variants_product').on(t.productId),
    index('idx_variants_sku').on(t.sku),
  ],
)

export const inventoryStockHistory = pgTable(
  'inventory_stock_history',
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id').references(() => productVariants.id, {
      onDelete: 'cascade',
    }),
    quantityChange: integer('quantity_change').notNull(),
    quantityAfter: integer('quantity_after').notNull(),
    reason: stockChangeReasonEnum().notNull(),
    referenceId: varchar('reference_id', { length: 255 }),
    adminId: uuid('admin_id').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_stock_history_product').on(t.productId),
    index('idx_stock_history_variant').on(t.variantId),
    index('idx_stock_history_created').on(t.createdAt),
  ],
)

// Admin-chosen gifts for the composer's Send row (nod creator Phase 7).
// Matching lives in src/lib/send-row-gifts.ts (main repo; copied to admin).
export const giftSuggestionRules = pgTable(
  'gift_suggestion_rules',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 120 }).notNull(),
    /** An OCCASIONS key (src/lib/occasions.ts in the main repo). */
    occasion: varchar({ length: 32 }),
    /** Lowercase words or phrases matched against the message. */
    keywords: text().array().default(sql`'{}'::text[]`).notNull(),
    startsOn: date('starts_on'),
    endsOn: date('ends_on'),
    priority: integer().default(0).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [index('idx_gift_suggestion_rules_active').on(t.isActive)],
)

export const giftSuggestionRuleProducts = pgTable(
  'gift_suggestion_rule_products',
  {
    ruleId: uuid('rule_id')
      .notNull()
      .references(() => giftSuggestionRules.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    position: integer().default(0).notNull(),
  },
  (t) => [
    primaryKey({ name: 'gift_suggestion_rule_products_pk', columns: [t.ruleId, t.productId] }),
    index('idx_gift_suggestion_rule_products_product').on(t.productId),
  ],
)
