import { createServerFn } from '@tanstack/react-start'
import { eq, asc } from 'drizzle-orm'
import { requireAdmin } from './auth.functions'
import { logAdminAction } from './admin-audit.functions'
import { db } from './db'
import { cronJobs, platformSettings } from './db/schema'
import { encrypt } from './crypto'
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
  appUrl: string
}

async function getDbSetting<T>(key: string): Promise<T | null> {
  const [row] = await db
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, key))
    .limit(1)
  return row ? (row.value as T) : null
}

async function upsertDbSetting(key: string, value: unknown, description: string) {
  const [existing] = await db
    .select({ id: platformSettings.id })
    .from(platformSettings)
    .where(eq(platformSettings.key, key))
    .limit(1)

  if (existing) {
    await db
      .update(platformSettings)
      .set({ value, updatedAt: new Date() })
      .where(eq(platformSettings.key, key))
  } else {
    await db.insert(platformSettings).values({ key, value, description })
  }
}

async function resolveCloudflareCredentials(): Promise<{
  apiToken: string
  accountId: string
  workerName: string
  source: 'db' | 'env'
} | null> {
  const { decrypt } = await import('./crypto')
  const dbConfig = await getDbSetting<CloudflareConfig>('cron_cloudflare')
  if (dbConfig?.apiTokenEncrypted && dbConfig.accountId && dbConfig.workerName) {
    return {
      apiToken: decrypt(dbConfig.apiTokenEncrypted),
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
  const { decrypt } = await import('./crypto')
  const dbConfig = await getDbSetting<UpstashConfig>('cron_upstash')
  if (dbConfig?.tokenEncrypted) {
    return { token: decrypt(dbConfig.tokenEncrypted), source: 'db' }
  }
  if (env.QSTASH_TOKEN) {
    return { token: env.QSTASH_TOKEN, source: 'env' }
  }
  return null
}

async function resolveGeneralCredentials(): Promise<{
  cronSecret: string
  appUrl: string
  source: 'db' | 'env'
} | null> {
  const { decrypt } = await import('./crypto')
  const dbConfig = await getDbSetting<GeneralCronConfig>('cron_general')
  if (dbConfig?.cronSecretEncrypted && dbConfig.appUrl) {
    return {
      cronSecret: decrypt(dbConfig.cronSecretEncrypted),
      appUrl: dbConfig.appUrl,
      source: 'db',
    }
  }
  if (env.CRON_SECRET && env.THIRDNOD_URL) {
    return { cronSecret: env.CRON_SECRET, appUrl: env.THIRDNOD_URL, source: 'env' }
  }
  return null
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
    await requireAdmin()
    const rows = await db
      .select()
      .from(cronJobs)
      .orderBy(asc(cronJobs.isSystem), asc(cronJobs.name))
    return { items: rows }
  },
)

export const seedSystemCronJobs = createServerFn({ method: 'GET' }).handler(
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

export const createCronJob = createServerFn({ method: 'GET' })
  .validator(
    (input: {
      name: string
      slug: string
      description?: string
      endpoint: string
      schedule: string
      timezone?: string
      provider: 'cloudflare' | 'upstash' | 'manual'
    }) => input,
  )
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
    })

    return row
  })

export const updateCronJob = createServerFn({ method: 'GET' })
  .validator(
    (input: {
      id: string
      name?: string
      description?: string
      endpoint?: string
      schedule?: string
      timezone?: string
      provider?: 'cloudflare' | 'upstash' | 'manual'
    }) => input,
  )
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

    const [row] = await db
      .update(cronJobs)
      .set(cleanUpdates)
      .where(eq(cronJobs.id, id))
      .returning()

    if (!row) throw new Error('Cron job not found')

    await logAdminAction(userId, 'update_cron_job', 'cron_jobs', id, {
      slug: row.slug,
      fields: Object.keys(cleanUpdates),
    })

    return row
  })

export const toggleCronJob = createServerFn({ method: 'GET' })
  .validator((input: { id: string; isEnabled: boolean }) => input)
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

export const deleteCronJob = createServerFn({ method: 'GET' })
  .validator((input: { id: string }) => input)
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

export const updateCronJobRunStatus = createServerFn({ method: 'GET' })
  .validator(
    (input: {
      slug: string
      status: 'success' | 'failure' | 'running'
      durationMs?: number
      error?: string
    }) => input,
  )
  .handler(async ({ data }) => {
    const [row] = await db
      .update(cronJobs)
      .set({
        lastRunAt: new Date(),
        lastRunStatus: data.status,
        lastRunDurationMs: data.durationMs ?? null,
        lastRunError: data.status === 'failure' ? (data.error ?? null) : null,
        updatedAt: new Date(),
      })
      .where(eq(cronJobs.slug, data.slug))
      .returning()

    return row ?? null
  })

export const triggerCronJob = createServerFn({ method: 'GET' })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const [job] = await db
      .select()
      .from(cronJobs)
      .where(eq(cronJobs.id, data.id))
      .limit(1)

    if (!job) throw new Error('Cron job not found')

    const generalCreds = await resolveGeneralCredentials()
    if (!generalCreds) throw new Error('General cron config missing. Add CRON_SECRET and App URL in Connections.')
    const baseUrl = generalCreds.appUrl
    const cronSecret = generalCreds.cronSecret

    await db
      .update(cronJobs)
      .set({ lastRunAt: new Date(), lastRunStatus: 'running', updatedAt: new Date() })
      .where(eq(cronJobs.id, data.id))

    const startTime = Date.now()

    try {
      const res = await fetch(`${baseUrl}${job.endpoint}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${cronSecret}` },
      })

      const durationMs = Date.now() - startTime
      const status = res.ok ? 'success' : 'failure'
      const error = res.ok ? null : `HTTP ${res.status}: ${await res.text().catch(() => 'Unknown error')}`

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

