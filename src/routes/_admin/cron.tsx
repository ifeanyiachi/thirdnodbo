import { createFileRoute } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import {
  Search,
  Timer,
  Plus,
  X,
  ChevronDown,
  ChevronUp,
  Trash2,
  Play,
  Pencil,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertTriangle,
  RefreshCw,
  Cloud,
  Hand,
  Link2,
  Eye,
  EyeOff,
  Shield,
  Zap,
  Settings2,
} from 'lucide-react'
import {
  getCronJobs,
  seedSystemCronJobs,
  createCronJob,
  updateCronJob,
  toggleCronJob,
  deleteCronJob,
  triggerCronJob,
  getCloudflareCronConfig,
  syncAllToCloudflare,
  syncAllToQStash,
  syncOneToQStash,
  getCronConnections,
  saveCronConnection,
  deleteCronConnection,
  testCronConnection,
} from '@/lib/admin-cron.functions'
import { cn } from '@/lib/utils'
import { RequireRole } from '@/components/admin/require-role'
import { requirePageRole } from '@/lib/page-role'
import { withCode } from '@/components/admin/confirm-code'

export const Route = createFileRoute('/_admin/cron')({
  beforeLoad: ({ context }) => requirePageRole(context.user.adminRole, 'admin'),
  loader: () => getCronJobs(),
  component: CronPage,
})

type CronRow = Awaited<ReturnType<typeof getCronJobs>>['items'][number]

type FormState = {
  id?: string
  name: string
  slug: string
  description: string
  endpoint: string
  schedule: string
  timezone: string
  provider: 'cloudflare' | 'upstash' | 'manual'
}

const EMPTY_FORM: FormState = {
  name: '',
  slug: '',
  description: '',
  endpoint: '/api/cron/',
  schedule: '',
  timezone: 'UTC',
  provider: 'manual',
}

const PROVIDER_LABELS: Record<string, { label: string; icon: typeof Cloud }> = {
  cloudflare: { label: 'Cloudflare', icon: Cloud },
  upstash: { label: 'Upstash', icon: Cloud },
  manual: { label: 'Manual', icon: Hand },
}

const STATUS_COLORS: Record<string, string> = {
  success: 'bg-green-100 text-green-700',
  failure: 'bg-red-100 text-red-700',
  running: 'bg-blue-100 text-blue-700',
}

function describeCron(expr: string): string {
  const parts = expr.split(' ')
  if (parts.length !== 5) return expr

  const [min, hour, dom, _mon, _dow] = parts

  if (min.startsWith('*/') && hour === '*' && dom === '*')
    return `Every ${min.slice(2)} minutes`
  if (min === '0' && hour.startsWith('*/') && dom === '*')
    return `Every ${hour.slice(2)} hours`
  if (min === '0' && hour !== '*' && dom === '*')
    return `Daily at ${hour.padStart(2, '0')}:00 UTC`
  if (min === '0' && hour !== '*' && dom !== '*')
    return `Monthly on day ${dom} at ${hour.padStart(2, '0')}:${min.padStart(2, '0')} UTC`
  if (min !== '0' && hour === '*' && dom === '*')
    return `Hourly at :${min.padStart(2, '0')}`

  return expr
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

function formatRelativeTime(date: Date | string | null): string {
  if (!date) return 'Never'
  const d = typeof date === 'string' ? new Date(date) : date
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 30) return `${diffDays}d ago`
  return d.toLocaleDateString()
}

type ActiveTab = 'jobs' | 'connections'

