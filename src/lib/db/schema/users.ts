import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  index,
} from 'drizzle-orm/pg-core'
import { userStatusEnum, adminRoleEnum } from './enums'
import { encryptedText } from './custom-types'

export const users = pgTable(
  'users',
  {
    id: uuid().primaryKey().defaultRandom(),
    email: varchar({ length: 255 }).unique().notNull(),
    name: varchar({ length: 255 }).notNull(),
    emailVerified: boolean('email_verified').default(false),
    image: varchar({ length: 500 }),
    displayName: varchar('display_name', { length: 100 }),
    bio: text(),
    username: varchar({ length: 50 }).unique(),
    status: userStatusEnum().default('active'),
    adminRole: adminRoleEnum('admin_role'),
    lastActiveAt: timestamp('last_active_at'),
    countryCode: varchar('country_code', { length: 2 }),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_users_email').on(t.email),
    index('idx_users_username').on(t.username),
    index('idx_users_status').on(t.status),
    index('idx_users_admin_role').on(t.adminRole),
    index('idx_users_created_at').on(t.createdAt),
  ],
)

export const sessions = pgTable(
  'sessions',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    token: varchar({ length: 500 }).unique().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_sessions_user_id').on(t.userId),
    index('idx_sessions_token').on(t.token),
    index('idx_sessions_expires_at').on(t.expiresAt),
  ],
)

export const accounts = pgTable(
  'accounts',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: varchar('account_id', { length: 255 }).notNull(),
    providerId: varchar('provider_id', { length: 50 }).notNull(),
    accessToken: encryptedText('access_token'),
    refreshToken: encryptedText('refresh_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: text(),
    idToken: encryptedText('id_token'),
    password: text(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_accounts_user_id').on(t.userId),
    index('idx_accounts_provider').on(t.providerId, t.accountId),
  ],
)

export const verifications = pgTable(
  'verifications',
  {
    id: uuid().primaryKey().defaultRandom(),
    identifier: varchar({ length: 255 }).notNull(),
    value: text().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_verifications_identifier').on(t.identifier),
    index('idx_verifications_expires_at').on(t.expiresAt),
  ],
)
