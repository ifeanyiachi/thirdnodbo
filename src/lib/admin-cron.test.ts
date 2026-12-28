import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import {
  createCronJob,
  deleteCronConnection,
  getCronConnections,
  saveCronConnection,
  triggerCronJob,
  updateCronJob,
} from './admin-cron.functions'
import { cronUrl } from './cron-url'
import { decryptFor } from './crypto'
import { adminActionLogs, cronJobs, platformSettings } from './db/schema'

const BAD_ENDPOINTS = [
  '@evil.example/x',
  '.evil.example/x',
  '//evil.example/api/cron/x',
  'https://evil.example/api/cron/x',
  '/api/cron/../admin/payments/refund',
  '/api/cron/x?next=https://evil.example',
  '/api/cron/x\n',
  '/api/users',
  '',
]
const job = { name: 'Test', slug: 'test', endpoint: '/api/cron/test', schedule: '0 0 * * *', provider: 'manual' as const }
const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response('ok'))

beforeAll(async () => {
  vi.stubGlobal('fetch', fetchMock)
  await createTables()
  await signInAs((await createUser({ adminRole: 'super_admin' })).email)
})

beforeEach(async () => {
  fetchMock.mockClear()
  await testDb.delete(cronJobs)
  await testDb.delete(platformSettings)
  await testDb.delete(adminActionLogs)
  await saveCronConnection({ data: { provider: 'general', general: { cronSecret: 'the-cron-secret' } } })
})

describe('job addresses', () => {
  it.each(BAD_ENDPOINTS)('refuse %j', async (endpoint) => {
    expect(() => cronUrl(endpoint)).toThrow()
    // Zod trims, so a trailing newline is cleaned up rather than refused.
    if (endpoint.trim() !== endpoint) return
    await expect(createCronJob({ data: { ...job, endpoint } })).rejects.toThrow()
    const { id } = await createCronJob({ data: job })
    await expect(updateCronJob({ data: { id, endpoint } })).rejects.toThrow()
  })

  it('send the secret only to the main app, and never through a redirect', async () => {
    const { id } = await createCronJob({ data: job })
    expect(await triggerCronJob({ data: { id } })).toMatchObject({ status: 'success' })
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('http://localhost:3000/api/cron/test', {
      method: 'GET',
      headers: { Authorization: 'Bearer the-cron-secret' },
      redirect: 'error',
    })
  })

  it('are checked again when a job runs, in case the row was changed another way', async () => {
    const [row] = await testDb.insert(cronJobs).values({ ...job, endpoint: '@evil.example/x' }).returning()
    await expect(triggerCronJob({ data: { id: row.id } })).rejects.toThrow('must look like')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('connections', () => {
  it('ignore an address from the browser', async () => {
    const general = { cronSecret: '••••••••', appUrl: 'https://evil.example' }
    await saveCronConnection({ data: { provider: 'general', general } })
    expect((await getCronConnections()).general.appUrl).toBe('http://localhost:3000')
    const [row] = await testDb.select().from(platformSettings)
    expect(Object.keys(row.value as object)).toEqual(['cronSecretEncrypted'])
    expect(decryptFor('cron.secret', (row.value as { cronSecretEncrypted: string }).cronSecretEncrypted)).toBe('the-cron-secret')
  })

  it('never save the mask as a secret', async () => {
    await expect(
      saveCronConnection({ data: { provider: 'upstash', upstash: { token: '••••••••' } } }),
    ).rejects.toThrow('Enter the secret')
  })

  it('refuse a Cloudflare account or worker that would change the address called', async () => {
    const cloudflare = { apiToken: 't', accountId: 'a'.repeat(32), workerName: 'worker' }
    await expect(
      saveCronConnection({ data: { provider: 'cloudflare', cloudflare: { ...cloudflare, workerName: '../../x' } } }),
    ).rejects.toThrow()
    await saveCronConnection({ data: { provider: 'cloudflare', cloudflare } })
  })

  it('are logged without the secret', async () => {
    await deleteCronConnection({ data: { provider: 'general' } })
    const logs = await testDb.select().from(adminActionLogs)
    expect(logs.map((l) => l.action).sort()).toEqual(['delete_cron_connection', 'save_cron_connection'])
    expect(JSON.stringify(logs)).not.toContain('the-cron-secret')
  })
})
