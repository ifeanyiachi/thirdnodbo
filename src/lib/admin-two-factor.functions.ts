import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { insertAdminLog, logAdminAction } from './admin-log'
import { withTransaction } from './db/transaction'
import { readAdminSession, requireAdmin } from './admin-session'
import { adminTwoFactor, sessions } from './db/schema'
import { confirmSetup, consumeCode, getTwoFactorStatus, markSessionChecked, startSetup } from './services/admin-two-factor'

const codeSchema = z.object({ code: z.string().trim().min(6).max(40) })

export const getLoginStep = createServerFn({ method: 'GET' }).handler(
  async (): Promise<'password' | 'code' | 'done'> => {
    const session = await readAdminSession()
    if (session?.codeOk) return 'done'
    return session?.twoFactorOn ? 'code' : 'password'
  },
)

export const getMyAuthenticator = createServerFn({ method: 'GET' }).handler(async () => {
  const { userId } = await requireAdmin('support_agent')
  return getTwoFactorStatus(userId)
})

export const startAuthenticatorSetup = createServerFn({ method: 'POST' }).handler(async () => {
  const { userId, email } = await requireAdmin('support_agent')
  return startSetup(userId, email)
})

export const confirmAuthenticatorSetup = createServerFn({ method: 'POST' })
  .validator((input: unknown) => codeSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId, sessionId } = await requireAdmin('support_agent')
    const backupCodes = await confirmSetup(userId, data.code)
    await markSessionChecked(sessionId)
    await logAdminAction(userId, 'set_up_authenticator', 'user', userId)
    return { backupCodes }
  })

export const turnOffAuthenticator = createServerFn({ method: 'POST' }).handler(async () => {
  const { userId } = await requireAdmin('support_agent', { recentCode: true })
  await withTransaction(async (tx) => {
    await tx.delete(adminTwoFactor).where(eq(adminTwoFactor.userId, userId))
    await insertAdminLog(tx, userId, 'turn_off_authenticator', 'user', userId)
  })
  return { ok: true }
})

/** Finishes sign-in, and confirms sensitive actions later in the same session. */
export const submitAuthenticatorCode = createServerFn({ method: 'POST' })
  .validator((input: unknown) => codeSchema.parse(input))
  .handler(async ({ data }) => {
    // The password was right, but this session may not have given a code yet.
    const session = await readAdminSession()
    if (!session) throw new Error('Unauthorized')
    const { user, sessionId } = session
    let kind: 'app' | 'backup'
    try {
      kind = await consumeCode(user.id, data.code)
    } catch (error) {
      await logAdminAction(user.id, 'code_refused', 'user', user.id, { signingIn: !session.codeOk })
      throw error
    }
    await markSessionChecked(sessionId)
    if (kind === 'backup') await logAdminAction(user.id, 'use_backup_code', 'user', user.id)
    if (!session.codeOk) await logAdminAction(user.id, 'sign_in_code', 'user', user.id)
    return { ok: true }
  })

/** For another admin's lost phone. They sign in with only a password until they set up a new app. */
export const resetAuthenticator = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.object({ userId: z.uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('super_admin', { recentCode: true })
    await withTransaction(async (tx) => {
      await tx.delete(sessions).where(eq(sessions.userId, data.userId))
      await tx.delete(adminTwoFactor).where(eq(adminTwoFactor.userId, data.userId))
      await insertAdminLog(tx, userId, 'reset_authenticator', 'user', data.userId)
    })
    return { ok: true }
  })
