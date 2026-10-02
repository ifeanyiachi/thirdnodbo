type RateLimitEntry = {
  count: number
  resetAt: number
}

const stores = new Map<string, Map<string, RateLimitEntry>>()

const CLEANUP_INTERVAL = 60_000
let lastCleanup = Date.now()

function cleanup(store: Map<string, RateLimitEntry>) {
  const now = Date.now()
  for (const [key, entry] of store) {
    if (entry.resetAt <= now) store.delete(key)
  }
}

function getStore(name: string): Map<string, RateLimitEntry> {
  let store = stores.get(name)
  if (!store) {
    store = new Map()
    stores.set(name, store)
  }
  if (Date.now() - lastCleanup > CLEANUP_INTERVAL) {
    lastCleanup = Date.now()
    for (const s of stores.values()) cleanup(s)
  }
  return store
}

export function rateLimit(opts: {
  name: string
  key: string
  limit: number
  windowMs: number
}): { ok: boolean; remaining: number } {
  const store = getStore(opts.name)
  const now = Date.now()
  const entry = store.get(opts.key)

  if (!entry || entry.resetAt <= now) {
    store.set(opts.key, { count: 1, resetAt: now + opts.windowMs })
    return { ok: true, remaining: opts.limit - 1 }
  }

  if (entry.count >= opts.limit) {
    return { ok: false, remaining: 0 }
  }

  entry.count++
  return { ok: true, remaining: opts.limit - entry.count }
}

export function rateLimitByIp(request: Request, opts: {
  name: string
  limit: number
  windowMs: number
}): { ok: boolean; remaining: number } {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    ?? request.headers.get('x-real-ip')
    ?? 'unknown'
  return rateLimit({ ...opts, key: ip })
}

export function rateLimitByHeaders(headers: Record<string, string> | Headers, opts: {
  name: string
  limit: number
  windowMs: number
}): { ok: boolean; remaining: number } {
  const get = (k: string) =>
    headers instanceof Headers ? headers.get(k) : headers[k]
  const ip = get('x-forwarded-for')?.split(',')[0]?.trim()
    ?? get('x-real-ip')
    ?? 'unknown'
  return rateLimit({ ...opts, key: ip })
}
