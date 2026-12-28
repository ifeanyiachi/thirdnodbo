import { betterAuth } from 'better-auth'
import { APIError, BASE_ERROR_CODES } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { and, eq, isNotNull, isNull } from 'drizzle-orm'
import { db } from './db'
import * as schema from './db/schema'

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    usePlural: true,
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    // Accounts are created in the main app. This site shares its database.
    disableSignUp: true,
    minPasswordLength: 8,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    // No cookieCache: a cached session would outlive a ban or a revoked session.
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const [admin] = await db
            .select({ id: schema.users.id })
            .from(schema.users)
            .where(
              and(
                eq(schema.users.id, session.userId),
                eq(schema.users.status, 'active'),
                isNull(schema.users.deletedAt),
                isNotNull(schema.users.adminRole),
              ),
            )
            .limit(1)
          if (!admin) {
            // Must match the wrong-password response exactly, or it confirms a correct guess.
            throw APIError.from('UNAUTHORIZED', BASE_ERROR_CODES.INVALID_EMAIL_OR_PASSWORD)
          }
        },
      },
    },
  },
  advanced: {
    database: {
      generateId: 'uuid',
    },
  },
  plugins: [tanstackStartCookies()],
})
