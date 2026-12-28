import { eq, sql } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { authRequest, createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { requestHeaders } from '@/test/request'
import { saveAdminAiSettings } from './admin-ai-agent.functions'
import { changes } from './admin-log'
import { saveSmtpConfig } from './admin-settings.functions'
import { updateUserAdminRole } from './admin-users.functions'
import { adminActionLogs, platformSettings, users } from './db/schema'
import { describeError, toPublicError } from './public-error'

beforeAll(createTables)
beforeEach(async () => {
  await testDb.delete(adminActionLogs)
})

const logs = () => testDb.select().from(adminActionLogs)

describe('changes', () => {
  it('lists only what differs', () => {
    expect(
      changes(
        { price: '1000.00', name: 'Old', stock: 5, tags: ['a'], updatedAt: 1 },
        { price: '1000', name: 'New', stock: null, tags: ['a'], updatedAt: 2, skipped: undefined },
      ),
    ).toEqual({ name: { from: 'Old', to: 'New' }, stock: { from: 5, to: null } })
  })

  it('hides secrets, and shortens long text', () => {
    const result = changes(
      { passwordEncrypted: 'aaa', openrouterApiKey: null, maxTokens: 10 },
      { passwordEncrypted: 'bbb', openrouterApiKey: 'sk-1', apiToken: 'cf-1', maxTokens: 20, body: 'x'.repeat(1000) },
    )
    expect(JSON.stringify(result)).not.toMatch(/aaa|bbb|sk-1|cf-1/)
    expect(result).toMatchObject({
      passwordEncrypted: { from: '(hidden)', to: '(hidden)' },
      openrouterApiKey: { from: null, to: '(hidden)' },
      maxTokens: { from: 10, to: 20 },
    })
    expect(String(result.body.to)).toHaveLength(201)
  })
})

describe('errors shown to the browser', () => {
  it('keep our own messages and hide everything else', async () => {
    const ours = new Error('Order not found')
    expect(toPublicError(ours)).toBe(ours)
    const redirect = new Response(null, { status: 307 })
    expect(toPublicError(redirect)).toBe(redirect)

    const dbError = await testDb.execute(sql`select ${'private-value'} from missing_table`).catch((e: unknown) => e)
    const connection = Object.assign(new Error('connect ECONNREFUSED 10.0.0.5'), { code: 'ECONNREFUSED' })
    for (const error of [dbError, connection, new TypeError("reading 'x'")]) {
      expect((toPublicError(error) as Error).message).toBe('Something went wrong. Please try again.')
    }
    expect(JSON.stringify(describeError(dbError))).toContain('missing_table')
    expect(JSON.stringify(describeError(dbError))).not.toContain('private-value')
  })
})

describe('log entries', () => {
  it('record the address, and the old and new role', async () => {
    const target = await createUser({ adminRole: 'support_agent' })
    await signInAs((await createUser({ adminRole: 'super_admin' })).email)
    requestHeaders.current.set('x-forwarded-for', '203.0.113.7, 10.0.0.1')
    await testDb.delete(adminActionLogs)
    await updateUserAdminRole({ data: { userId: target.id, adminRole: 'admin' } })
    expect(await logs()).toMatchObject([
      { action: 'update_admin_role', ipAddress: '203.0.113.7', details: { adminRole: { from: 'support_agent', to: 'admin' } } },
    ])
  })

  it('record settings changes without the secret', async () => {
    await signInAs((await createUser({ adminRole: 'super_admin' })).email)
    await testDb.delete(adminActionLogs)
    const smtp = { host: 'a.example.com', port: 587, username: 'u', fromEmail: 'a@example.com', fromName: '', encryption: 'tls' as const }
    await saveSmtpConfig({ data: { ...smtp, password: 'smtp-secret' } })
    await saveSmtpConfig({ data: { ...smtp, host: 'b.example.com', password: 'smtp-secret-2' } })
    await saveAdminAiSettings({ data: { openrouterApiKey: 'sk-secret', temperature: 0.5 } })
    const all = await logs()
    expect(all.find((l) => JSON.stringify(l.details).includes('b.example.com'))?.details).toEqual({
      host: { from: 'a.example.com', to: 'b.example.com' },
      passwordEncrypted: { from: '(hidden)', to: '(hidden)' },
    })
    expect(JSON.stringify(all)).not.toMatch(/smtp-secret|sk-secret/)
    const [stored] = await testDb.select().from(platformSettings)
    expect(JSON.stringify(all)).not.toContain((stored.value as { passwordEncrypted: string }).passwordEncrypted)
  })

  it('are saved with the change or not at all', async () => {
    const target = await createUser({ adminRole: 'support_agent' })
    await signInAs((await createUser({ adminRole: 'super_admin' })).email)
    await testDb.execute(sql`alter table admin_action_logs add constraint no_logs check (action <> 'update_admin_role')`)
    try {
      await expect(updateUserAdminRole({ data: { userId: target.id, adminRole: 'super_admin' } })).rejects.toThrow()
    } finally {
      await testDb.execute(sql`alter table admin_action_logs drop constraint no_logs`)
    }
    const [after] = await testDb.select().from(users).where(eq(users.id, target.id))
    expect(after.adminRole).toBe('support_agent')
  })

  it('record sign-ins, and failed ones for real admins only', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const admin = await createUser({ adminRole: 'admin' })
    const banned = await createUser({ adminRole: 'admin', status: 'banned' })
    const user = await createUser()
    await signInAs(admin.email)
    await signInAs(admin.email, 'wrong')
    await signInAs(banned.email)
    await signInAs(user.email)
    await authRequest('POST', '/sign-in/email', { email: 'nobody@example.com', password: 'x' })
    expect((await logs()).map((l) => [l.adminId, l.action]).sort()).toEqual(
      [
        [admin.id, 'sign_in_password'],
        [admin.id, 'sign_in_failed'],
        [banned.id, 'sign_in_failed'],
      ].sort(),
    )
  })
})