function CronPage() {
  const initialData = Route.useLoaderData()

  const [activeTab, setActiveTab] = useState<ActiveTab>('jobs')
  const [items, setItems] = useState<CronRow[]>(initialData.items)
  const [search, setSearch] = useState('')
  const [providerFilter, setProviderFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [seeding, setSeeding] = useState(false)
  const [triggeringId, setTriggeringId] = useState<string | null>(null)

  const [showSyncPanel, setShowSyncPanel] = useState(false)
  const [syncingQStash, setSyncingQStash] = useState(false)
  const [syncResults, setSyncResults] = useState<{ slug: string; action: string; error?: string }[] | null>(null)
  const [cfConfig, setCfConfig] = useState<string | null>(null)
  const [loadingCfConfig, setLoadingCfConfig] = useState(false)
  const [syncingCloudflare, setSyncingCloudflare] = useState(false)

  const refetch = async () => {
    const result = await getCronJobs()
    setItems(result.items)
  }

  const filtered = items.filter((job) => {
    if (search) {
      const q = search.toLowerCase()
      if (
        !job.name.toLowerCase().includes(q) &&
        !job.slug.toLowerCase().includes(q) &&
        !(job.description ?? '').toLowerCase().includes(q)
      )
        return false
    }
    if (providerFilter !== 'all' && job.provider !== providerFilter) return false
    if (statusFilter === 'enabled' && !job.isEnabled) return false
    if (statusFilter === 'disabled' && job.isEnabled) return false
    if (statusFilter === 'system' && !job.isSystem) return false
    return true
  })

  const handleSeed = async () => {
    setSeeding(true)
    try {
      const result = await seedSystemCronJobs()
      await refetch()
      if (result.created > 0) {
        alert(`Seeded ${result.created} system cron jobs (${result.skipped} already existed).`)
      } else {
        alert('All system cron jobs already exist.')
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to seed')
    } finally {
      setSeeding(false)
    }
  }

  const openCreate = () => {
    setForm(EMPTY_FORM)
    setError('')
    setShowForm(true)
  }

  const openEdit = (job: CronRow) => {
    setForm({
      id: job.id,
      name: job.name,
      slug: job.slug,
      description: job.description ?? '',
      endpoint: job.endpoint,
      schedule: job.schedule,
      timezone: job.timezone,
      provider: job.provider,
    })
    setError('')
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!form.name.trim()) return setError('Name is required')
    if (!form.slug.trim()) return setError('Slug is required')
    if (!form.endpoint.trim()) return setError('Endpoint is required')
    if (!form.schedule.trim()) return setError('Schedule is required')

    setSaving(true)
    setError('')
    try {
      if (form.id) {
        await updateCronJob({
          data: {
            id: form.id,
            name: form.name,
            description: form.description || undefined,
            endpoint: form.endpoint,
            schedule: form.schedule,
            timezone: form.timezone,
            provider: form.provider,
          },
        })
      } else {
        await createCronJob({
          data: {
            name: form.name,
            slug: form.slug,
            description: form.description || undefined,
            endpoint: form.endpoint,
            schedule: form.schedule,
            timezone: form.timezone,
            provider: form.provider,
          },
        })
      }
      setShowForm(false)
      await refetch()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const handleToggle = async (id: string, isEnabled: boolean) => {
    try {
      await toggleCronJob({ data: { id, isEnabled } })
      setItems((prev) =>
        prev.map((j) => (j.id === id ? { ...j, isEnabled } : j)),
      )
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to toggle')
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this cron job? This cannot be undone.')) return
    try {
      await deleteCronJob({ data: { id } })
      await refetch()
      if (expandedId === id) setExpandedId(null)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete')
    }
  }

  const handleTrigger = async (id: string) => {
    setTriggeringId(id)
    try {
      const result = await triggerCronJob({ data: { id } })
      setItems((prev) =>
        prev.map((j) =>
          j.id === id
            ? {
                ...j,
                lastRunAt: new Date(),
                lastRunStatus: result.status,
                lastRunDurationMs: result.durationMs,
                lastRunError: result.error,
              }
            : j,
        ),
      )
      if (result.status === 'failure') {
        alert(`Job failed: ${result.error}`)
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to trigger')
    } finally {
      setTriggeringId(null)
    }
  }

  const handleSyncQStash = async () => {
    setSyncingQStash(true)
    setSyncResults(null)
    try {
      const result = await syncAllToQStash()
      setSyncResults(result.results)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to sync')
    } finally {
      setSyncingQStash(false)
    }
  }

  const handleShowCfConfig = async () => {
    setLoadingCfConfig(true)
    try {
      const result = await getCloudflareCronConfig()
      setCfConfig(result.config)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to generate config')
    } finally {
      setLoadingCfConfig(false)
    }
  }

  const handleSyncCloudflare = async () => {
    setSyncingCloudflare(true)
    try {
      const result = await syncAllToCloudflare()
      alert(`Synced ${result.synced} cron triggers to Cloudflare Worker`)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to sync to Cloudflare')
    } finally {
      setSyncingCloudflare(false)
    }
  }

  const handleSyncOneToQStash = async (id: string) => {
    try {
      const result = await syncOneToQStash({ data: { id } })
      alert(`Synced: ${result.action}`)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to sync')
    }
  }

  const systemCount = items.filter((j) => j.isSystem).length
  const enabledCount = items.filter((j) => j.isEnabled).length

  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-8 pb-8 pt-7">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Cron Jobs</h1>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {items.length}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {systemCount === 0 && (
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw className={cn('size-4', seeding && 'animate-spin')} />
              {seeding ? 'Seeding...' : 'Seed System Jobs'}
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background transition-colors hover:bg-foreground/90"
          >
            <Plus className="size-4" />
            Add Job
          </button>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
        <span>{enabledCount} enabled</span>
        <span>{systemCount} system</span>
        <span>{items.length - systemCount} custom</span>
      </div>

      <div className="mt-5 flex items-center gap-1 border-b border-border">
        <button
          type="button"
          onClick={() => setActiveTab('jobs')}
          className={cn(
            'px-4 py-2 text-sm font-medium transition-colors',
            activeTab === 'jobs'
              ? 'border-b-2 border-foreground text-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <span className="flex items-center gap-1.5">
            <Timer className="size-3.5" />
            Jobs
          </span>
        </button>
        <RequireRole role="super_admin">
          <button
            type="button"
            onClick={() => setActiveTab('connections')}
            className={cn(
              'px-4 py-2 text-sm font-medium transition-colors',
              activeTab === 'connections'
                ? 'border-b-2 border-foreground text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <span className="flex items-center gap-1.5">
              <Link2 className="size-3.5" />
              Connections
            </span>
          </button>
        </RequireRole>
      </div>

      {activeTab === 'connections' && <ConnectionsPanel />}

      {activeTab === 'jobs' && <>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <form onSubmit={(e) => e.preventDefault()} className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search jobs..."
            className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          />
        </form>

        <select
          value={providerFilter}
          onChange={(e) => setProviderFilter(e.target.value)}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        >
          <option value="all">All providers</option>
          <option value="cloudflare">Cloudflare</option>
          <option value="upstash">Upstash</option>
          <option value="manual">Manual</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        >
          <option value="all">All statuses</option>
          <option value="enabled">Enabled</option>
          <option value="disabled">Disabled</option>
          <option value="system">System only</option>
        </select>

        <button
          type="button"
          onClick={() => setShowSyncPanel((v) => !v)}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
        >
          <Cloud className="size-3.5" />
          Provider Sync
          {showSyncPanel ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
        </button>
      </div>

      {showSyncPanel && (
        <div className="mt-4 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground">Provider Sync</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Push cron job configurations to external providers. Jobs must have the matching provider set.
          </p>

          <div className="mt-4 flex flex-col gap-4 sm:flex-row">
            <div className="flex-1 rounded-lg border border-border p-4">
              <div className="flex items-center gap-2">
                <Cloud className="size-4 text-muted-foreground" />
                <h4 className="text-xs font-semibold text-foreground">Cloudflare Workers</h4>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Generate wrangler.toml config or sync triggers directly via the Cloudflare API.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleShowCfConfig}
                  disabled={loadingCfConfig}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                >
                  {loadingCfConfig ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <Cloud className="size-3" />
                  )}
                  Generate Config
                </button>
                <button
                  type="button"
                  onClick={handleSyncCloudflare}
                  disabled={syncingCloudflare}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                >
                  {syncingCloudflare ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <RefreshCw className="size-3" />
                  )}
                  {syncingCloudflare ? 'Syncing...' : 'Sync to Cloudflare'}
                </button>
              </div>
              {cfConfig && (
                <div className="mt-3">
                  <pre className="max-h-48 overflow-auto rounded-lg bg-muted p-3 text-xs font-mono text-foreground">
                    {cfConfig}
                  </pre>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(cfConfig)
                      alert('Copied to clipboard')
                    }}
                    className="mt-2 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    Copy to clipboard
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 rounded-lg border border-border p-4">
              <div className="flex items-center gap-2">
                <Cloud className="size-4 text-muted-foreground" />
                <h4 className="text-xs font-semibold text-foreground">Upstash QStash</h4>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Sync all jobs with provider set to "Upstash" to QStash. Creates, updates, pauses, or resumes schedules.
              </p>
              <button
                type="button"
                onClick={handleSyncQStash}
                disabled={syncingQStash}
                className="mt-3 inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
              >
                {syncingQStash ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <RefreshCw className="size-3" />
                )}
                {syncingQStash ? 'Syncing...' : 'Sync All to QStash'}
              </button>
              {syncResults && (
                <div className="mt-3 space-y-1">
                  {syncResults.map((r) => (
                    <div
                      key={r.slug}
                      className={cn(
                        'flex items-center gap-2 rounded px-2 py-1 text-xs',
                        r.action === 'error'
                          ? 'bg-destructive/10 text-destructive'
                          : r.action === 'skipped'
                            ? 'bg-muted text-muted-foreground'
                            : 'bg-green-50 text-green-700',
                      )}
                    >
                      {r.action === 'error' ? (
                        <XCircle className="size-3" />
                      ) : r.action === 'skipped' ? (
                        <Clock className="size-3" />
                      ) : (
                        <CheckCircle2 className="size-3" />
                      )}
                      <span className="font-mono">{r.slug}</span>
                      <span className="capitalize">{r.action}</span>
                      {r.error && <span className="truncate">— {r.error}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showForm && (
        <CronForm
          form={form}
          setForm={setForm}
          saving={saving}
          error={error}
          onSave={handleSave}
          onCancel={() => setShowForm(false)}
          isEditing={!!form.id}
        />
      )}

      <div className="mt-5 space-y-1">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl bg-muted/40 py-16 text-center">
            <Timer className="size-8 text-muted-foreground/40" />
            <p className="mt-3 text-sm text-muted-foreground">
              {items.length === 0
                ? 'No cron jobs yet. Seed system jobs to get started.'
                : 'No cron jobs match your filters.'}
            </p>
          </div>
        ) : (
          filtered.map((job) => (
            <CronRowItem
              key={job.id}
              job={job}
              expanded={expandedId === job.id}
              triggering={triggeringId === job.id}
              onToggleExpand={() =>
                setExpandedId(expandedId === job.id ? null : job.id)
              }
              onEdit={() => openEdit(job)}
              onDelete={() => handleDelete(job.id)}
              onToggle={(enabled) => handleToggle(job.id, enabled)}
              onTrigger={() => handleTrigger(job.id)}
              onSyncQStash={() => handleSyncOneToQStash(job.id)}
            />
          ))
        )}
      </div>
      </>}
    </div>
  )
}

type ConnectionData = Awaited<ReturnType<typeof getCronConnections>>

function ConnectionsPanel() {
  const [connections, setConnections] = useState<ConnectionData | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingProvider, setSavingProvider] = useState<string | null>(null)
  const [testingProvider, setTestingProvider] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<{ provider: string; ok: boolean; detail?: string; error?: string } | null>(null)

  const [cfForm, setCfForm] = useState({ apiToken: '', accountId: '', workerName: '' })
  const [upstashForm, setUpstashForm] = useState({ token: '' })
  const [generalForm, setGeneralForm] = useState({ cronSecret: '', appUrl: '' })

  const [showCfToken, setShowCfToken] = useState(false)
  const [showUpstashToken, setShowUpstashToken] = useState(false)
  const [showCronSecret, setShowCronSecret] = useState(false)

  const PASSWORD_MASK = '••••••••'

  const fetchConnections = async () => {
    setLoading(true)
    try {
      const data = await getCronConnections()
      setConnections(data)
      setCfForm({
        apiToken: data.cloudflare.hasToken ? PASSWORD_MASK : '',
        accountId: data.cloudflare.accountId,
        workerName: data.cloudflare.workerName,
      })
      setUpstashForm({
        token: data.upstash.hasToken ? PASSWORD_MASK : '',
      })
      setGeneralForm({
        cronSecret: data.general.hasCronSecret ? PASSWORD_MASK : '',
        appUrl: data.general.appUrl,
      })
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to load connections')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchConnections() }, [])

  const handleSave = async (provider: 'cloudflare' | 'upstash' | 'general') => {
    setSavingProvider(provider)
    setTestResult(null)
    try {
      await withCode(() => saveCronConnection({
        data: {
          provider,
          cloudflare: provider === 'cloudflare' ? cfForm : undefined,
          upstash: provider === 'upstash' ? upstashForm : undefined,
          general: provider === 'general' ? generalForm : undefined,
        },
      }))
      await fetchConnections()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSavingProvider(null)
    }
  }

  const handleTest = async (provider: 'cloudflare' | 'upstash' | 'general') => {
    setTestingProvider(provider)
    setTestResult(null)
    try {
      const result = await testCronConnection({ data: { provider } })
      setTestResult({ provider, ...result })
    } catch (err) {
      setTestResult({ provider, ok: false, error: err instanceof Error ? err.message : String(err) })
    } finally {
      setTestingProvider(null)
    }
  }

  const handleDelete = async (provider: 'cloudflare' | 'upstash' | 'general') => {
    if (!confirm(`Remove saved ${provider} credentials? This will fall back to environment variables if available.`)) return
    try {
      await withCode(() => deleteCronConnection({ data: { provider } }))
      setTestResult(null)
      await fetchConnections()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete')
    }
  }

  if (loading) {
    return (
      <div className="mt-8 flex items-center justify-center py-16">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!connections) return null

  const inputClass =
    'h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50'

  return (
    <div className="mt-5 space-y-5">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Settings2 className="size-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">General</h3>
          {connections.general.configured && (
            <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-semibold text-green-700">
              {connections.general.source === 'db' ? 'DB' : 'ENV'}
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Cron secret for authenticating requests and the app URL that cron jobs hit.
        </p>
        {connections.general.envConfigured && connections.general.source !== 'db' && (
          <p className="mt-2 text-[11px] text-green-600">Using environment variables (CRON_SECRET, THIRDNOD_URL)</p>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Cron Secret</span>
            <div className="relative">
              <input
                type={showCronSecret ? 'text' : 'password'}
                value={generalForm.cronSecret}
                onChange={(e) => setGeneralForm((f) => ({ ...f, cronSecret: e.target.value }))}
                placeholder="32+ character secret"
                className={cn(inputClass, 'pr-9 font-mono')}
              />
              <button
                type="button"
                onClick={() => setShowCronSecret((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showCronSecret ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
              </button>
            </div>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground">App URL</span>
            <input
              type="url"
              value={generalForm.appUrl}
              onChange={(e) => setGeneralForm((f) => ({ ...f, appUrl: e.target.value }))}
              placeholder="https://app.thirdnod.com"
              className={cn(inputClass, 'font-mono')}
            />
          </label>
        </div>
        <ConnectionActions
          provider="general"
          configured={connections.general.source === 'db'}
          saving={savingProvider === 'general'}
          testing={testingProvider === 'general'}
          testResult={testResult?.provider === 'general' ? testResult : null}
          onSave={() => handleSave('general')}
          onTest={() => handleTest('general')}
          onDelete={() => handleDelete('general')}
        />
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Cloud className="size-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">Cloudflare Workers</h3>
          {connections.cloudflare.configured && (
            <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-semibold text-green-700">
              {connections.cloudflare.source === 'db' ? 'DB' : 'ENV'}
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          API credentials for managing Cloudflare Workers cron triggers.
        </p>
        {connections.cloudflare.envConfigured && connections.cloudflare.source !== 'db' && (
          <p className="mt-2 text-[11px] text-green-600">Using environment variables (CF_API_TOKEN, CF_ACCOUNT_ID, CF_WORKER_NAME)</p>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground">API Token</span>
            <div className="relative">
              <input
                type={showCfToken ? 'text' : 'password'}
                value={cfForm.apiToken}
                onChange={(e) => setCfForm((f) => ({ ...f, apiToken: e.target.value }))}
                placeholder="Cloudflare API token"
                className={cn(inputClass, 'pr-9 font-mono')}
              />
              <button
                type="button"
                onClick={() => setShowCfToken((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showCfToken ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
              </button>
            </div>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Account ID</span>
            <input
              type="text"
              value={cfForm.accountId}
              onChange={(e) => setCfForm((f) => ({ ...f, accountId: e.target.value }))}
              placeholder="Cloudflare account ID"
              className={cn(inputClass, 'font-mono')}
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Worker Name</span>
            <input
              type="text"
              value={cfForm.workerName}
              onChange={(e) => setCfForm((f) => ({ ...f, workerName: e.target.value }))}
              placeholder="my-cron-worker"
              className={cn(inputClass, 'font-mono')}
            />
          </label>
        </div>
        <ConnectionActions
          provider="cloudflare"
          configured={connections.cloudflare.source === 'db'}
          saving={savingProvider === 'cloudflare'}
          testing={testingProvider === 'cloudflare'}
          testResult={testResult?.provider === 'cloudflare' ? testResult : null}
          onSave={() => handleSave('cloudflare')}
          onTest={() => handleTest('cloudflare')}
          onDelete={() => handleDelete('cloudflare')}
        />
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Zap className="size-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground">Upstash QStash</h3>
          {connections.upstash.configured && (
            <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-semibold text-green-700">
              {connections.upstash.source === 'db' ? 'DB' : 'ENV'}
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          API token for managing Upstash QStash scheduled messages.
        </p>
        {connections.upstash.envConfigured && connections.upstash.source !== 'db' && (
          <p className="mt-2 text-[11px] text-green-600">Using environment variable (QSTASH_TOKEN)</p>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground">QStash Token</span>
            <div className="relative">
              <input
                type={showUpstashToken ? 'text' : 'password'}
                value={upstashForm.token}
                onChange={(e) => setUpstashForm((f) => ({ ...f, token: e.target.value }))}
                placeholder="QStash API token"
                className={cn(inputClass, 'pr-9 font-mono')}
              />
              <button
                type="button"
                onClick={() => setShowUpstashToken((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showUpstashToken ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
              </button>
            </div>
          </label>
        </div>
        <ConnectionActions
          provider="upstash"
          configured={connections.upstash.source === 'db'}
          saving={savingProvider === 'upstash'}
          testing={testingProvider === 'upstash'}
          testResult={testResult?.provider === 'upstash' ? testResult : null}
          onSave={() => handleSave('upstash')}
          onTest={() => handleTest('upstash')}
          onDelete={() => handleDelete('upstash')}
        />
      </div>
    </div>
  )
}

function ConnectionActions({
  provider: _provider,
  configured,
  saving,
  testing,
  testResult,
  onSave,
  onTest,
  onDelete,
}: {
  provider: string
  configured: boolean
  saving: boolean
  testing: boolean
  testResult: { ok: boolean; detail?: string; error?: string } | null
  onSave: () => void
  onTest: () => void
  onDelete: () => void
}) {
  return (
    <div className="mt-4 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="inline-flex items-center gap-1 rounded-lg bg-foreground px-4 py-1.5 text-xs font-medium text-background transition-colors hover:bg-foreground/90 disabled:opacity-50"
        >
          {saving ? <Loader2 className="size-3 animate-spin" /> : <Shield className="size-3" />}
          {saving ? 'Saving...' : 'Save Credentials'}
        </button>
        <button
          type="button"
          onClick={onTest}
          disabled={testing}
          className="inline-flex items-center gap-1 rounded-lg border border-border px-4 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
        >
          {testing ? <Loader2 className="size-3 animate-spin" /> : <Zap className="size-3" />}
          {testing ? 'Testing...' : 'Test Connection'}
        </button>
        {configured && (
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1 rounded-lg border border-destructive/30 px-4 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10"
          >
            <Trash2 className="size-3" />
            Remove Saved
          </button>
        )}
      </div>
      {testResult && (
        <div
          className={cn(
            'flex items-start gap-2 rounded-lg px-3 py-2 text-xs',
            testResult.ok ? 'bg-green-50 text-green-700' : 'bg-destructive/10 text-destructive',
          )}
        >
          {testResult.ok ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" /> : <XCircle className="mt-0.5 size-3.5 shrink-0" />}
          <span>{testResult.ok ? testResult.detail : testResult.error}</span>
        </div>
      )}
    </div>
  )
}

function CronForm({
  form,
  setForm,
  saving,
  error,
  onSave,
  onCancel,
  isEditing,
}: {
  form: FormState
  setForm: React.Dispatch<React.SetStateAction<FormState>>
  saving: boolean
  error: string
  onSave: () => void
  onCancel: () => void
  isEditing: boolean
}) {
  const inputClass =
    'h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50'

  return (
    <div className="mt-5 rounded-xl border border-border bg-card p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">
          {isEditing ? 'Edit Cron Job' : 'New Cron Job'}
        </h2>
        <button type="button" onClick={onCancel} className="text-muted-foreground hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Name *</span>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="e.g. Stale Orders Cleanup"
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Slug *</span>
          <input
            type="text"
            value={form.slug}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                slug: e.target.value
                  .toLowerCase()
                  .replace(/[^a-z0-9-]/g, '-')
                  .replace(/-+/g, '-'),
              }))
            }
            placeholder="e.g. stale-orders"
            disabled={isEditing}
            className={cn(inputClass, 'font-mono', isEditing && 'opacity-60')}
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Provider *</span>
          <select
            value={form.provider}
            onChange={(e) => setForm((f) => ({ ...f, provider: e.target.value as FormState['provider'] }))}
            className={inputClass}
          >
            <option value="manual">Manual</option>
            <option value="cloudflare">Cloudflare</option>
            <option value="upstash">Upstash QStash</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Endpoint *</span>
          <input
            type="text"
            value={form.endpoint}
            onChange={(e) => setForm((f) => ({ ...f, endpoint: e.target.value }))}
            placeholder="/api/cron/my-job"
            className={cn(inputClass, 'font-mono')}
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Schedule (cron) *</span>
          <input
            type="text"
            value={form.schedule}
            onChange={(e) => setForm((f) => ({ ...f, schedule: e.target.value }))}
            placeholder="*/5 * * * *"
            className={cn(inputClass, 'font-mono')}
          />
          {form.schedule && (
            <p className="text-[11px] text-muted-foreground">{describeCron(form.schedule)}</p>
          )}
        </label>

        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Timezone</span>
          <input
            type="text"
            value={form.timezone}
            onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
            placeholder="UTC"
            className={inputClass}
          />
        </label>

        <label className="space-y-1 sm:col-span-2 lg:col-span-3">
          <span className="text-xs font-medium text-muted-foreground">Description</span>
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="What does this cron job do?"
            className={inputClass}
          />
        </label>
      </div>

      <div className="mt-5 flex items-center gap-3">
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="rounded-lg bg-foreground px-5 py-2 text-sm font-medium text-background transition-colors hover:bg-foreground/90 disabled:opacity-50"
        >
          {saving ? 'Saving...' : isEditing ? 'Update' : 'Create'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-border px-5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

function CronRowItem({
  job,
  expanded,
  triggering,
  onToggleExpand,
  onEdit,
  onDelete,
  onToggle,
  onTrigger,
  onSyncQStash,
}: {
  job: CronRow
  expanded: boolean
  triggering: boolean
  onToggleExpand: () => void
  onEdit: () => void
  onDelete: () => void
  onToggle: (enabled: boolean) => void
  onTrigger: () => void
  onSyncQStash: () => void
}) {
  const ProviderIcon = PROVIDER_LABELS[job.provider]?.icon ?? Hand

  return (
    <div className={cn('rounded-xl border bg-card', job.isEnabled ? 'border-border' : 'border-border/60 opacity-70')}>
      <button
        type="button"
        onClick={onToggleExpand}
        className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-muted/40"
      >
        <div className={cn(
          'flex size-9 items-center justify-center rounded-lg',
          job.isEnabled ? 'bg-muted' : 'bg-muted/60',
        )}>
          <Timer className="size-4 text-muted-foreground" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-foreground">{job.name}</span>
            {job.isSystem && (
              <span className="rounded bg-amber-100 px-1.5 py-px text-[10px] font-semibold text-amber-700">
                SYSTEM
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground font-mono">{job.schedule}</p>
        </div>

        <div className="hidden items-center gap-1 text-xs text-muted-foreground md:flex">
          <ProviderIcon className="size-3" />
          <span>{PROVIDER_LABELS[job.provider]?.label ?? job.provider}</span>
        </div>

        <div className="hidden items-center gap-1 text-xs text-muted-foreground lg:flex">
          <Clock className="size-3" />
          <span>{formatRelativeTime(job.lastRunAt)}</span>
        </div>

        {job.lastRunStatus && (
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize',
              STATUS_COLORS[job.lastRunStatus] ?? 'bg-gray-100 text-gray-600',
            )}
          >
            {job.lastRunStatus}
          </span>
        )}

        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[10px] font-semibold',
            job.isEnabled ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600',
          )}
        >
          {job.isEnabled ? 'Enabled' : 'Disabled'}
        </span>

        {expanded ? (
          <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-border px-5 py-4">
          <CronDetailPanel
            job={job}
            triggering={triggering}
            onEdit={onEdit}
            onDelete={onDelete}
            onToggle={onToggle}
            onTrigger={onTrigger}
            onSyncQStash={onSyncQStash}
          />
        </div>
      )}
    </div>
  )
}

function CronDetailPanel({
  job,
  triggering,
  onEdit,
  onDelete,
  onToggle,
  onTrigger,
  onSyncQStash,
}: {
  job: CronRow
  triggering: boolean
  onEdit: () => void
  onDelete: () => void
  onToggle: (enabled: boolean) => void
  onTrigger: () => void
  onSyncQStash: () => void
}) {
  return (
    <div className="space-y-5">
      {job.description && (
        <p className="text-sm text-muted-foreground">{job.description}</p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <InfoBlock label="Endpoint" value={job.endpoint} mono />
        <InfoBlock label="Schedule" value={`${job.schedule} (${describeCron(job.schedule)})`} />
        <InfoBlock label="Timezone" value={job.timezone} />
        <InfoBlock label="Provider" value={PROVIDER_LABELS[job.provider]?.label ?? job.provider} />
        <InfoBlock label="Last Run" value={job.lastRunAt ? new Date(job.lastRunAt).toLocaleString() : 'Never'} />
        <InfoBlock
          label="Last Duration"
          value={job.lastRunDurationMs != null ? formatDuration(job.lastRunDurationMs) : '—'}
        />
        <InfoBlock label="Last Status" value={job.lastRunStatus ?? 'Never run'} />
        <InfoBlock label="Type" value={job.isSystem ? 'System (auto-discovered)' : 'Custom'} />
      </div>

      {job.lastRunError && (
        <div className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
          <p className="text-xs text-destructive">{job.lastRunError}</p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onTrigger}
          disabled={triggering}
          className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
        >
          {triggering ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <Play className="size-3" />
          )}
          {triggering ? 'Running...' : 'Run Now'}
        </button>
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
        >
          <Pencil className="size-3" />
          Edit
        </button>
        <button
          type="button"
          onClick={() => onToggle(!job.isEnabled)}
          className={cn(
            'inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
            job.isEnabled
              ? 'border-amber-300 text-amber-700 hover:bg-amber-50'
              : 'border-green-300 text-green-700 hover:bg-green-50',
          )}
        >
          {job.isEnabled ? (
            <>
              <XCircle className="size-3" />
              Disable
            </>
          ) : (
            <>
              <CheckCircle2 className="size-3" />
              Enable
            </>
          )}
        </button>
        {job.provider === 'upstash' && (
          <button
            type="button"
            onClick={onSyncQStash}
            className="inline-flex items-center gap-1 rounded-lg border border-blue-300 px-3 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50"
          >
            <Cloud className="size-3" />
            Sync to QStash
          </button>
        )}
        {!job.isSystem && (
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1 rounded-lg border border-destructive/30 px-3 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10"
          >
            <Trash2 className="size-3" />
            Delete
          </button>
        )}
      </div>
    </div>
  )
}

function InfoBlock({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn('text-sm font-medium text-foreground', mono && 'font-mono text-xs')}>{value}</p>
    </div>
  )
}
