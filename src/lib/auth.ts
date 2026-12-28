import { betterAuth } from 'better-auth'
import { APIError, BASE_ERROR_CODES } from 'better-auth'
import { createAuthMiddleware } from 'better-auth/api'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { and, eq, isNotNull, isNull } from 'drizzle-orm'
import { logAdminAction, requestInfo } from './admin-log'
import { db } from './db'
import * as schema from './db/schema'
import { clientIpHeaders, rateLimit } from './rate-limit'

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
    // Matches the 12-hour limit in services/admin-two-factor.ts.
    expiresIn: 60 * 60 * 12,
    disableSessionRefresh: true,
    // No cookieCache: a cached session would outlive a ban or a revoked session.
  },
  hooks: {
    // Counted for every address, with an account or not, so the answer doesn't say which.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== '/sign-in/email' || typeof ctx.body?.email !== 'string') return
      const { ok } = await rateLimit({
        name: 'admin-sign-in-email',
        key: ctx.body.email.trim().toLowerCase().slice(0, 255),
        limit: 10,
        windowMs: 15 * 60_000,
      })
      if (!ok) throw new APIError('TOO_MANY_REQUESTS', { message: 'Too many attempts. Please try again in 15 minutes.' })
    }),
    // Failed sign-ins are logged only for real admin accounts: a log entry needs one to belong to.
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== '/sign-in/email' || !(ctx.context.returned instanceof APIError)) return
      const [admin] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(and(eq(schema.users.email, String(ctx.body?.email).trim().toLowerCase()), isNotNull(schema.users.adminRole)))
        .limit(1)
      if (admin) {
        await logAdminAction(admin.id, 'sign_in_failed', 'user', admin.id, { userAgent: requestInfo().userAgent })
      }
    }),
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
        after: async (session) => {
          await logAdminAction(session.userId, 'sign_in_password', 'user', session.userId, {
            userAgent: requestInfo().userAgent,
          })
        },
      },
    },
  },
  advanced: {
    database: {
      generateId: 'uuid',
    },
    ipAddress: {
      ipAddressHeaders: clientIpHeaders(),
    },
  },
  plugins: [tanstackStartCookies()],
})
