import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, asc } from 'drizzle-orm'
import { requireAdmin } from './admin-session'
import { changes, insertAdminLog, logAdminAction } from './admin-log'
import { db } from './db'
import { cronJobs, platformSettings } from './db/schema'
import { decryptFor, encryptFor, type SecretPurpose } from './crypto'
import { CRON_ENDPOINT, cronUrl } from './cron-url'
import { withTransaction } from './db/transaction'
import { env } from './env'
import {
  generateWranglerCronConfig,
  cfListCronTriggers,
  cfUpdateCronTriggers,
  qstashListSchedules,
  syncJobToQStash,
  qstashDeleteSchedule,
} from './cron-providers'

// --- Provider Connection Helpers ---

const PASSWORD_MASK = '••••••••'

type CloudflareConfig = {
  apiTokenEncrypted: string
  accountId: string
  workerName: string
}

type UpstashConfig = {
  tokenEncrypted: string
}

type GeneralCronConfig = {
  cronSecretEncrypted: string
}

const text = (max: number) => z.string().trim().min(1).max(max)
const endpointSchema = z.string().trim().regex(CRON_ENDPOINT, 'Must look like /api/cron/job-name')
const slugSchema = z.string().trim().regex(/^[a-z0-9-]{1,100}$/, 'Use lowercase letters, numbers and hyphens')
const providerSchema = z.enum(['cloudflare', 'upstash', 'manual'])
const jobIdSchema = z.object({ id: z.uuid() })
const connectionSchema = z.object({ provider: z.enum(['cloudflare', 'upstash', 'general']) })

/** The saved secret when the form still shows the mask, or the new one encrypted. */
function keepOrEncrypt(purpose: SecretPurpose, input: string, saved: string | undefined): string {
  if (input !== PASSWORD_MASK) return encryptFor(purpose, input)
  if (!saved) throw new Error('Enter the secret')
  return saved
}

async function getDbSetting<T>(key: string): Promise<T | null> {
  const [row] = await db
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, key))
    .limit(1)
  return row ? (row.value as T) : null
}

/** Saves or removes a connection together with its log entry. */
async function writeConnection(
  userId: string,
  provider: 'cloudflare' | 'upstash' | 'general',
  value: Record<string, unknown> | null,
  description?: string,
) {
  const key = `cron_${provider}`
  await withTransaction(async (tx) => {
    const [before] = await tx
      .select({ value: platformSettings.value })
      .from(platformSettings)
      .where(eq(platformSettings.key, key))
      .limit(1)
    if (value) {
      await tx
        .insert(platformSettings)
        .values({ key, value, description })
        .onConflictDoUpdate({ target: platformSettings.key, set: { value, updatedAt: new Date() } })
    } else {
      await tx.delete(platformSettings).where(eq(platformSettings.key, key))
    }
    await insertAdminLog(tx, userId, value ? 'save_cron_connection' : 'delete_cron_connection', 'platform_setting', key, {
      provider,
      ...(value ? changes(before?.value as object, value) : {}),
    })
  })
}

async function resolveCloudflareCredentials(): Promise<{
  apiToken: string
  accountId: string
  workerName: string
  source: 'db' | 'env'
} | null> {
  const dbConfig = await getDbSetting<CloudflareConfig>('cron_cloudflare')
  if (dbConfig?.apiTokenEncrypted && dbConfig.accountId && dbConfig.workerName) {
    return {
      apiToken: decryptFor('cron.cloudflare-token', dbConfig.apiTokenEncrypted),
      accountId: dbConfig.accountId,
      workerName: dbConfig.workerName,
      source: 'db',
    }
  }
  if (env.CF_API_TOKEN && env.CF_ACCOUNT_ID && env.CF_WORKER_NAME) {
    return {
      apiToken: env.CF_API_TOKEN,
      accountId: env.CF_ACCOUNT_ID,
      workerName: env.CF_WORKER_NAME,
      source: 'env',
    }
  }
  return null
}

