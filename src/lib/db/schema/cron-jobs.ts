import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  integer,
  jsonb,
  index,
} from 'drizzle-orm/pg-core'
import { cronProviderEnum, cronRunStatusEnum } from './enums'

export const cronJobs = pgTable(
  'cron_jobs',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 100 }).notNull(),
    slug: varchar({ length: 100 }).unique().notNull(),
    description: text(),
    endpoint: varchar({ length: 255 }).notNull(),
    schedule: varchar({ length: 100 }).notNull(),
    timezone: varchar({ length: 50 }).notNull().default('UTC'),
    provider: cronProviderEnum().notNull().default('manual'),
    isEnabled: boolean('is_enabled').notNull().default(true),
    isSystem: boolean('is_system').notNull().default(false),
    lastRunAt: timestamp('last_run_at'),
    lastRunStatus: cronRunStatusEnum('last_run_status'),
    lastRunDurationMs: integer('last_run_duration_ms'),
    lastRunError: text('last_run_error'),
    metadata: jsonb().$type<Record<string, string | number | boolean | null>>().default({}),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_cron_jobs_slug').on(t.slug),
    index('idx_cron_jobs_provider').on(t.provider),
    index('idx_cron_jobs_enabled').on(t.isEnabled),
  ],
)
