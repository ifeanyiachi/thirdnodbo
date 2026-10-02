import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  jsonb,
  index,
} from 'drizzle-orm/pg-core'
import {
  flagReasonEnum,
  flagStatusEnum,
  moderationActionEnum,
} from './enums'
import { users } from './users'
import { nods } from './nods'

export const flagReports = pgTable(
  'flag_reports',
  {
    id: uuid().primaryKey().defaultRandom(),
    nodId: uuid('nod_id')
      .notNull()
      .references(() => nods.id, { onDelete: 'cascade' }),
    reportedByUserId: uuid('reported_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reason: flagReasonEnum().notNull(),
    description: text(),
    status: flagStatusEnum().default('pending'),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id),
    reviewedAt: timestamp('reviewed_at'),
    actionTaken: moderationActionEnum('action_taken'),
    actionNote: text('action_note'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_flag_reports_nod').on(t.nodId),
    index('idx_flag_reports_reporter').on(t.reportedByUserId),
    index('idx_flag_reports_status').on(t.status),
    index('idx_flag_reports_created').on(t.createdAt),
  ],
)

export const contentFilterResults = pgTable(
  'content_filter_results',
  {
    id: uuid().primaryKey().defaultRandom(),
    nodId: uuid('nod_id')
      .notNull()
      .references(() => nods.id, { onDelete: 'cascade' }),
    filterType: varchar('filter_type', { length: 50 }).notNull(),
    flagged: varchar({ length: 20 }).notNull(),
    details: jsonb().default({}),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_content_filter_nod').on(t.nodId),
    index('idx_content_filter_type').on(t.filterType),
    index('idx_content_filter_flagged').on(t.flagged),
  ],
)