async function resolveUpstashCredentials(): Promise<{
  token: string
  source: 'db' | 'env'
} | null> {
  const dbConfig = await getDbSetting<UpstashConfig>('cron_upstash')
  if (dbConfig?.tokenEncrypted) {
    return { token: decryptFor('cron.qstash-token', dbConfig.tokenEncrypted), source: 'db' }
  }
  if (env.QSTASH_TOKEN) {
    return { token: env.QSTASH_TOKEN, source: 'env' }
  }
  return null
}

async function resolveCronSecret(): Promise<string | null> {
  const dbConfig = await getDbSetting<GeneralCronConfig>('cron_general')
  if (dbConfig?.cronSecretEncrypted) return decryptFor('cron.secret', dbConfig.cronSecretEncrypted)
  return env.CRON_SECRET ?? null
}

const SYSTEM_CRON_JOBS = [
  {
    name: 'Group Nudges',
    slug: 'group-nudges',
    description:
      'Sends email nudges to group nod contributors who have not yet submitted. Nudges at 3 days before, 1 day before, and after deadline. Throttled to one per contributor per 24 hours.',
    endpoint: '/api/cron/group-nudges',
    schedule: '0 */6 * * *',
    provider: 'cloudflare' as const,
  },
  {
    name: 'Streak Reminder',
    slug: 'streak-reminder',
    description:
      'Finds members with 2+ week recognition streaks whose last activity was 5-6 days ago. Sends in-app notification and email warning their streak is at risk. Capped to one reminder per user per 7 days.',
    endpoint: '/api/cron/streak-reminder',
    schedule: '0 14 * * *',
    provider: 'cloudflare' as const,
  },
  {
    name: 'Award Cycles',
    slug: 'award-cycles',
    description:
      'Manages award program lifecycle: transitions expired nomination periods, closes expired voting, auto-selects winners, and sends vote reminders 24h before deadline.',
    endpoint: '/api/cron/award-cycles',
    schedule: '0 * * * *',
    provider: 'cloudflare' as const,
  },
  {
    name: 'Highlight Publish',
    slug: 'highlight-publish',
    description:
      'Publishes highlights whose scheduled time has passed. Awards points to recipients, creates transactions, and sends notification emails.',
    endpoint: '/api/cron/highlight-publish',
    schedule: '*/5 * * * *',
    provider: 'manual' as const,
  },
  {
    name: 'Highlight Budget Reset',
    slug: 'highlight-budget-reset',
    description:
      'Resets the monthly highlight budget counter to 0 for all workspaces with a monthly highlight budget.',
    endpoint: '/api/cron/highlight-budget-reset',
    schedule: '0 0 1 * *',
    provider: 'manual' as const,
  },
  {
    name: 'Highlight Unpin',
    slug: 'highlight-unpin',
    description:
      'Removes pinned flag from highlights whose pinnedUntil date has passed.',
    endpoint: '/api/cron/highlight-unpin',
    schedule: '0 * * * *',
    provider: 'manual' as const,
  },
  {
    name: 'Milestones',
    slug: 'milestones',
    description:
      'Processes birthday and work anniversary milestones for active workspaces. Auto-posts nods, notifies managers/teams, handles advance notice and pile-on cards, awards milestone points.',
    endpoint: '/api/cron/milestones',
    schedule: '0 8 * * *',
    provider: 'manual' as const,
  },
  {
    name: 'Expiry Notifications',
    slug: 'expiry-notifications',
    description:
      'Sends expiry-related emails: 30-day warnings for store credits and unclaimed gift links, and notifications when credits/gift links actually expire.',
    endpoint: '/api/cron/expiry-notifications',
    schedule: '0 9 * * *',
    provider: 'manual' as const,
  },
  {
    name: 'Credit Expiry',
    slug: 'credit-expiry',
    description:
      'Debits expired store credit transactions from user wallets and creates expired transaction records.',
    endpoint: '/api/cron/credit-expiry',
    schedule: '0 0 * * *',
    provider: 'manual' as const,
  },
  {
    name: 'Gift Link Expiry',
    slug: 'gift-link-expiry',
    description: 'Expires unclaimed gift links past their expiration date.',
    endpoint: '/api/cron/gift-link-expiry',
    schedule: '0 0 * * *',
    provider: 'manual' as const,
  },
  {
    name: 'Stale Orders',
    slug: 'stale-orders',
    description:
      'Cancels orders pending for more than 30 minutes. Restores stock, reverses discount usage, marks payments as failed, and refunds store credit.',
    endpoint: '/api/cron/stale-orders',
    schedule: '*/10 * * * *',
    provider: 'manual' as const,
  },
  {
    name: 'Event Queue Processor',
    slug: 'process-queue',
    description:
      'Processes the scheduled event queue. Picks up due events (stale orders, highlight publish/unpin, credit/gift link expiry) and dispatches to handlers. Replaces high-frequency polling crons with event-driven processing.',
    endpoint: '/api/cron/process-queue',
    schedule: '*/5 * * * *',
    provider: 'manual' as const,
  },
  {
    name: 'Points Allowance',
    slug: 'points',
    description:
      'Grants points allowances to workspace members whose current period has expired (monthly, quarterly, or annual). Resets allowance and logs transactions.',
    endpoint: '/api/cron/points',
    schedule: '0 1 1 * *',
    provider: 'manual' as const,
  },
]