export const syncAllToCloudflare = createServerFn({ method: 'GET' }).handler(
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

export const syncAllToQStash = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { userId } = await requireAdmin('admin')
    const upstashCreds = await resolveUpstashCredentials()
    if (!upstashCreds) throw new Error('Upstash QStash not configured. Add credentials in Connections or set QSTASH_TOKEN env var.')
    const generalCreds = await resolveGeneralCredentials()
    if (!generalCreds) throw new Error('General cron config missing. Add CRON_SECRET and App URL in Connections.')
    const token = upstashCreds.token
    const cronSecret = generalCreds.cronSecret
    const baseUrl = generalCreds.appUrl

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
          baseUrl,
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

export const syncOneToQStash = createServerFn({ method: 'GET' })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')
    const upstashCreds = await resolveUpstashCredentials()
    if (!upstashCreds) throw new Error('Upstash QStash not configured. Add credentials in Connections or set QSTASH_TOKEN env var.')
    const generalCreds = await resolveGeneralCredentials()
    if (!generalCreds) throw new Error('General cron config missing. Add CRON_SECRET and App URL in Connections.')
    const token = upstashCreds.token
    const cronSecret = generalCreds.cronSecret
    const baseUrl = generalCreds.appUrl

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
      baseUrl,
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

export const removeFromQStash = createServerFn({ method: 'GET' })
  .validator((input: { id: string }) => input)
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
        configured: !!((generalConfig?.cronSecretEncrypted || env.CRON_SECRET) && (generalConfig?.appUrl || env.THIRDNOD_URL)),
        source: generalConfig?.cronSecretEncrypted ? 'db' as const : (env.CRON_SECRET ? 'env' as const : null),
        appUrl: generalConfig?.appUrl ?? env.THIRDNOD_URL ?? '',
        hasCronSecret: !!(generalConfig?.cronSecretEncrypted || env.CRON_SECRET),
        envConfigured: !!(env.CRON_SECRET && env.THIRDNOD_URL),
      },
    }
  },
)

export const saveCronConnection = createServerFn({ method: 'GET' })
  .validator(
    (input: {
      provider: 'cloudflare' | 'upstash' | 'general'
      cloudflare?: { apiToken: string; accountId: string; workerName: string }
      upstash?: { token: string }
      general?: { cronSecret: string; appUrl: string }
    }) => input,
  )
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    if (data.provider === 'cloudflare' && data.cloudflare) {
      const existing = await getDbSetting<CloudflareConfig>('cron_cloudflare')
      const apiTokenEncrypted =
        data.cloudflare.apiToken === PASSWORD_MASK && existing?.apiTokenEncrypted
          ? existing.apiTokenEncrypted
          : encrypt(data.cloudflare.apiToken)

      await upsertDbSetting('cron_cloudflare', {
        apiTokenEncrypted,
        accountId: data.cloudflare.accountId,
        workerName: data.cloudflare.workerName,
      } satisfies CloudflareConfig, 'Cloudflare Workers cron trigger credentials')
    }

    if (data.provider === 'upstash' && data.upstash) {
      const existing = await getDbSetting<UpstashConfig>('cron_upstash')
      const tokenEncrypted =
        data.upstash.token === PASSWORD_MASK && existing?.tokenEncrypted
          ? existing.tokenEncrypted
          : encrypt(data.upstash.token)

      await upsertDbSetting('cron_upstash', {
        tokenEncrypted,
      } satisfies UpstashConfig, 'Upstash QStash API credentials')
    }

    if (data.provider === 'general' && data.general) {
      const existing = await getDbSetting<GeneralCronConfig>('cron_general')
      const cronSecretEncrypted =
        data.general.cronSecret === PASSWORD_MASK && existing?.cronSecretEncrypted
          ? existing.cronSecretEncrypted
          : encrypt(data.general.cronSecret)

      await upsertDbSetting('cron_general', {
        cronSecretEncrypted,
        appUrl: data.general.appUrl,
      } satisfies GeneralCronConfig, 'General cron configuration (secret + app URL)')
    }

    await logAdminAction(userId, 'save_cron_connection', 'platform_setting', null, {
      provider: data.provider,
    })

    return { ok: true }
  })

export const deleteCronConnection = createServerFn({ method: 'GET' })
  .validator((input: { provider: 'cloudflare' | 'upstash' | 'general' }) => input)
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')
    const key = `cron_${data.provider}`
    await db.delete(platformSettings).where(eq(platformSettings.key, key))
    await logAdminAction(userId, 'delete_cron_connection', 'platform_setting', null, {
      provider: data.provider,
    })
    return { ok: true }
  })

export const testCronConnection = createServerFn({ method: 'GET' })
  .validator((input: { provider: 'cloudflare' | 'upstash' | 'general' }) => input)
  .handler(async ({ data }) => {
    await requireAdmin('admin')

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
      const creds = await resolveGeneralCredentials()
      if (!creds) return { ok: false, error: 'Not configured' }
      try {
        const res = await fetch(`${creds.appUrl}/api/health`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${creds.cronSecret}` },
          signal: AbortSignal.timeout(10_000),
        })
        if (res.ok) return { ok: true, detail: `App reachable at ${creds.appUrl}` }
        return { ok: true, detail: `App responded with HTTP ${res.status} (auth may differ for health endpoint)` }
      } catch (err) {
        return { ok: false, error: `Cannot reach ${creds.appUrl}: ${err instanceof Error ? err.message : String(err)}` }
      }
    }

    return { ok: false, error: 'Unknown provider' }
  })
