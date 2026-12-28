import { beforeAll, describe, expect, it } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { adminGrantCredit, updateStoreCreditSettings } from './admin-store-credit.functions'
import { adminActionLogs, platformSettings, storeCreditTransactions } from './db/schema'

beforeAll(async () => {
  await createTables()
  await testDb.insert(platformSettings).values([
    { key: 'store_credit_max_balance', value: { amount: 500_000, currency: 'NGN' } },
    { key: 'gift_link_expiry_days', value: { days: 90 } },
  ])
})

const grant = (userId: string, amount: string, requestId: string = crypto.randomUUID()) =>
  adminGrantCredit({ data: { userId, amount, requestId, reason: 'Goodwill' } })

describe('giving store credit', () => {
  it('lets an admin give up to ₦10,000 at a time, and logs each one', async () => {
    const user = await createUser()
    await signInAs((await createUser({ adminRole: 'admin' })).email)
    await expect(grant(user.id, '10000.01')).rejects.toThrow('up to ₦10,000')
    expect((await grant(user.id, '10000')).balance).toBe('10000.00')
    // The limit is for each grant, not a total.
    expect((await grant(user.id, '10000.00')).balance).toBe('20000.00')
    const logs = (await testDb.select().from(adminActionLogs)).filter((l) => l.action === 'grant_store_credit')
    expect(logs.map((l) => (l.details as { amount: string }).amount)).toEqual(['10000.00', '10000.00'])
  })

  it('does not let an admin give any to themselves', async () => {
    const admin = await createUser({ adminRole: 'admin' })
    await signInAs(admin.email)
    await expect(grant(admin.id, '0.01')).rejects.toThrow('yourself')
  })

  it('lets a super admin give any amount, themselves included, up to the wallet limit', async () => {
    const superAdmin = await createUser({ adminRole: 'super_admin' })
    await signInAs(superAdmin.email)
    expect((await grant((await createUser()).id, '10000.01')).balance).toBe('10000.01')
    expect((await grant(superAdmin.id, '500000')).balance).toBe('500000.00')
    await expect(grant(superAdmin.id, '0.01')).rejects.toThrow('maximum wallet balance')
  })

  it('gives once when the same request is repeated', async () => {
    const user = await createUser()
    await signInAs((await createUser({ adminRole: 'admin' })).email)
    const requestId = crypto.randomUUID()
    await grant(user.id, '500', requestId)
    expect((await grant(user.id, '500', requestId)).balance).toBe('500.00')
    expect((await testDb.select().from(storeCreditTransactions)).filter((t) => t.referenceId === requestId)).toHaveLength(1)
  })
})

it('only a super admin can change the wallet limit', async () => {
  await signInAs((await createUser({ adminRole: 'admin' })).email)
  await expect(updateStoreCreditSettings({ data: { maxBalance: 9_000_000 } })).rejects.toThrow('Insufficient permissions')
  await expect(updateStoreCreditSettings({ data: { maxBalance: 9_000_000, expiryDays: 60 } })).rejects.toThrow('Insufficient')
  await updateStoreCreditSettings({ data: { expiryDays: 60 } })
  await signInAs((await createUser({ adminRole: 'super_admin' })).email)
  await updateStoreCreditSettings({ data: { maxBalance: 600_000 } })
  expect((await testDb.select().from(platformSettings)).map((s) => s.value)).toEqual(
    expect.arrayContaining([{ amount: 600_000, currency: 'NGN' }, { days: 60 }]),
  )
})
