import { describe, expect, it } from 'vitest'

type ServerFn = { rawHandler: (data: unknown) => Promise<unknown> }

// Every server function is a public endpoint, whether or not a page uses it.
// Add a name here only if it is safe for someone who is not signed in.
// getSuccessHeadings returns text that users of the main app already see.
const PUBLIC = ['getAdminSession', 'getSuccessHeadings']

const modules = import.meta.glob<Record<string, unknown>>('./*.functions.ts', { eager: true })
const sources = import.meta.glob<string>('../**/*.{ts,tsx}', { eager: true, query: '?raw', import: 'default' })

const serverFns = Object.entries(modules).flatMap(([file, exports]) =>
  Object.entries(exports)
    .filter(([, value]) => typeof value === 'function' && 'rawHandler' in value)
    .map(([name, value]) => ({ file, name, fn: value as unknown as ServerFn })),
)

describe('server functions', () => {
  it('are all found by this test', () => {
    const inSource = Object.entries(sources)
      .filter(([file]) => !file.includes('/test/') && !file.endsWith('.test.ts'))
      .reduce((total, [, source]) => total + (source.match(/createServerFn\(/g)?.length ?? 0), 0)
    expect(inSource).toBeGreaterThan(100)
    expect(serverFns).toHaveLength(inSource)
  })

  it.each(serverFns.filter(({ name }) => !PUBLIC.includes(name)))(
    '$name refuses a caller who is not signed in',
    async ({ fn }) => {
      await expect(fn.rawHandler({})).rejects.toThrow(/^Unauthorized$/)
    },
  )
})
