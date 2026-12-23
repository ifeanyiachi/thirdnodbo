import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  decimal,
  integer,
  timestamp,
  index,
  unique,
} from 'drizzle-orm/pg-core'

export const shippingZones = pgTable('shipping_zones', {
  id: uuid().primaryKey().defaultRandom(),
  name: varchar({ length: 100 }).notNull(),
  /** The state this price is for. Null: every state without a price of its own. */
  states: text().array(),
  /** An area of that state. Null: the whole state, or anywhere else in it when it has areas. */
  area: varchar({ length: 100 }),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
})

export const shippingZoneCountries = pgTable(
  'shipping_zone_countries',
  {
    id: uuid().primaryKey().defaultRandom(),
    zoneId: uuid('zone_id')
      .notNull()
      .references(() => shippingZones.id, { onDelete: 'cascade' }),
    countryCode: varchar('country_code', { length: 3 }).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    unique('uq_zone_country').on(t.zoneId, t.countryCode),
    index('idx_zone_countries_zone').on(t.zoneId),
    index('idx_zone_countries_country').on(t.countryCode),
  ],
)

export const shippingRates = pgTable(
  'shipping_rates',
  {
    id: uuid().primaryKey().defaultRandom(),
    zoneId: uuid('zone_id')
      .notNull()
      .references(() => shippingZones.id, { onDelete: 'cascade' }),
    name: varchar({ length: 100 }).notNull(),
    minWeightGrams: integer('min_weight_grams').default(0),
    maxWeightGrams: integer('max_weight_grams'),
    price: decimal({ precision: 10, scale: 2 }).notNull(),
    currencyCode: varchar('currency_code', { length: 3 })
      .notNull()
      .default('NGN'),
    estimatedDaysMin: integer('estimated_days_min'),
    estimatedDaysMax: integer('estimated_days_max'),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_shipping_rates_zone').on(t.zoneId),
    index('idx_shipping_rates_active').on(t.isActive),
  ],
)
