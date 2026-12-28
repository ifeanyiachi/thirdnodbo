import { eq, sql } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { requestHeaders } from '@/test/request'
import {
  confirmAuthenticatorSetup,
  getLoginStep,
  getMyAuthenticator,
  resetAuthenticator,
  startAuthenticatorSetup,
  submitAuthenticatorCode,
  turnOffAuthenticator,
} from './admin-two-factor.functions'
import { requireAdmin } from './admin-session'
import { getAdminSession } from './auth.functions'
import { CODE_REQUIRED } from './constants'
import { adminActionLogs, adminSessionChecks, adminTwoFactor, rateLimitBuckets, sessions } from './db/schema'
import type { AdminRole } from './roles'
import { currentStep, fromBase32, matchTotpStep, toBase32, totpCode } from './totp'

beforeAll(createTables)
beforeEach(async () => {
  await testDb.delete(rateLimitBuckets)
})

const passwordOnly = (email: string) => signInAs(email, undefined, { code: false })
const submit = (code: string) => submitAuthenticatorCode({ data: { code } })
const wrongCode = (secret: string) => {
  const step = currentStep()
  const valid = [-2, -1, 0, 1, 2].map((d) => totpCode(secret, step + d))
  return ['000000', '111111', '222222', '333333', '444444', '555555'].find((c) => !valid.includes(c))!
}

/** An admin with an authenticator, signed in with only a password. The first code is spent. */
async function enrolled(adminRole: AdminRole = 'admin') {
  const user = await createUser({ adminRole })
  await passwordOnly(user.email)
  const { secret } = await startAuthenticatorSetup()
  const { backupCodes } = await confirmAuthenticatorSetup({ data: { code: totpCode(secret, currentStep() - 1) } })
  await passwordOnly(user.email)
  return { user, secret, backupCodes, code: () => totpCode(secret, currentStep()) }
}

describe('codes', () => {
  // RFC 6238, appendix B (SHA-1), last six digits.
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ])('match the standard at %i seconds', (seconds, code) => {
    const secret = toBase32(Buffer.from('12345678901234567890'))
    expect(totpCode(secret, currentStep(seconds * 1000))).toBe(code)
    expect(matchTotpStep(secret, code, seconds * 1000)).toBe(Math.floor(seconds / 30))
    expect(matchTotpStep(secret, code, (seconds + 90) * 1000)).toBeNull()
  })

  it('keep the secret intact through base32', () => {
    const bytes = crypto.getRandomValues(new Uint8Array(20))
    expect([...fromBase32(toBase32(bytes))]).toEqual([...bytes])
  })
})