export const getCronJobs = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')
    const rows = await db
      .select()
      .from(cronJobs)
      .orderBy(asc(cronJobs.isSystem), asc(cronJobs.name))
    return { items: rows }
  },
)

export const seedSystemCronJobs = createServerFn({ method: 'POST' }).handler(
  async () => {
    const { userId } = await requireAdmin('admin')

    let created = 0
    let skipped = 0

    for (const job of SYSTEM_CRON_JOBS) {
      const existing = await db
        .select({ id: cronJobs.id })
        .from(cronJobs)
        .where(eq(cronJobs.slug, job.slug))
        .limit(1)

      if (existing.length > 0) {
        skipped++
        continue
      }

      await db.insert(cronJobs).values({
        ...job,
        isSystem: true,
        isEnabled: true,
      })
      created++
    }

    await logAdminAction(userId, 'seed_cron_jobs', 'cron_jobs', null, {
      created,
      skipped,
    })

    return { created, skipped, total: SYSTEM_CRON_JOBS.length }
  },
)

const createCronJobSchema = z.object({
  name: text(100),
  slug: slugSchema,
  description: z.string().trim().max(1000).optional(),
  endpoint: endpointSchema,
  schedule: text(100),
  timezone: text(50).optional(),
  provider: providerSchema,
})

export const createCronJob = createServerFn({ method: 'POST' })
  .validator((input: z.input<typeof createCronJobSchema>) => createCronJobSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const existing = await db
      .select({ id: cronJobs.id })
      .from(cronJobs)
      .where(eq(cronJobs.slug, data.slug))
      .limit(1)

    if (existing.length > 0) {
      throw new Error(`A cron job with slug "${data.slug}" already exists`)
    }

    const [row] = await db
      .insert(cronJobs)
      .values({
        name: data.name,
        slug: data.slug,
        description: data.description ?? null,
        endpoint: data.endpoint,
        schedule: data.schedule,
        timezone: data.timezone ?? 'UTC',
        provider: data.provider,
        isSystem: false,
        isEnabled: true,
      })
      .returning()

    await logAdminAction(userId, 'create_cron_job', 'cron_jobs', row.id, {
      slug: data.slug,
      endpoint: data.endpoint,
      schedule: data.schedule,
    })

    return row
  })

const updateCronJobSchema = createCronJobSchema.omit({ slug: true }).partial().extend({ id: z.uuid() })

export const updateCronJob = createServerFn({ method: 'POST' })
  .validator((input: z.input<typeof updateCronJobSchema>) => updateCronJobSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const { id, ...updates } = data
    const cleanUpdates: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(updates)) {
      if (val !== undefined) cleanUpdates[key] = val
    }

    if (Object.keys(cleanUpdates).length === 0) {
      throw new Error('No fields to update')
    }

    cleanUpdates.updatedAt = new Date()

    const [before] = await db.select().from(cronJobs).where(eq(cronJobs.id, id)).limit(1)
    const [row] = await db
      .update(cronJobs)
      .set(cleanUpdates)
      .where(eq(cronJobs.id, id))
      .returning()

    if (!row) throw new Error('Cron job not found')

    await logAdminAction(userId, 'update_cron_job', 'cron_jobs', id, {
      slug: row.slug,
      ...changes(before, cleanUpdates),
    })

    return row
  })

