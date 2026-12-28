import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { authRequest, createUser, PASSWORD, signInAs, signOutLocally } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { requireAdmin } from './admin-session'
import { getAdminSession } from './auth.functions'
import { rateLimitBuckets, sessions, users } from './db/schema'

beforeAll(createTables)
beforeEach(signOutLocally)

const sessionsOf = (userId: string) => testDb.select().from(sessions).where(eq(sessions.userId, userId))

describe('sign-in', () => {
  it('works for an active admin', async () => {
    const user = await createUser({ adminRole: 'admin' })
    expect((await signInAs(user.email)).status).toBe(200)
    expect(await getAdminSession()).toEqual({
      user: { id: user.id, email: user.email, name: user.name, adminRole: 'admin' },
    })
  })

  it.each([
    ['suspended admin', { adminRole: 'admin', status: 'suspended' }],
    ['banned admin', { adminRole: 'admin', status: 'banned' }],
    ['deleted admin', { adminRole: 'admin', deletedAt: new Date() }],
    ['normal user', {}],
  ] as const)('refuses a %s exactly like a wrong password', async (_label, values) => {
    const user = await createUser(values)
    const refused = await signInAs(user.email)
    const wrongPassword = await signInAs(user.email, 'not-the-password')

    expect(refused.status).toBe(401)
    expect(refused.status).toBe(wrongPassword.status)
    expect(await refused.text()).toBe(await wrongPassword.text())
    expect(refused.headers.getSetCookie()).toEqual([])
    expect(await sessionsOf(user.id)).toHaveLength(0)
  })
})

describe('an open session', () => {
  it.each([
    ['suspended', { status: 'suspended' }],
    ['banned', { status: 'banned' }],
    ['deleted', { deletedAt: new Date() }],
    ['removed as admin', { adminRole: null }],
  ] as const)('stops working on the next request once the admin is %s', async (_label, change) => {
    const user = await createUser({ adminRole: 'super_admin' })
    await signInAs(user.email)
    await expect(requireAdmin('support_agent')).resolves.toMatchObject({ userId: user.id })

    await testDb.update(users).set(change).where(eq(users.id, user.id))
    await expect(requireAdmin('support_agent')).rejects.toThrow('Unauthorized')
  })

  it('stops working as soon as the session is deleted', async () => {
    const user = await createUser({ adminRole: 'admin' })
    await signInAs(user.email)
    await testDb.delete(sessions).where(eq(sessions.userId, user.id))
    await expect(requireAdmin('support_agent')).rejects.toThrow('Unauthorized')
  })

  it('ends on sign-out', async () => {
    const user = await createUser({ adminRole: 'admin' })
    await signInAs(user.email)
    expect((await authRequest('POST', '/sign-out')).status).toBe(200)
    expect(await sessionsOf(user.id)).toHaveLength(0)
  })
})

describe('auth endpoints', () => {
  const newAccount = { email: 'new@example.com', name: 'New', password: PASSWORD }

  it('refuse sign-up and create no user', async () => {
    expect((await authRequest('POST', '/sign-up/email', newAccount)).status).toBe(404)
    // The library must refuse it too, in case the route changes.
    const { auth } = await import('./auth')
    await expect(auth.api.signUpEmail({ body: newAccount })).rejects.toThrow()
    expect(await testDb.select().from(users).where(eq(users.email, newAccount.email))).toHaveLength(0)
  })

  it.each([
    ['POST', '/request-password-reset'],
    ['POST', '/reset-password'],
    ['POST', '/change-password'],
    ['POST', '/update-user'],
    ['POST', '/sign-in/social'],
    ['POST', '/sign-in/email/'],
    ['POST', '/get-session'],
    ['GET', '/list-sessions'],
    ['GET', '/verify-email'],
  ] as const)('%s %s is closed', async (method, path) => {
    expect((await authRequest(method, path)).status).toBe(404)
  })

  it.each([
    ['address', () => ['203.0.113.9', `${crypto.randomUUID()}@example.com`]],
    ['email', () => [crypto.randomUUID(), 'Target@example.com']],
  ] as const)('limit sign-in attempts per %s, counted in the database', async (_label, next) => {
    const attempt = () => {
      const [ip, email] = next()
      return authRequest('POST', '/sign-in/email', { email, password: 'x' }, ip)
    }
    for (let i = 0; i < 10; i++) expect((await attempt()).status).toBe(401)
    expect((await attempt()).status).toBe(429)
    // Every server instance reads the same counters.
    await testDb.delete(rateLimitBuckets)
    expect((await attempt()).status).toBe(401)
  })
})
