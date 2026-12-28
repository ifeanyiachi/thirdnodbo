import { eq } from 'drizzle-orm'
import { beforeAll, describe, expect, it } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { reviewFlagReport } from './admin-moderation.functions'
import { updateUserStatus } from './admin-users.functions'
import { adminActionLogs, flagReports, nods, sessions, users } from './db/schema'
import type { AdminRole } from './roles'

beforeAll(createTables)

const RANKS: (AdminRole | null)[] = [null, 'support_agent', 'admin', 'super_admin']
const cases = (['support_agent', 'admin', 'super_admin'] as const).flatMap((caller) =>
  RANKS.map((target, rank) => ({ caller, target, allowed: rank < RANKS.indexOf(caller) })),
)

async function setUp(caller: AdminRole, target: AdminRole | null) {
  const targetUser = await createUser({ adminRole: target })
  await testDb.insert(sessions).values({
    userId: targetUser.id,
    token: crypto.randomUUID(),
    expiresAt: new Date(Date.now() + 60_000),
  })
  const callerUser = await createUser({ adminRole: caller })
  await signInAs(callerUser.email)
  return { targetId: targetUser.id, callerId: callerUser.id }
}

async function expectSuspended(id: string, suspended: boolean) {
  const [user] = await testDb.select().from(users).where(eq(users.id, id))
  expect(user.status).toBe(suspended ? 'suspended' : 'active')
  expect(await testDb.select().from(sessions).where(eq(sessions.userId, id))).toHaveLength(suspended ? 0 : 1)
}

const denied = 'equal or higher admin role'

describe.each(cases)('$caller suspending $target', ({ caller, target, allowed }) => {
  it(`is ${allowed ? 'allowed' : 'refused'} from the Users page`, async () => {
    const { targetId } = await setUp(caller, target)
    const attempt = updateUserStatus({ data: { userId: targetId, status: 'suspended' } })
    await (allowed ? attempt : expect(attempt).rejects.toThrow(denied))
    await expectSuspended(targetId, allowed)
  })

  it(`is ${allowed ? 'allowed' : 'refused'} from a report`, async () => {
    const { targetId, callerId } = await setUp(caller, target)
    const [nod] = await testDb
      .insert(nods)
      .values({ senderId: targetId, messageBody: 'x', status: 'published' } as typeof nods.$inferInsert)
      .returning()
    const [flag] = await testDb
      .insert(flagReports)
      .values({ nodId: nod.id, reporterUserId: callerId, reason: 'spam' } as typeof flagReports.$inferInsert)
      .returning()

    const attempt = reviewFlagReport({ data: { flagId: flag.id, action: 'suspend_sender' } })
    await (allowed ? attempt : expect(attempt).rejects.toThrow(denied))

    await expectSuspended(targetId, allowed)
    const [after] = await testDb.select().from(flagReports).where(eq(flagReports.id, flag.id))
    expect(after.status).toBe(allowed ? 'action_taken' : 'pending')
    const [nodAfter] = await testDb.select().from(nods).where(eq(nods.id, nod.id))
    expect(nodAfter.deletedAt !== null).toBe(allowed)
    const logs = await testDb.select().from(adminActionLogs).where(eq(adminActionLogs.targetId, targetId))
    expect(logs).toHaveLength(allowed ? 1 : 0)
  })
})

describe.each(['support_agent', 'admin'] as const)('%s and bans', (caller) => {
  const allowed = caller === 'admin'
  const refused = 'Only an admin can ban a user or lift a ban'

  it.each([
    ['active', 'banned'],
    ['banned', 'active'],
    ['banned', 'suspended'],
  ] as const)('changing %s to %s', async (from, to) => {
    const { targetId } = await setUp(caller, null)
    await testDb.update(users).set({ status: from }).where(eq(users.id, targetId))
    const attempt = updateUserStatus({ data: { userId: targetId, status: to } })
    await (allowed ? attempt : expect(attempt).rejects.toThrow(refused))
    const [user] = await testDb.select().from(users).where(eq(users.id, targetId))
    expect(user.status).toBe(allowed ? to : from)
  })
})

it('refuses to change your own status or a missing user', async () => {
  const { callerId } = await setUp('super_admin', null)
  await expect(updateUserStatus({ data: { userId: callerId, status: 'banned' } })).rejects.toThrow('your own status')
  await expect(updateUserStatus({ data: { userId: crypto.randomUUID(), status: 'banned' } })).rejects.toThrow(
    'User not found',
  )
})
