import { env } from './env'

export const CRON_ENDPOINT = /^\/api\/cron\/[a-z0-9-]+$/

/**
 * The address of a job. Always on the main app, because the request carries CRON_SECRET: an
 * endpoint such as `@evil.example/x` would otherwise send it to another server.
 */
export function cronUrl(endpoint: string): string {
  if (!CRON_ENDPOINT.test(endpoint)) throw new Error('The endpoint must look like /api/cron/job-name')
  const base = new URL(env.THIRDNOD_URL)
  const url = new URL(endpoint, base)
  if (url.origin !== base.origin) throw new Error('The endpoint must be on the main app')
  return url.href
}
