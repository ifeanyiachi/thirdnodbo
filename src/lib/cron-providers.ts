type CronJobInput = {
  slug: string
  endpoint: string
  schedule: string
  timezone: string
  isEnabled: boolean
  metadata?: Record<string, string | number | boolean | null> | null
}

type SyncResult = {
  action: 'created' | 'updated' | 'deleted' | 'paused' | 'resumed' | 'skipped'
  scheduleId?: string
  error?: string
}

export type QStashSchedule = {
  scheduleId: string
  cron: string
  destination: string
  isPaused: boolean
}

// --- Upstash QStash Provider ---

const QSTASH_BASE = 'https://qstash.upstash.io/v2'

async function qstashFetch(
  token: string,
  path: string,
  opts: { method?: string; headers?: Record<string, string> } = {},
): Promise<Response> {
  const res = await fetch(`${QSTASH_BASE}${path}`, {
    method: opts.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...opts.headers,
    },
  })
  return res
}

export async function qstashListSchedules(
  token: string,
): Promise<QStashSchedule[]> {
  const res = await qstashFetch(token, '/schedules')
  if (!res.ok) {
    throw new Error(`QStash list failed: ${res.status} ${await res.text()}`)
  }
  const data = await res.json()
  return (data as Array<Omit<QStashSchedule, 'isPaused'> & { isPaused?: boolean }>).map((s) => ({
    scheduleId: s.scheduleId,
    cron: s.cron,
    destination: s.destination,
    isPaused: s.isPaused ?? false,
  }))
}

export async function qstashCreateSchedule(
  token: string,
  destinationUrl: string,
  job: CronJobInput,
  cronSecret: string,
): Promise<{ scheduleId: string }> {
  const res = await qstashFetch(
    token,
    `/schedules/${encodeURIComponent(destinationUrl)}`,
    {
      method: 'POST',
      headers: {
        'Upstash-Cron': job.schedule,
        'Upstash-Method': 'GET',
        'Upstash-Schedule-Id': job.slug,
        'Upstash-Forward-Authorization': `Bearer ${cronSecret}`,
      },
    },
  )
  if (!res.ok) {
    throw new Error(
      `QStash create failed: ${res.status} ${await res.text()}`,
    )
  }
  const data = (await res.json()) as { scheduleId: string }
  return data
}

export async function qstashDeleteSchedule(
  token: string,
  scheduleId: string,
): Promise<void> {
  const res = await qstashFetch(token, `/schedules/${scheduleId}`, {
    method: 'DELETE',
  })
  if (!res.ok && res.status !== 404) {
    throw new Error(
      `QStash delete failed: ${res.status} ${await res.text()}`,
    )
  }
}

export async function qstashPauseSchedule(
  token: string,
  scheduleId: string,
): Promise<void> {
  const res = await qstashFetch(token, `/schedules/${scheduleId}/pause`, {
    method: 'POST',
  })
  if (!res.ok) {
    throw new Error(
      `QStash pause failed: ${res.status} ${await res.text()}`,
    )
  }
}

export async function qstashResumeSchedule(
  token: string,
  scheduleId: string,
): Promise<void> {
  const res = await qstashFetch(token, `/schedules/${scheduleId}/resume`, {
    method: 'POST',
  })
  if (!res.ok) {
    throw new Error(
      `QStash resume failed: ${res.status} ${await res.text()}`,
    )
  }
}

export async function syncJobToQStash(
  token: string,
  baseUrl: string,
  job: CronJobInput,
  cronSecret: string,
  existingSchedules: QStashSchedule[],
): Promise<SyncResult> {
  const destinationUrl = `${baseUrl}${job.endpoint}`
  const existing = existingSchedules.find((s) => s.scheduleId === job.slug)

  if (!job.isEnabled) {
    if (existing) {
      if (!existing.isPaused) {
        await qstashPauseSchedule(token, existing.scheduleId)
        return { action: 'paused', scheduleId: existing.scheduleId }
      }
      return { action: 'skipped', scheduleId: existing.scheduleId }
    }
    return { action: 'skipped' }
  }

  if (existing) {
    if (existing.cron !== job.schedule || existing.destination !== destinationUrl) {
      await qstashDeleteSchedule(token, existing.scheduleId)
      const created = await qstashCreateSchedule(token, destinationUrl, job, cronSecret)
      return { action: 'updated', scheduleId: created.scheduleId }
    }
    if (existing.isPaused) {
      await qstashResumeSchedule(token, existing.scheduleId)
      return { action: 'resumed', scheduleId: existing.scheduleId }
    }
    return { action: 'skipped', scheduleId: existing.scheduleId }
  }

  const created = await qstashCreateSchedule(token, destinationUrl, job, cronSecret)
  return { action: 'created', scheduleId: created.scheduleId }
}

// --- Cloudflare Workers Cron Triggers Provider ---
// Cloudflare cron triggers are configured on the Worker via wrangler.toml or the API.
// We generate the wrangler.toml cron config snippet for copy-paste,
// and provide API-based CRUD for managing triggers on an existing Worker.

const CF_API_BASE = 'https://api.cloudflare.com/client/v4'

async function cfFetch(
  apiToken: string,
  path: string,
  opts: { method?: string; body?: string; headers?: Record<string, string> } = {},
): Promise<Response> {
  return fetch(`${CF_API_BASE}${path}`, {
    method: opts.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
      ...opts.headers,
    },
    body: opts.body,
  })
}

export type CloudflareCronTrigger = {
  cron: string
  created_on: string
  modified_on: string
}

export async function cfListCronTriggers(
  apiToken: string,
  accountId: string,
  workerName: string,
): Promise<CloudflareCronTrigger[]> {
  const res = await cfFetch(
    apiToken,
    `/accounts/${accountId}/workers/scripts/${workerName}/schedules`,
  )
  if (!res.ok) {
    throw new Error(`CF list triggers failed: ${res.status} ${await res.text()}`)
  }
  const data = (await res.json()) as { result: { schedules: CloudflareCronTrigger[] } }
  return data.result.schedules ?? []
}

export async function cfUpdateCronTriggers(
  apiToken: string,
  accountId: string,
  workerName: string,
  schedules: { cron: string }[],
): Promise<CloudflareCronTrigger[]> {
  const res = await cfFetch(
    apiToken,
    `/accounts/${accountId}/workers/scripts/${workerName}/schedules`,
    {
      method: 'PUT',
      body: JSON.stringify(schedules),
    },
  )
  if (!res.ok) {
    throw new Error(`CF update triggers failed: ${res.status} ${await res.text()}`)
  }
  const data = (await res.json()) as { result: { schedules: CloudflareCronTrigger[] } }
  return data.result.schedules ?? []
}

export function generateWranglerCronConfig(
  jobs: CronJobInput[],
): string {
  const enabled = jobs.filter((j) => j.isEnabled)
  if (enabled.length === 0) return '# No enabled Cloudflare cron jobs'

  const lines = ['[triggers]', 'crons = [']
  for (const job of enabled) {
    lines.push(`  "${job.schedule}", # ${job.slug}`)
  }
  lines.push(']')
  return lines.join('\n')
}
