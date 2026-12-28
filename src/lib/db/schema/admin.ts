import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  jsonb,
  index,
} from 'drizzle-orm/pg-core'
import { users } from './users'
import { encryptedText } from './custom-types'

export const adminActionLogs = pgTable(
  'admin_action_logs',
  {
    id: uuid().primaryKey().defaultRandom(),
    adminId: uuid('admin_id')
      .notNull()
      .references(() => users.id),
    action: varchar({ length: 100 }).notNull(),
    targetType: varchar('target_type', { length: 50 }).notNull(),
    /** Text, not uuid: some targets have other ids, such as the 'default' AI settings row. */
    targetId: text('target_id'),
    details: jsonb().default({}),
    ipAddress: varchar('ip_address', { length: 45 }),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_admin_logs_admin').on(t.adminId),
    index('idx_admin_logs_action').on(t.action),
    index('idx_admin_logs_target').on(t.targetType, t.targetId),
    index('idx_admin_logs_created').on(t.createdAt),
  ],
)

export const adminInternalNotes = pgTable(
  'admin_internal_notes',
  {
    id: uuid().primaryKey().defaultRandom(),
    adminId: uuid('admin_id')
      .notNull()
      .references(() => users.id),
    targetType: varchar('target_type', { length: 50 }).notNull(),
    targetId: uuid('target_id').notNull(),
    content: text().notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_admin_notes_admin').on(t.adminId),
    index('idx_admin_notes_target').on(t.targetType, t.targetId),
  ],
)

export const emailTemplates = pgTable(
  'email_templates',
  {
    id: uuid().primaryKey().defaultRandom(),
    slug: varchar({ length: 100 }).unique().notNull(),
    name: varchar({ length: 255 }).notNull(),
    subject: varchar({ length: 255 }).notNull(),
    htmlBody: text('html_body').notNull(),
    textBody: text('text_body'),
    variables: jsonb().default([]),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [index('idx_email_templates_slug').on(t.slug)],
)

export const socialMediaConnections = pgTable(
  'social_media_connections',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    platform: varchar({ length: 50 }).notNull(),
    platformUserId: varchar('platform_user_id', { length: 255 }),
    accessTokenEncrypted: encryptedText('access_token_encrypted'),
    refreshTokenEncrypted: encryptedText('refresh_token_encrypted'),
    tokenExpiresAt: timestamp('token_expires_at'),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_social_connections_user').on(t.userId),
    index('idx_social_connections_platform').on(t.platform),
  ],
)

export const platformSettings = pgTable('platform_settings', {
  id: uuid().primaryKey().defaultRandom(),
  key: varchar({ length: 100 }).unique().notNull(),
  value: jsonb().notNull(),
  description: varchar({ length: 500 }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
})

export const featureFlags = pgTable(
  'feature_flags',
  {
    id: uuid().primaryKey().defaultRandom(),
    key: varchar({ length: 100 }).unique().notNull(),
    enabled: boolean().default(false),
    description: varchar({ length: 500 }),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [index('idx_feature_flags_key').on(t.key)],
)