describe('signing in', () => {
  it('needs only a password until the admin turns the app on', async () => {
    const user = await createUser({ adminRole: 'super_admin' })
    await passwordOnly(user.email)
    expect(await getLoginStep()).toBe('done')
    expect(await getMyAuthenticator()).toEqual({ on: false, backupCodesLeft: 0 })
    await requireAdmin('super_admin', { recentCode: true })
    await testDb.update(sessions).set({ createdAt: new Date(Date.now() - 12 * 3_600_000 - 1000) }).where(eq(sessions.userId, user.id))
    expect(await getLoginStep()).toBe('password')
    expect(await getAdminSession()).toBeNull()
  })

  it('turns the app on only after a correct code, and stores no secret in the clear', async () => {
    const user = await createUser({ adminRole: 'support_agent' })
    await passwordOnly(user.email)
    const otherDevice = requestHeaders.current
    await passwordOnly(user.email)

    const { secret, uri } = await startAuthenticatorSetup()
    expect(uri).toMatch(/^otpauth:\/\/totp\/Thirdnod%20Admin/)
    expect(new URL(uri).searchParams.get('secret')).toBe(secret)
    await expect(confirmAuthenticatorSetup({ data: { code: wrongCode(secret) } })).rejects.toThrow('not right')
    expect(await getMyAuthenticator()).toMatchObject({ on: false })

    const { backupCodes } = await confirmAuthenticatorSetup({ data: { code: totpCode(secret, currentStep()) } })
    expect(new Set(backupCodes).size).toBe(10)
    expect(await getMyAuthenticator()).toEqual({ on: true, backupCodesLeft: 10 })
    // Sessions that were already open now need a code too.
    requestHeaders.current = otherDevice
    expect(await getLoginStep()).toBe('code')
    expect(await getAdminSession()).toBeNull()

    const [stored] = await testDb.execute(sql`select * from admin_two_factor where user_id = ${user.id}`).then((r) => r.rows)
    expect(JSON.stringify(stored)).not.toContain(secret)
    for (const c of backupCodes) expect(JSON.stringify(stored)).not.toContain(c.replaceAll('-', ''))
  })

  it('needs a recent code to turn the app off', async () => {
    const { code, user } = await enrolled('support_agent')
    await expect(turnOffAuthenticator()).rejects.toThrow('Unauthorized')
    await submit(code())
    await testDb.update(adminSessionChecks).set({ codeAt: sql`now() - interval '11 minutes'` })
    await expect(turnOffAuthenticator()).rejects.toThrow(CODE_REQUIRED)
    await testDb.update(adminSessionChecks).set({ codeAt: sql`now()` })
    await turnOffAuthenticator()
    await passwordOnly(user.email)
    expect(await getLoginStep()).toBe('done')
  })

  it('needs a code after the password, and accepts each code once', async () => {
    const { user, secret, code } = await enrolled()
    expect(await getLoginStep()).toBe('code')
    await expect(requireAdmin('support_agent')).rejects.toThrow('Unauthorized')
    await expect(submit(wrongCode(secret))).rejects.toThrow('not right')
    await expect(requireAdmin('support_agent')).rejects.toThrow('Unauthorized')

    const used = code()
    await submit(used)
    expect((await requireAdmin('support_agent', { recentCode: true })).userId).toBe(user.id)

    await passwordOnly(user.email)
    await expect(submit(used)).rejects.toThrow('already used')
    expect(await getAdminSession()).toBeNull()
  })

  it('gives no access to a session made by the main app', async () => {
    const { user } = await enrolled('super_admin')
    // The main app writes the same table and signs with the same key, but checks no code.
    await testDb.update(sessions).set({ expiresAt: new Date(Date.now() + 30 * 86_400_000) }).where(eq(sessions.userId, user.id))
    expect(await getLoginStep()).toBe('code')
    expect(await getAdminSession()).toBeNull()
  })

  it('does not let a password alone replace the app', async () => {
    const { user, code } = await enrolled()
    const row = () => testDb.select({ secret: adminTwoFactor.secret }).from(adminTwoFactor).where(eq(adminTwoFactor.userId, user.id))
    const before = await row()
    await expect(startAuthenticatorSetup()).rejects.toThrow('Unauthorized')
    await submit(code())
    await expect(startAuthenticatorSetup()).rejects.toThrow('already set up')
    expect(await row()).toEqual(before)
  })

  it('accepts each backup code once, however it is typed, and logs it', async () => {
    const { user, backupCodes } = await enrolled()
    await submit(backupCodes[0].toLowerCase().replaceAll('-', ' '))
    expect(await getAdminSession()).not.toBeNull()
    await passwordOnly(user.email)
    await expect(submit(backupCodes[0])).rejects.toThrow('not right')
    await submit(backupCodes[1])
    const logs = await testDb.select().from(adminActionLogs).where(eq(adminActionLogs.adminId, user.id))
    expect(logs.filter((l) => l.action === 'use_backup_code')).toHaveLength(2)
  })

  it('stops guessing, even with the right code, until the time is up', async () => {
    const { secret, code } = await enrolled()
    for (let i = 0; i < 5; i++) await expect(submit(wrongCode(secret))).rejects.toThrow('not right')
    await expect(submit(code())).rejects.toThrow('Too many wrong codes')
    await testDb.update(rateLimitBuckets).set({ windowStartedAt: sql`now() - interval '16 minutes'` })
    await submit(code())
    expect(await testDb.select().from(rateLimitBuckets).where(eq(rateLimitBuckets.name, 'admin-code-15m'))).toEqual([])
  })
})

describe('an open session', () => {
  it('ends 12 hours after signing in, even if a code was entered since', async () => {
    const { code, backupCodes } = await enrolled()
    await submit(code())
    await testDb.update(adminSessionChecks).set({ signedInAt: sql`now() - interval '12 hours 1 second'` })
    expect(await getAdminSession()).toBeNull()
    expect(await getLoginStep()).toBe('code')
    await submit(backupCodes[0])
    expect(await getAdminSession()).not.toBeNull()
  })

  it('asks again for sensitive actions after 10 minutes, without extending the 12 hours', async () => {
    const { code, backupCodes } = await enrolled()
    await submit(code())
    await testDb.update(adminSessionChecks).set({
      codeAt: sql`now() - interval '10 minutes 1 second'`,
      signedInAt: sql`now() - interval '11 hours'`,
    })
    await requireAdmin('admin')
    await expect(requireAdmin('admin', { recentCode: true })).rejects.toThrow(CODE_REQUIRED)
    await submit(backupCodes[0])
    await requireAdmin('admin', { recentCode: true })
    const [{ old }] = (await testDb.execute(sql`select bool_or(signed_in_at < now() - interval '10 hours') as old from admin_session_checks`)).rows as [{ old: boolean }]
    expect(old).toBe(true)
  })

  it('lasts 12 hours at most in the browser too', async () => {
    const { user } = await enrolled()
    const [session] = await testDb.select().from(sessions).where(eq(sessions.userId, user.id))
    expect(session.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(12 * 3_600_000)
  })
})

it('a reset signs the admin out, and they need only a password again', async () => {
  const target = await enrolled('admin')
  await submit(target.code())
  const targetHeaders = requestHeaders.current
  await signInAs((await createUser({ adminRole: 'super_admin' })).email)
  await resetAuthenticator({ data: { userId: target.user.id } })

  requestHeaders.current = targetHeaders
  expect(await getLoginStep()).toBe('password')
  await passwordOnly(target.user.email)
  expect(await getLoginStep()).toBe('done')
})
