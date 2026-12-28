import { sql } from 'drizzle-orm'
import { beforeAll, expect, it, vi } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { sendBulkNods } from './admin-bulk-nods.functions'
import { nods, rateLimitBuckets } from './db/schema'

const sendEmail = vi.hoisted(() => vi.fn(async () => ({ ok: true })))
vi.mock('./email', async (original) => ({ ...(await original<object>()), sendEmail }))

beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await createTables()
  await signInAs((await createUser({ adminRole: 'admin' })).email)
})

const nod = (id: string = crypto.randomUUID()) => ({
  id, recipientName: 'R', email: 'r@example.com', message: 'Hi', senderName: 'Thirdnod',
  theme: { backgroundId: null, swatchId: null, fontId: null },
})
const send = async (batchId: string, one = nod()) => (await sendBulkNods({ data: { batchId, nods: [one] } }))[0]
const setCount = (name: string, count: number) => testDb.execute(sql`update rate_limit_buckets set count = ${count} where name = ${name}`)

it('stops at 100 in a batch and 500 a day, without saving or emailing the extra ones', async () => {
  const batch = crypto.randomUUID()
  expect(await send(batch)).toMatchObject({ ok: true })
  await setCount('bulk-nods-batch', 99)
  const last = nod()
  expect(await send(batch, last)).toMatchObject({ ok: true })
  expect(await send(batch)).toMatchObject({ ok: false, error: 'A batch can have up to 100 nods' })
  // Trying one again that was already counted is still fine.
  expect(await send(batch, last)).toMatchObject({ ok: true })

  await setCount('bulk-nods-day', 499)
  expect(await send(crypto.randomUUID())).toMatchObject({ ok: true })
  expect((await send(crypto.randomUUID())).error).toContain('today’s limit of 500')
  expect(await testDb.select().from(nods)).toHaveLength(3)
  expect(sendEmail).toHaveBeenCalledTimes(3)

  // The next day.
  await testDb.update(rateLimitBuckets).set({ windowStartedAt: sql`now() - interval '25 hours'` })
  expect(await send(crypto.randomUUID())).toMatchObject({ ok: true })
})
