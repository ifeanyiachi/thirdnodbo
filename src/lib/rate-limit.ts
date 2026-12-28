import { sql } from 'drizzle-orm'
import { db } from './db'

export type RateLimitResult = {
  ok: boolean
  remaining: number
  resetAfterMs: number
}

type RateLimitOptions = {
  name: string
  key: string
  limit: number
  windowMs: number
}

/** Consume one fixed-window token in PostgreSQL across all server instances. */
export async function rateLimit(opts: RateLimitOptions): Promise<RateLimitResult> {
  if (opts.limit < 1 || opts.windowMs < 1) {
    throw new Error('Rate limit must have a positive limit and window')
  }

  const result = await db.execute(sql`
    WITH updated AS (
      INSERT INTO rate_limit_buckets
        ("name", "key", "window_started_at", "count", "created_at", "updated_at")
      VALUES (${opts.name}, ${opts.key}, now(), 1, now(), now())
      ON CONFLICT ("name", "key") DO UPDATE SET
        "count" = CASE
          WHEN rate_limit_buckets."window_started_at" + (${opts.windowMs} * interval '1 millisecond') <= now()
            THEN 1
          ELSE LEAST(rate_limit_buckets."count" + 1, 2147483647)
        END,
        "window_started_at" = CASE
          WHEN rate_limit_buckets."window_started_at" + (${opts.windowMs} * interval '1 millisecond') <= now()
            THEN now()
          ELSE rate_limit_buckets."window_started_at"
        END,
        "updated_at" = now()
      RETURNING "count", "window_started_at"
    )
    SELECT
      "count",
      GREATEST(
        0,
        CEIL(EXTRACT(EPOCH FROM (
          "window_started_at" + (${opts.windowMs} * interval '1 millisecond') - now()
        )) * 1000)
      )::int AS "reset_after_ms"
    FROM updated
  `)
  const [row] = result.rows

  const parsed = row as unknown as {
    count: number | string
    reset_after_ms: number | string
  }
  const count = Number(parsed.count)

  return {
    ok: count <= opts.limit,
    remaining: Math.max(0, opts.limit - count),
    resetAfterMs: Number(parsed.reset_after_ms),
  }
}

/**
 * Headers to read the client IP from, most trusted first. Only headers the
 * host overwrites are safe: on Vercel that is x-vercel-forwarded-for. On a VPS
 * behind Cloudflare set CLIENT_IP_HEADER=cf-connecting-ip (and firewall the
 * origin to Cloudflare IPs) so a client cannot spoof it.
 */
export function clientIpHeaders(): string[] {
  if (process.env.CLIENT_IP_HEADER) return [process.env.CLIENT_IP_HEADER.toLowerCase()]
  if (process.env.VERCEL) return ['x-vercel-forwarded-for', 'x-forwarded-for', 'x-real-ip']
  return ['x-forwarded-for', 'x-real-ip']
}

export function getClientIp(headers: Headers | Record<string, string>): string {
  const get = (key: string) =>
    headers instanceof Headers ? headers.get(key) : headers[key]

  for (const name of clientIpHeaders()) {
    const ip = get(name)?.split(',')[0]?.trim()
    if (ip) return ip
  }
  return 'unknown'
}

export function rateLimitByIp(
  request: Request,
  opts: Omit<RateLimitOptions, 'key'>,
) {
  return rateLimit({ ...opts, key: getClientIp(request.headers) })
}

export function rateLimitByHeaders(
  headers: Record<string, string> | Headers,
  opts: Omit<RateLimitOptions, 'key'>,
) {
  return rateLimit({ ...opts, key: getClientIp(headers) })
}

/** Forgets the attempts counted so far, after one of them succeeded. */
export async function clearRateLimit(name: string, key: string) {
  await db.execute(sql`DELETE FROM rate_limit_buckets WHERE "name" = ${name} AND "key" = ${key}`)
}
