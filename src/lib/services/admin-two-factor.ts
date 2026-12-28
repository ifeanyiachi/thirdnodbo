import { createHash, randomBytes } from 'node:crypto'
import { and, eq, isNotNull, isNull, lt, or, sql } from 'drizzle-orm'
import { db } from '../db'
import { adminSessionChecks, adminTwoFactor } from '../db/schema'
import { env } from '../env'
import { clearRateLimit, rateLimit } from '../rate-limit'
import { matchTotpStep, toBase32 } from '../totp'

const BACKUP_CODE_COUNT = 10
const MINUTE = 60_000

// Six digits can be guessed, so wrong codes are limited both quickly and over a day.
const CODE_LIMITS = [
  { name: 'admin-code-15m', limit: 5, windowMs: 15 * MINUTE },
  { name: 'admin-code-1d', limit: 20, windowMs: 24 * 60 * MINUTE },
]

const hashBackupCode = (code: string) => createHash('sha256').update(code).digest('hex')

async function limitGuesses(userId: string) {
  for (const limit of CODE_LIMITS) {
    const { ok, resetAfterMs } = await rateLimit({ ...limit, key: userId })
    if (!ok) throw new Error(`Too many wrong codes. Try again in ${Math.ceil(resetAfterMs / MINUTE)} minutes.`)
  }
}

const forgetGuesses = (userId: string) =>
  Promise.all(CODE_LIMITS.map((limit) => clearRateLimit(limit.name, userId)))

export async function getTwoFactorStatus(userId: string) {
  const [row] = await db
    .select({ backupCodes: adminTwoFactor.backupCodes })
    .from(adminTwoFactor)
    .where(and(eq(adminTwoFactor.userId, userId), isNotNull(adminTwoFactor.confirmedAt)))
    .limit(1)
  return { on: !!row, backupCodesLeft: row?.backupCodes.length ?? 0 }
}

/** Makes a new secret. Refused while an authenticator is on: turning it off first needs a code. */
export async function startSetup(userId: string, email: string) {
  const secret = toBase32(randomBytes(20))
  const [row] = await db
    .insert(adminTwoFactor)
    .values({ userId, secret })
    .onConflictDoUpdate({
      target: adminTwoFactor.userId,
      set: { secret, backupCodes: [], lastUsedStep: null },
      setWhere: isNull(adminTwoFactor.confirmedAt),
    })
    .returning({ userId: adminTwoFactor.userId })
  if (!row) throw new Error('An authenticator app is already set up')

  // The host tells QA and production apart in the app's list.
  const issuer = `Thirdnod Admin (${new URL(env.BETTER_AUTH_URL).host})`
  const query = new URLSearchParams({ secret, issuer }).toString().replaceAll('+', '%20')
  return { secret, uri: `otpauth://totp/${encodeURIComponent(`${issuer}:${email}`)}?${query}` }
}

/** Turns the authenticator on after a correct code. Returns backup codes, which are shown once. */
export async function confirmSetup(userId: string, code: string): Promise<string[]> {
  await limitGuesses(userId)
  const [row] = await db
    .select({ secret: adminTwoFactor.secret })
    .from(adminTwoFactor)
    .where(and(eq(adminTwoFactor.userId, userId), isNull(adminTwoFactor.confirmedAt)))
    .limit(1)
  const step = row?.secret ? matchTotpStep(row.secret, code.replace(/\s/g, '')) : null
  if (!row?.secret || step === null) throw new Error('That code is not right. Check the app and try again.')

  const codes = Array.from({ length: BACKUP_CODE_COUNT }, () => toBase32(randomBytes(10)))
  const [confirmed] = await db
    .update(adminTwoFactor)
    .set({ confirmedAt: new Date(), lastUsedStep: step, backupCodes: codes.map(hashBackupCode) })
    .where(and(eq(adminTwoFactor.userId, userId), isNull(adminTwoFactor.confirmedAt)))
    .returning({ userId: adminTwoFactor.userId })
  if (!confirmed) throw new Error('An authenticator app is already set up')

  await forgetGuesses(userId)
  return codes.map((c) => c.match(/.{4}/g)!.join('-'))
}

/** Accepts an app code or a backup code, each only once. Throws if it is wrong. */
export async function consumeCode(userId: string, input: string): Promise<'app' | 'backup'> {
  await limitGuesses(userId)
  const code = input.replace(/[\s-]/g, '').toUpperCase()

  const [row] = await db
    .select({ secret: adminTwoFactor.secret })
    .from(adminTwoFactor)
    .where(and(eq(adminTwoFactor.userId, userId), isNotNull(adminTwoFactor.confirmedAt)))
    .limit(1)
  if (row?.secret) {
    const mine = eq(adminTwoFactor.userId, userId)
    const step = matchTotpStep(row.secret, code)
    // Both updates succeed only for the first request to use the code.
    if (step !== null) {
      const [used] = await db
        .update(adminTwoFactor)
        .set({ lastUsedStep: step })
        .where(and(mine, or(isNull(adminTwoFactor.lastUsedStep), lt(adminTwoFactor.lastUsedStep, step))))
        .returning({ userId: adminTwoFactor.userId })
      if (!used) throw new Error('That code was already used. Wait for the next one.')
      await forgetGuesses(userId)
      return 'app'
    }
    const hash = hashBackupCode(code)
    const [used] = await db
      .update(adminTwoFactor)
      .set({ backupCodes: sql`${adminTwoFactor.backupCodes} - ${hash}::text` })
      .where(and(mine, sql`jsonb_exists(${adminTwoFactor.backupCodes}, ${hash}::text)`))
      .returning({ userId: adminTwoFactor.userId })
    if (used) {
      await forgetGuesses(userId)
      return 'backup'
    }
  }
  throw new Error('That code is not right. Check the app and try again.')
}

/** Records that this session passed a code check just now. */
export async function markSessionChecked(sessionId: string) {
  await db
    .insert(adminSessionChecks)
    .values({ sessionId })
    .onConflictDoUpdate({
      target: adminSessionChecks.sessionId,
      set: {
        codeAt: sql`now()`,
        signedInAt: sql`CASE WHEN ${signInIsCurrent} THEN ${adminSessionChecks.signedInAt} ELSE now() END`,
      },
    })
}

/** Admins sign in again after 12 hours, however active they are. */
export const signInIsCurrent = sql<boolean>`${adminSessionChecks.signedInAt} > now() - interval '12 hours'`
/** Sensitive actions need a code from the last 10 minutes. */
export const codeIsRecent = sql<boolean>`${adminSessionChecks.codeAt} > now() - interval '10 minutes'`
