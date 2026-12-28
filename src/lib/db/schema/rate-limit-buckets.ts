import { integer, pgTable, timestamp, unique, varchar } from 'drizzle-orm/pg-core'

/** Mirrors the main repo. Counters shared by every server instance: see `rateLimit`. */
export const rateLimitBuckets = pgTable(
  'rate_limit_buckets',
  {
    name: varchar({ length: 120 }).notNull(),
    key: varchar({ length: 255 }).notNull(),
    windowStartedAt: timestamp('window_started_at').notNull(),
    count: integer().notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [unique('uq_rate_limit_buckets_name_key').on(t.name, t.key)],
)