export const toggleCronJob = createServerFn({ method: 'POST' })
  .validator((input: { id: string; isEnabled: boolean }) =>
    jobIdSchema.extend({ isEnabled: z.boolean() }).parse(input),
  )
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const [row] = await db
      .update(cronJobs)
      .set({ isEnabled: data.isEnabled, updatedAt: new Date() })
      .where(eq(cronJobs.id, data.id))
      .returning()

    if (!row) throw new Error('Cron job not found')

    await logAdminAction(
      userId,
      data.isEnabled ? 'enable_cron_job' : 'disable_cron_job',
      'cron_jobs',
      data.id,
      { slug: row.slug },
    )

    return row
  })

export const deleteCronJob = createServerFn({ method: 'POST' })
  .validator((input: { id: string }) => jobIdSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const [job] = await db
      .select({ id: cronJobs.id, isSystem: cronJobs.isSystem, slug: cronJobs.slug })
      .from(cronJobs)
      .where(eq(cronJobs.id, data.id))
      .limit(1)

    if (!job) throw new Error('Cron job not found')
    if (job.isSystem) throw new Error('System cron jobs cannot be deleted')

    await db.delete(cronJobs).where(eq(cronJobs.id, data.id))

    await logAdminAction(userId, 'delete_cron_job', 'cron_jobs', data.id, {
      slug: job.slug,
    })

    return { deleted: true }
  })

