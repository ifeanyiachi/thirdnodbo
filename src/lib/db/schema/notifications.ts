import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  jsonb,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import { notificationTypeEnum } from './enums'
import { users } from './users'

export const notifications = pgTable(
  'notifications',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: notificationTypeEnum().notNull(),
    title: varchar({ length: 255 }).notNull(),
    body: text(),
    data: jsonb().default({}),
    isRead: boolean('is_read').default(false),
    readAt: timestamp('read_at'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_notifications_user').on(t.userId),
    index('idx_notifications_type').on(t.type),
    index('idx_notifications_read').on(t.isRead),
    index('idx_notifications_created').on(t.createdAt),
  ],
)

export const notificationPreferences = pgTable(
  'notification_preferences',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    eventType: notificationTypeEnum('event_type').notNull(),
    inAppEnabled: boolean('in_app_enabled').default(true),
    emailEnabled: boolean('email_enabled').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_notification_prefs_user').on(t.userId),
    unique('uq_notification_prefs_user_event').on(t.userId, t.eventType),
  ],
)
