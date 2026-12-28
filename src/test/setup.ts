import { vi } from 'vitest'

// Outside the Start build, createServerFn has no server runtime. This stand-in keeps
// the validator and handler, so tests call the real code directly.
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    let validate = (data: unknown) => data
    const setValidator = (fn: (data: unknown) => unknown) => {
      validate = fn
      return builder
    }
    const builder = {
      validator: setValidator,
      inputValidator: setValidator,
      handler(fn: (ctx: { data: unknown }) => unknown) {
        return Object.assign(
          async (opts?: { data?: unknown }) => fn({ data: validate(opts?.data) }),
          { rawHandler: async (data: unknown) => fn({ data }) },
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

vi.mock('@/lib/db', async () => {
  const { testDb } = await import('./db')
  return { db: testDb }
})
