import { bigint, jsonb, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core'
import { encryptedSecret } from './custom-types'
import { sessions, users } from './users'

/** An admin's authenticator app. It counts only once `confirmedAt` is set. */
export const adminTwoFactor = pgTable('admin_two_factor', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  secret: encryptedSecret('admin.authenticator')('secret').notNull(),
  /** SHA-256 of each unused backup code. */
  backupCodes: jsonb('backup_codes').$type<string[]>().notNull().default([]),
  /** The last 30-second step a code was accepted for, so no code works twice. */
  lastUsedStep: bigint('last_used_step', { mode: 'number' }),
  confirmedAt: timestamp('confirmed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

/**
 * Sessions that passed a code check on the admin site. The main app shares accounts, sessions and
 * the signing key but asks for no code, so for an admin with an authenticator, a session without a row here gets
 * no admin access.
 */
export const adminSessionChecks = pgTable('admin_session_checks', {
  sessionId: uuid('session_id')
    .primaryKey()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  signedInAt: timestamp('signed_in_at').defaultNow().notNull(),
  codeAt: timestamp('code_at').defaultNow().notNull(),
})
