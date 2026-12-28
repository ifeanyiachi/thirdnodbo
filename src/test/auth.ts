import { hashPassword } from 'better-auth/crypto'
import { readAdminSession } from '@/lib/admin-session'
import { accounts, users } from '@/lib/db/schema'
import { markSessionChecked } from '@/lib/services/admin-two-factor'
import { Route } from '@/routes/api/auth/$'
import { testDb } from './db'
import { requestHeaders } from './request'

export const PASSWORD = 'correct-horse-battery'
const ORIGIN = 'http://localhost:3109'

type Handler = (ctx: { request: Request }) => Promise<Response>
const handlers = (Route.options as unknown as { server: { handlers: Record<'GET' | 'POST', Handler> } })
  .server.handlers

// Hashing is slow on purpose, so do it once per test file.
const passwordHash = hashPassword(PASSWORD)

export async function createUser(values: Partial<typeof users.$inferInsert> = {}) {
  const [user] = await testDb
    .insert(users)
    .values({ email: `${crypto.randomUUID()}@example.com`, name: 'Test', ...values })
    .returning()
  await testDb.insert(accounts).values({
    userId: user.id,
    accountId: user.id,
    providerId: 'credential',
    password: await passwordHash,
  })
  return user
}

export function authRequest(method: 'GET' | 'POST', path: string, body?: unknown, ip: string = crypto.randomUUID()) {
  return handlers[method]({
    request: new Request(`${ORIGIN}/api/auth${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        origin: ORIGIN,
        'x-forwarded-for': ip,
        cookie: requestHeaders.current.get('cookie') ?? '',
      },
      ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : {}),
    }),
  })
}

export function signOutLocally() {
  requestHeaders.current = new Headers()
}

/**
 * Signs in through the real endpoint and uses its cookies for later calls. Also records a code
 * check, unless `code` is false, so most tests don't need an authenticator.
 */
export async function signInAs(email: string, password = PASSWORD, { code = true } = {}) {
  signOutLocally()
  const response = await authRequest('POST', '/sign-in/email', { email, password })
  if (response.ok) {
    const cookie = response.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
    requestHeaders.current = new Headers({ cookie })
    if (code) await markSessionChecked((await readAdminSession())!.sessionId)
  }
  return response
}
