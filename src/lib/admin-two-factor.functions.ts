import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { logAdminAction } from './admin-audit.functions'
import { readAdminSession, requireAdmin } from './admin-session'
import { db } from './db'
import { adminTwoFactor, sessions } from './db/schema'
import { confirmSetup, consumeCode, isTwoFactorOn, markSessionChecked, startSetup } from './services/admin-two-factor'

const codeSchema = z.object({ code: z.string().trim().min(6).max(40) })

/** For the sign-in steps only: the password was right, but maybe no code was given yet. */
async function requirePasswordSession() {
  const session = await readAdminSession()
  if (!session) throw new Error('Unauthorized')
  return session
}

export const getLoginStep = createServerFn({ method: 'GET' }).handler(
  async (): Promise<'password' | 'setup' | 'code' | 'done'> => {
    const session = await readAdminSession()
    if (!session) return 'password'
    if (session.codeOk) return 'done'
    return (await isTwoFactorOn(session.user.id)) ? 'code' : 'setup'
  },
)

export const startAuthenticatorSetup = createServerFn({ method: 'POST' }).handler(async () => {
  const { user } = await requirePasswordSession()
  return startSetup(user.id, user.email)
})

export const confirmAuthenticatorSetup = createServerFn({ method: 'POST' })
  .validator((input: unknown) => codeSchema.parse(input))
  .handler(async ({ data }) => {
    const { user, sessionId } = await requirePasswordSession()
    const backupCodes = await confirmSetup(user.id, data.code)
    await markSessionChecked(sessionId)
    await logAdminAction(user.id, 'set_up_authenticator', 'user', user.id)
    return { backupCodes }
  })

/** Finishes sign-in, and confirms sensitive actions later in the same session. */
export const submitAuthenticatorCode = createServerFn({ method: 'POST' })
  .validator((input: unknown) => codeSchema.parse(input))
  .handler(async ({ data }) => {
    const { user, sessionId } = await requirePasswordSession()
    const kind = await consumeCode(user.id, data.code)
    await markSessionChecked(sessionId)
    if (kind === 'backup') await logAdminAction(user.id, 'use_backup_code', 'user', user.id)
    return { ok: true }
  })

/** For a lost or replaced phone. The admin sets up a new authenticator at their next sign-in. */
export const resetAuthenticator = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.object({ userId: z.uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('super_admin', { recentCode: true })
    await db.delete(sessions).where(eq(sessions.userId, data.userId))
    await db.delete(adminTwoFactor).where(eq(adminTwoFactor.userId, data.userId))
    await logAdminAction(userId, 'reset_authenticator', 'user', data.userId)
    return { ok: true }
  })
