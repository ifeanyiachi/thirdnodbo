import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { logAdminAction } from '@/lib/admin-log'
import { readAdminSession } from '@/lib/admin-session'
import { describeError, toPublicError } from '@/lib/public-error'

// Start only adds this by itself when there is no start.ts. Don't remove it.
const csrf = createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' })

/** Covers every server function: hides internal errors, and logs refused actions. */
const errors = createMiddleware({ type: 'function' }).server(async ({ next, serverFnMeta }) => {
  try {
    return await next()
  } catch (error) {
    if (error instanceof Error && error.message === 'Insufficient permissions') {
      const session = await readAdminSession()
      if (session) {
        await logAdminAction(session.user.id, 'access_denied', 'server_function', serverFnMeta.name, {
          role: session.user.adminRole,
        })
      }
    }
    const publicError = toPublicError(error)
    if (publicError !== error) console.error(`[${serverFnMeta.name}]`, describeError(error))
    throw publicError
  }
})

export const startInstance = createStart(() => ({
  requestMiddleware: [csrf],
  functionMiddleware: [errors],
}))
