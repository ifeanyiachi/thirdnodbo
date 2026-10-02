import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  timestamp,
  jsonb,
  index,
} from 'drizzle-orm/pg-core'
import { users } from './users'

export const searchQueryLogs = pgTable(
  'search_query_logs',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    query: text().notNull(),
    resultCount: integer('result_count'),
    ipAddress: varchar('ip_address', { length: 45 }),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_search_logs_user').on(t.userId),
    index('idx_search_logs_created').on(t.createdAt),
  ],
)

export const analyticsEvents = pgTable(
  'analytics_events',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    eventType: varchar('event_type', { length: 100 }).notNull(),
    eventData: jsonb('event_data').default({}),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_analytics_user').on(t.userId),
    index('idx_analytics_event_type').on(t.eventType),
    index('idx_analytics_created').on(t.createdAt),
  ],
)