export const triggerCronJob = createServerFn({ method: 'POST' })
  .validator((input: { id: string }) => jobIdSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const [job] = await db
      .select()
      .from(cronJobs)
      .where(eq(cronJobs.id, data.id))
      .limit(1)

    if (!job) throw new Error('Cron job not found')

    const url = cronUrl(job.endpoint)
    const cronSecret = await resolveCronSecret()
    if (!cronSecret) throw new Error('Cron secret missing. Add it in Connections or set CRON_SECRET.')

    await db
      .update(cronJobs)
      .set({ lastRunAt: new Date(), lastRunStatus: 'running', updatedAt: new Date() })
      .where(eq(cronJobs.id, data.id))

    const startTime = Date.now()

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${cronSecret}` },
        // A redirect could lead off the main app.
        redirect: 'error',
      })

      const durationMs = Date.now() - startTime
      const status = res.ok ? 'success' : 'failure'
      const error = res.ok ? null : `HTTP ${res.status}: ${(await res.text().catch(() => 'Unknown error')).slice(0, 500)}`

      await db
        .update(cronJobs)
        .set({
          lastRunStatus: status,
          lastRunDurationMs: durationMs,
          lastRunError: error,
          updatedAt: new Date(),
        })
        .where(eq(cronJobs.id, data.id))

      await logAdminAction(userId, 'trigger_cron_job', 'cron_jobs', data.id, {
        slug: job.slug,
        status,
        durationMs,
      })

      return { status, durationMs, error }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      const durationMs = Date.now() - startTime
      await db
        .update(cronJobs)
        .set({
          lastRunStatus: 'failure',
          lastRunDurationMs: durationMs,
          lastRunError: message,
          updatedAt: new Date(),
        })
        .where(eq(cronJobs.id, data.id))

      throw new Error(`Failed to trigger cron job: ${message}`, { cause: err })
    }
  })

// --- Provider Sync ---

export const getCloudflareCronConfig = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('admin')
    const rows = await db
      .select()
      .from(cronJobs)
      .where(eq(cronJobs.provider, 'cloudflare'))
    const config = generateWranglerCronConfig(rows)
    return { config }
  },
)

export const getCloudflareTriggers = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('admin')
    const creds = await resolveCloudflareCredentials()
    if (!creds) {
      throw new Error('Cloudflare not configured. Add credentials in Connections or set CF_API_TOKEN, CF_ACCOUNT_ID, CF_WORKER_NAME env vars.')
    }
    const triggers = await cfListCronTriggers(creds.apiToken, creds.accountId, creds.workerName)
    return { triggers }
  },
)

export const syncAllToCloudflare = createServerFn({ method: 'POST' }).handler(
  async () => {
    const { userId } = await requireAdmin('admin')
    const creds = await resolveCloudflareCredentials()
    if (!creds) {
      throw new Error('Cloudflare not configured. Add credentials in Connections or set CF_API_TOKEN, CF_ACCOUNT_ID, CF_WORKER_NAME env vars.')
    }

    const rows = await db
      .select()
      .from(cronJobs)
      .where(eq(cronJobs.provider, 'cloudflare'))

    const schedules = rows
      .filter((r) => r.isEnabled)
      .map((r) => ({ cron: r.schedule }))

    const triggers = await cfUpdateCronTriggers(creds.apiToken, creds.accountId, creds.workerName, schedules)

    await logAdminAction(userId, 'sync_cloudflare', 'cron_jobs', null, {
      synced: schedules.length,
      triggers: triggers.length,
    })

    return { synced: schedules.length, triggers }
  },
)

export const getQStashSchedules = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('admin')
    const creds = await resolveUpstashCredentials()
    if (!creds) throw new Error('Upstash QStash not configured. Add credentials in Connections or set QSTASH_TOKEN env var.')
    const schedules = await qstashListSchedules(creds.token)
    return { schedules }
  },
)

export const syncAllToQStash = createServerFn({ method: 'POST' }).handler(
  async () => {
    const { userId } = await requireAdmin('admin')
    const upstashCreds = await resolveUpstashCredentials()
    if (!upstashCreds) throw new Error('Upstash QStash not configured. Add credentials in Connections or set QSTASH_TOKEN env var.')
    const cronSecret = await resolveCronSecret()
    if (!cronSecret) throw new Error('Cron secret missing. Add it in Connections or set CRON_SECRET.')
    const token = upstashCreds.token

    const rows = await db
      .select()
      .from(cronJobs)
      .where(eq(cronJobs.provider, 'upstash'))

    const existing = await qstashListSchedules(token)

    const results: { slug: string; action: string; error?: string }[] = []

    for (const row of rows) {
      try {
        const result = await syncJobToQStash(
          token,
          cronUrl(row.endpoint),
          {
            slug: row.slug,
            endpoint: row.endpoint,
            schedule: row.schedule,
            timezone: row.timezone,
            isEnabled: row.isEnabled,
            metadata: row.metadata,
          },
          cronSecret,
          existing,
        )
        results.push({ slug: row.slug, action: result.action })

        if (result.scheduleId) {
          await db
            .update(cronJobs)
            .set({
              metadata: { qstashScheduleId: result.scheduleId },
              updatedAt: new Date(),
            })
            .where(eq(cronJobs.id, row.id))
        }
      } catch (err) {
        results.push({ slug: row.slug, action: 'error', error: err instanceof Error ? err.message : String(err) })
      }
    }

    // Clean up QStash schedules for jobs no longer set to upstash provider
    const managedSlugs = new Set(rows.map((r) => r.slug))
    for (const sched of existing) {
      if (!managedSlugs.has(sched.scheduleId)) continue
    }

    await logAdminAction(userId, 'sync_qstash', 'cron_jobs', null, {
      synced: results.length,
      results,
    })

    return { results }
  },
)

export const syncOneToQStash = createServerFn({ method: 'POST' })
  .validator((input: { id: string }) => jobIdSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')
    const upstashCreds = await resolveUpstashCredentials()
    if (!upstashCreds) throw new Error('Upstash QStash not configured. Add credentials in Connections or set QSTASH_TOKEN env var.')
    const cronSecret = await resolveCronSecret()
    if (!cronSecret) throw new Error('Cron secret missing. Add it in Connections or set CRON_SECRET.')
    const token = upstashCreds.token

    const [job] = await db
      .select()
      .from(cronJobs)
      .where(eq(cronJobs.id, data.id))
      .limit(1)

    if (!job) throw new Error('Cron job not found')
    if (job.provider !== 'upstash') throw new Error('Job is not configured for Upstash')

    const existing = await qstashListSchedules(token)
    const result = await syncJobToQStash(
      token,
      cronUrl(job.endpoint),
      {
        slug: job.slug,
        endpoint: job.endpoint,
        schedule: job.schedule,
        timezone: job.timezone,
        isEnabled: job.isEnabled,
        metadata: (job.metadata ?? {}) as Record<string, string | number | boolean | null>,
      },
      cronSecret,
      existing,
    )

    if (result.scheduleId) {
      await db
        .update(cronJobs)
        .set({
          metadata: { qstashScheduleId: result.scheduleId },
          updatedAt: new Date(),
        })
        .where(eq(cronJobs.id, data.id))
    }

    await logAdminAction(userId, 'sync_qstash_job', 'cron_jobs', data.id, {
      slug: job.slug,
      action: result.action,
    })

    return { action: result.action, scheduleId: result.scheduleId }
  })

export const removeFromQStash = createServerFn({ method: 'POST' })
  .validator((input: { id: string }) => jobIdSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')
    const upstashCreds = await resolveUpstashCredentials()
    if (!upstashCreds) throw new Error('Upstash QStash not configured.')
    const token = upstashCreds.token

    const [job] = await db
      .select()
      .from(cronJobs)
      .where(eq(cronJobs.id, data.id))
      .limit(1)

    if (!job) throw new Error('Cron job not found')

    const scheduleId =
      (job.metadata as Record<string, unknown>)?.qstashScheduleId as string | undefined
    const idToDelete = scheduleId ?? job.slug

    await qstashDeleteSchedule(token, idToDelete)

    await db
      .update(cronJobs)
      .set({ metadata: {}, updatedAt: new Date() })
      .where(eq(cronJobs.id, data.id))

    await logAdminAction(userId, 'remove_qstash_job', 'cron_jobs', data.id, {
      slug: job.slug,
      scheduleId: idToDelete,
    })

    return { removed: true }
  })

// --- Provider Connections CRUD ---

export const getCronConnections = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('admin')

    const cfConfig = await getDbSetting<CloudflareConfig>('cron_cloudflare')
    const upstashConfig = await getDbSetting<UpstashConfig>('cron_upstash')
    const generalConfig = await getDbSetting<GeneralCronConfig>('cron_general')

    return {
      cloudflare: {
        configured: !!(cfConfig?.apiTokenEncrypted && cfConfig.accountId && cfConfig.workerName),
        source: cfConfig?.apiTokenEncrypted ? 'db' as const : (env.CF_API_TOKEN ? 'env' as const : null),
        accountId: cfConfig?.accountId ?? env.CF_ACCOUNT_ID ?? '',
        workerName: cfConfig?.workerName ?? env.CF_WORKER_NAME ?? '',
        hasToken: !!(cfConfig?.apiTokenEncrypted || env.CF_API_TOKEN),
        envConfigured: !!(env.CF_API_TOKEN && env.CF_ACCOUNT_ID && env.CF_WORKER_NAME),
      },
      upstash: {
        configured: !!(upstashConfig?.tokenEncrypted || env.QSTASH_TOKEN),
        source: upstashConfig?.tokenEncrypted ? 'db' as const : (env.QSTASH_TOKEN ? 'env' as const : null),
        hasToken: !!(upstashConfig?.tokenEncrypted || env.QSTASH_TOKEN),
        envConfigured: !!env.QSTASH_TOKEN,
      },
      general: {
        configured: !!(generalConfig?.cronSecretEncrypted || env.CRON_SECRET),
        source: generalConfig?.cronSecretEncrypted ? 'db' as const : (env.CRON_SECRET ? 'env' as const : null),
        // Not editable: requests to it carry the secret.
        appUrl: env.THIRDNOD_URL,
        hasCronSecret: !!(generalConfig?.cronSecretEncrypted || env.CRON_SECRET),
        envConfigured: !!env.CRON_SECRET,
      },
    }
  },
)

const saveConnectionSchema = z.discriminatedUnion('provider', [
  z.object({
    provider: z.literal('cloudflare'),
    cloudflare: z.object({
      apiToken: text(500),
      accountId: z.string().trim().regex(/^[a-f0-9]{32}$/i, 'Must be 32 letters and numbers'),
      workerName: z.string().trim().regex(/^[a-z0-9_-]{1,63}$/i, 'Use letters, numbers, hyphens and underscores'),
    }),
  }),
  z.object({ provider: z.literal('upstash'), upstash: z.object({ token: text(2000) }) }),
  z.object({ provider: z.literal('general'), general: z.object({ cronSecret: text(500) }) }),
])

export const saveCronConnection = createServerFn({ method: 'POST' })
  .validator((input: z.input<typeof saveConnectionSchema>) => saveConnectionSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('super_admin', { recentCode: true })

    if (data.provider === 'cloudflare') {
      const existing = await getDbSetting<CloudflareConfig>('cron_cloudflare')
      await writeConnection(userId, 'cloudflare', {
        apiTokenEncrypted: keepOrEncrypt('cron.cloudflare-token', data.cloudflare.apiToken, existing?.apiTokenEncrypted),
        accountId: data.cloudflare.accountId,
        workerName: data.cloudflare.workerName,
      } satisfies CloudflareConfig, 'Cloudflare Workers cron trigger credentials')
    } else if (data.provider === 'upstash') {
      const existing = await getDbSetting<UpstashConfig>('cron_upstash')
      await writeConnection(userId, 'upstash', {
        tokenEncrypted: keepOrEncrypt('cron.qstash-token', data.upstash.token, existing?.tokenEncrypted),
      } satisfies UpstashConfig, 'Upstash QStash API credentials')
    } else {
      const existing = await getDbSetting<GeneralCronConfig>('cron_general')
      await writeConnection(userId, 'general', {
        cronSecretEncrypted: keepOrEncrypt('cron.secret', data.general.cronSecret, existing?.cronSecretEncrypted),
      } satisfies GeneralCronConfig, 'Secret sent with cron requests to the main app')
    }

    return { ok: true }
  })

export const deleteCronConnection = createServerFn({ method: 'POST' })
  .validator((input: z.input<typeof connectionSchema>) => connectionSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('super_admin', { recentCode: true })
    await writeConnection(userId, data.provider, null)
    return { ok: true }
  })

export const testCronConnection = createServerFn({ method: 'POST' })
  .validator((input: z.input<typeof connectionSchema>) => connectionSchema.parse(input))
  .handler(async ({ data }) => {
    await requireAdmin('super_admin')

    if (data.provider === 'cloudflare') {
      const creds = await resolveCloudflareCredentials()
      if (!creds) return { ok: false, error: 'Not configured' }
      try {
        const triggers = await cfListCronTriggers(creds.apiToken, creds.accountId, creds.workerName)
        return { ok: true, detail: `Connected. ${triggers.length} trigger(s) found.` }
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) }
      }
    }

    if (data.provider === 'upstash') {
      const creds = await resolveUpstashCredentials()
      if (!creds) return { ok: false, error: 'Not configured' }
      try {
        const schedules = await qstashListSchedules(creds.token)
        return { ok: true, detail: `Connected. ${schedules.length} schedule(s) found.` }
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) }
      }
    }

    if (data.provider === 'general') {
      const cronSecret = await resolveCronSecret()
      if (!cronSecret) return { ok: false, error: 'Not configured' }
      try {
        const res = await fetch(new URL('/api/health', env.THIRDNOD_URL), {
          redirect: 'error',
          method: 'GET',
          headers: { Authorization: `Bearer ${cronSecret}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) return { ok: true, detail: `App reachable at ${env.THIRDNOD_URL}` }
        return { ok: true, detail: `App responded with HTTP ${res.status} (auth may differ for health endpoint)` }
      } catch (err) {
        return { ok: false, error: `Cannot reach ${env.THIRDNOD_URL}: ${err instanceof Error ? err.message : String(err)}` }
      }
    }

    return { ok: false, error: 'Unknown provider' }
  })
