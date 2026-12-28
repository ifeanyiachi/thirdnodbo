import { vi } from 'vitest'

// Outside the Start build, createServerFn has no server runtime. This stand-in keeps
// the validator and handler, so tests call the real code directly.
vi.mock('@tanstack/react-start', () => ({
  createServerFn: ({ method }: { method: string }) => {
    let validate: ((data: unknown) => unknown) | null = null
    // A function, or a Zod schema.
    const setValidator = (check: ((data: unknown) => unknown) | { parse: (data: unknown) => unknown }) => {
      validate = typeof check === 'function' ? check : (data) => check.parse(data)
      return builder
    }
    const builder = {
      validator: setValidator,
      inputValidator: setValidator,
      handler(fn: (ctx: { data: unknown }) => unknown) {
        return Object.assign(
          async (opts?: { data?: unknown }) => fn({ data: validate ? validate(opts?.data) : opts?.data }),
          { method, validate, rawHandler: async (data: unknown) => fn({ data }) },
        )
      },
    }
    return builder
  },
}))

vi.mock('@tanstack/react-start/server', async () => {
  const { requestHeaders } = await import('./request')
  return { getRequestHeaders: () => requestHeaders.current }
})

vi.mock('@/lib/db/transaction', async () => {
  const { testDb } = await import('./db')
  return { withTransaction: (run: Parameters<typeof testDb.transaction>[0]) => testDb.transaction(run) }
})

vi.mock('@/lib/db', async () => {
  const { testDb } = await import('./db')
  return { db: testDb }
})
