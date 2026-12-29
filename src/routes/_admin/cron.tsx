import { createFileRoute } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import {
  Timer,
  Plus,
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
import { Button } from '@/components/ui/button'
import { fieldClass, filterClass } from '@/components/ui/input'
import { Page, PageHeader, Toolbar, SearchField, EmptyState, DataTable, THead, Th, TBody, Td, OpenRow, OpenCell } from '@/components/admin/page'
import { SidePanel, PanelActions, PanelError } from '@/components/admin/panel'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from '@/components/ui/sonner'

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
  success: 'bg-success-soft text-success-strong',
  failure: 'bg-destructive-soft text-destructive-strong',
  running: 'bg-info-soft text-info-strong',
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
  return d.toLocaleDateString('en-US')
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

  const [openId, setOpenId] = useState<string | null>(null)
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
        toast.success(`Seeded ${result.created} system cron jobs (${result.skipped} already existed).`)
      } else {
        toast.success('All system cron jobs already exist.')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to seed')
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
      toast.error(err instanceof Error ? err.message : 'Failed to toggle')
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this cron job? This cannot be undone.')) return
    try {
      await deleteCronJob({ data: { id } })
      await refetch()
      if (openId === id) setOpenId(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete')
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
        toast.error(`Job failed: ${result.error}`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to trigger')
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
      toast.error(err instanceof Error ? err.message : 'Failed to sync')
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
      toast.error(err instanceof Error ? err.message : 'Failed to generate config')
    } finally {
      setLoadingCfConfig(false)
    }
  }

  const handleSyncCloudflare = async () => {
    setSyncingCloudflare(true)
    try {
      const result = await syncAllToCloudflare()
      toast.success(`Synced ${result.synced} cron triggers to Cloudflare Worker`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to sync to Cloudflare')
    } finally {
      setSyncingCloudflare(false)
    }
  }

  const handleSyncOneToQStash = async (id: string) => {
    try {
      const result = await syncOneToQStash({ data: { id } })
      toast.success(`Synced: ${result.action}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to sync')
    }
  }

  const systemCount = items.filter((j) => j.isSystem).length
  const openJob = items.find((j) => j.id === openId)
  const enabledCount = items.filter((j) => j.isEnabled).length

  return (
    <Page>
      <PageHeader
        title="Cron jobs"
        count={items.length}
        description={`${enabledCount} enabled · ${systemCount} system · ${items.length - systemCount} custom`}
        actions={<div className="flex items-center gap-2">
          {systemCount === 0 && (
            <Button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              variant="outline"
            >
              <RefreshCw className={cn('size-4', seeding && 'animate-spin')} />
              {seeding ? 'Seeding...' : 'Seed system jobs'}
            </Button>
          )}
          <Button
            type="button"
            onClick={openCreate}
            variant="brand"
          >
            <Plus className="size-4" />
            Add job
          </Button>
        </div>}
      />


      <Tabs value={activeTab} onValueChange={(tab) => setActiveTab(tab as ActiveTab)} className="mt-5">
        <TabsList variant="line">
          <TabsTrigger value="jobs"><Timer />Jobs</TabsTrigger>
          <RequireRole role="super_admin">
            <TabsTrigger value="connections"><Link2 />Connections</TabsTrigger>
          </RequireRole>
        </TabsList>
      </Tabs>

      {activeTab === 'connections' && <ConnectionsPanel />}

      {activeTab === 'jobs' && <>
      <Toolbar>
        <SearchField value={search} onChange={setSearch} placeholder="Search jobs..." />

        <select
          value={providerFilter}
          onChange={(e) => setProviderFilter(e.target.value)}
          className={filterClass}
        >
          <option value="all">All providers</option>
          <option value="cloudflare">Cloudflare</option>
          <option value="upstash">Upstash</option>
          <option value="manual">Manual</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={filterClass}
        >
          <option value="all">All statuses</option>
          <option value="enabled">Enabled</option>
          <option value="disabled">Disabled</option>
          <option value="system">System only</option>
        </select>

        <Button
          type="button"
          onClick={() => setShowSyncPanel(true)}
          variant="outline" className="ml-auto"
        >
          <Cloud className="size-3.5" />
          Provider sync
        </Button>
      </Toolbar>

      <SidePanel
        open={showSyncPanel}
        onClose={() => setShowSyncPanel(false)}
        closeOnOutsideClick
        title="Provider sync"
        description="Send the jobs to the providers that run them. A job must have the matching provider set."
      >
          <div className="space-y-4">
            <div className="flex-1 rounded-lg border border-border p-4">
              <div className="flex items-center gap-2">
                <Cloud className="size-4 text-muted-foreground" />
                <h4 className="text-caption font-semibold text-foreground">Cloudflare Workers</h4>
              </div>
              <p className="mt-1 text-micro text-muted-foreground">
                Generate wrangler.toml config or sync triggers directly via the Cloudflare API.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <Button
                  type="button"
                  onClick={handleShowCfConfig}
                  disabled={loadingCfConfig}
                  variant="outline" size="sm"
                >
                  {loadingCfConfig ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <Cloud className="size-3" />
                  )}
                  Generate Config
                </Button>
                <Button
                  type="button"
                  onClick={handleSyncCloudflare}
                  disabled={syncingCloudflare}
                  variant="outline" size="sm"
                >
                  {syncingCloudflare ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <RefreshCw className="size-3" />
                  )}
                  {syncingCloudflare ? 'Syncing...' : 'Sync to Cloudflare'}
                </Button>
              </div>
              {cfConfig && (
                <div className="mt-3">
                  <pre className="max-h-48 overflow-auto rounded-lg bg-muted p-3 text-caption font-mono text-foreground">
                    {cfConfig}
                  </pre>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(cfConfig)
                      toast.success('Copied to clipboard')
                    }}
                    className="mt-2 text-micro font-medium text-muted-foreground hover:text-foreground"
                  >
                    Copy to clipboard
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 rounded-lg border border-border p-4">
              <div className="flex items-center gap-2">
                <Cloud className="size-4 text-muted-foreground" />
                <h4 className="text-caption font-semibold text-foreground">Upstash QStash</h4>
              </div>
              <p className="mt-1 text-micro text-muted-foreground">
                Sync all jobs with provider set to "Upstash" to QStash. Creates, updates, pauses, or resumes schedules.
              </p>
              <Button
                type="button"
                onClick={handleSyncQStash}
                disabled={syncingQStash}
                variant="outline" size="sm" className="mt-3"
              >
                {syncingQStash ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <RefreshCw className="size-3" />
                )}
                {syncingQStash ? 'Syncing...' : 'Sync All to QStash'}
              </Button>
              {syncResults && (
                <div className="mt-3 space-y-1">
                  {syncResults.map((r) => (
                    <div
                      key={r.slug}
                      className={cn(
                        'flex items-center gap-2 rounded px-2 py-1 text-caption',
                        r.action === 'error'
                          ? 'bg-destructive/10 text-destructive'
                          : r.action === 'skipped'
                            ? 'bg-muted text-muted-foreground'
                            : 'bg-success-soft text-success-strong',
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
      </SidePanel>

      <CronForm
        open={showForm}
        form={form}
        setForm={setForm}
        saving={saving}
        error={error}
        onSave={handleSave}
        onCancel={() => setShowForm(false)}
        isEditing={!!form.id}
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={Timer}
          title={items.length === 0 ? 'No cron jobs yet' : 'No cron jobs match your filters'}
          description={items.length === 0 ? 'Seed the system jobs to get started.' : undefined}
        />
      ) : (
        <DataTable>
          <THead>
            <Th>Job</Th>
            <Th className="hidden sm:table-cell">Schedule</Th>
            <Th className="hidden md:table-cell">Provider</Th>
            <Th>Last run</Th>
            <Th>Status</Th>
            <Th><span className="sr-only">Open</span></Th>
          </THead>
          <TBody>
            {filtered.map((job) => (
              <OpenRow key={job.id} selected={openId === job.id} onOpen={() => setOpenId(job.id)}>
                <Td>
                  <p className="font-medium text-foreground">{job.name}</p>
                  <p className="text-caption text-muted-foreground">{job.isSystem ? 'System' : 'Custom'}</p>
                </Td>
                <Td className="hidden sm:table-cell">
                  <p className="whitespace-nowrap text-foreground">{describeCron(job.schedule)}</p>
                  <p className="font-mono text-caption text-muted-foreground">{job.schedule}</p>
                </Td>
                <Td className="hidden text-muted-foreground md:table-cell">
                  {PROVIDER_LABELS[job.provider]?.label ?? job.provider}
                </Td>
                <Td>
                  <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap text-muted-foreground">
                    {formatRelativeTime(job.lastRunAt)}
                    {job.lastRunStatus && (
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-micro font-semibold capitalize',
                          STATUS_COLORS[job.lastRunStatus] ?? 'bg-muted text-muted-foreground',
                        )}
                      >
                        {job.lastRunStatus}
                      </span>
                    )}
                  </div>
                </Td>
                <Td>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-micro font-semibold',
                      job.isEnabled ? 'bg-success-soft text-success-strong' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {job.isEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </Td>
                <OpenCell label={`Open ${job.name}`} onOpen={() => setOpenId(job.id)} />
              </OpenRow>
            ))}
          </TBody>
        </DataTable>
      )}

      <SidePanel
        open={openJob !== undefined}
        onClose={() => setOpenId(null)}
        closeOnOutsideClick
        title={openJob?.name ?? 'Cron job'}
        description={openJob?.description}
      >
        {openJob && (
          <CronDetailPanel
            job={openJob}
            triggering={triggeringId === openJob.id}
            onEdit={() => openEdit(openJob)}
            onDelete={() => handleDelete(openJob.id)}
            onToggle={(enabled) => handleToggle(openJob.id, enabled)}
            onTrigger={() => handleTrigger(openJob.id)}
            onSyncQStash={() => handleSyncOneToQStash(openJob.id)}
          />
        )}
      </SidePanel>
      </>}
    </Page>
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
  const [generalForm, setGeneralForm] = useState({ cronSecret: '' })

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
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load connections')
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
        data:
          provider === 'cloudflare'
            ? { provider, cloudflare: cfForm }
            : provider === 'upstash'
              ? { provider, upstash: upstashForm }
              : { provider, general: generalForm },
      }))
      await fetchConnections()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save')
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
      toast.error(err instanceof Error ? err.message : 'Failed to delete')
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
    fieldClass

  return (
    <div className="mt-5 space-y-5">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Settings2 className="size-4 text-muted-foreground" />
          <h3 className="text-body font-semibold text-foreground">General</h3>
          {connections.general.configured && (
            <span className="rounded-full bg-success-soft px-2 py-0.5 text-micro font-semibold text-success-strong">
              {connections.general.source === 'db' ? 'DB' : 'ENV'}
            </span>
          )}
        </div>
        <p className="mt-1 text-caption text-muted-foreground">
          The secret sent with each request to the main app.
        </p>
        {connections.general.envConfigured && connections.general.source !== 'db' && (
          <p className="mt-2 text-micro text-success-strong">Using the CRON_SECRET environment variable</p>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="block text-body font-medium text-foreground">Cron Secret</span>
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
            <span className="block text-body font-medium text-foreground">App URL</span>
            <input
              type="url"
              value={connections.general.appUrl}
              readOnly
              title="Set by the THIRDNOD_URL environment variable"
              className={cn(inputClass, 'font-mono text-muted-foreground')}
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
          <h3 className="text-body font-semibold text-foreground">Cloudflare Workers</h3>
          {connections.cloudflare.configured && (
            <span className="rounded-full bg-success-soft px-2 py-0.5 text-micro font-semibold text-success-strong">
              {connections.cloudflare.source === 'db' ? 'DB' : 'ENV'}
            </span>
          )}
        </div>
        <p className="mt-1 text-caption text-muted-foreground">
          API credentials for managing Cloudflare Workers cron triggers.
        </p>
        {connections.cloudflare.envConfigured && connections.cloudflare.source !== 'db' && (
          <p className="mt-2 text-micro text-success-strong">Using environment variables (CF_API_TOKEN, CF_ACCOUNT_ID, CF_WORKER_NAME)</p>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="space-y-1">
            <span className="block text-body font-medium text-foreground">API Token</span>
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
            <span className="block text-body font-medium text-foreground">Account ID</span>
            <input
              type="text"
              value={cfForm.accountId}
              onChange={(e) => setCfForm((f) => ({ ...f, accountId: e.target.value }))}
              placeholder="Cloudflare account ID"
              className={cn(inputClass, 'font-mono')}
            />
          </label>
          <label className="space-y-1">
            <span className="block text-body font-medium text-foreground">Worker Name</span>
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
          <h3 className="text-body font-semibold text-foreground">Upstash QStash</h3>
          {connections.upstash.configured && (
            <span className="rounded-full bg-success-soft px-2 py-0.5 text-micro font-semibold text-success-strong">
              {connections.upstash.source === 'db' ? 'DB' : 'ENV'}
            </span>
          )}
        </div>
        <p className="mt-1 text-caption text-muted-foreground">
          API token for managing Upstash QStash scheduled messages.
        </p>
        {connections.upstash.envConfigured && connections.upstash.source !== 'db' && (
          <p className="mt-2 text-micro text-success-strong">Using environment variable (QSTASH_TOKEN)</p>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="block text-body font-medium text-foreground">QStash Token</span>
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
        <Button
          type="button"
          onClick={onSave}
          disabled={saving}
          variant="brand" size="sm"
        >
          {saving ? <Loader2 className="size-3 animate-spin" /> : <Shield className="size-3" />}
          {saving ? 'Saving...' : 'Save Credentials'}
        </Button>
        <Button
          type="button"
          onClick={onTest}
          disabled={testing}
          variant="outline" size="sm"
        >
          {testing ? <Loader2 className="size-3 animate-spin" /> : <Zap className="size-3" />}
          {testing ? 'Testing...' : 'Test Connection'}
        </Button>
        {configured && (
          <Button
            type="button"
            onClick={onDelete}
            variant="destructive" size="sm"
          >
            <Trash2 className="size-3" />
            Remove Saved
          </Button>
        )}
      </div>
      {testResult && (
        <div
          className={cn(
            'flex items-start gap-2 rounded-lg px-3 py-2 text-caption',
            testResult.ok ? 'bg-success-soft text-success-strong' : 'bg-destructive/10 text-destructive',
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
  open,
  form,
  setForm,
  saving,
  error,
  onSave,
  onCancel,
  isEditing,
}: {
  open: boolean
  form: FormState
  setForm: React.Dispatch<React.SetStateAction<FormState>>
  saving: boolean
  error: string
  onSave: () => void
  onCancel: () => void
  isEditing: boolean
}) {
  const inputClass =
    fieldClass

  return (
    <SidePanel
      open={open}
      onClose={onCancel}
      busy={saving}
      title={isEditing ? 'Edit cron job' : 'New cron job'}
      footer={<PanelActions onCancel={onCancel} onSave={onSave} saving={saving} label={isEditing ? 'Save' : 'Create job'} />}
    >
      <PanelError>{error}</PanelError>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="block text-body font-medium text-foreground">Name *</span>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="e.g. Stale Orders Cleanup"
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="block text-body font-medium text-foreground">Slug *</span>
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
          <span className="block text-body font-medium text-foreground">Provider *</span>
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
          <span className="block text-body font-medium text-foreground">Endpoint *</span>
          <input
            type="text"
            value={form.endpoint}
            onChange={(e) => setForm((f) => ({ ...f, endpoint: e.target.value }))}
            placeholder="/api/cron/my-job"
            className={cn(inputClass, 'font-mono')}
          />
        </label>

        <label className="space-y-1">
          <span className="block text-body font-medium text-foreground">Schedule (cron) *</span>
          <input
            type="text"
            value={form.schedule}
            onChange={(e) => setForm((f) => ({ ...f, schedule: e.target.value }))}
            placeholder="*/5 * * * *"
            className={cn(inputClass, 'font-mono')}
          />
          {form.schedule && (
            <p className="text-micro text-muted-foreground">{describeCron(form.schedule)}</p>
          )}
        </label>

        <label className="space-y-1">
          <span className="block text-body font-medium text-foreground">Timezone</span>
          <input
            type="text"
            value={form.timezone}
            onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
            placeholder="UTC"
            className={inputClass}
          />
        </label>

        <label className="space-y-1 sm:col-span-2">
          <span className="block text-body font-medium text-foreground">Description</span>
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="What does this cron job do?"
            className={inputClass}
          />
        </label>
      </div>

    </SidePanel>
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
          <p className="text-caption text-destructive">{job.lastRunError}</p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={onTrigger}
          disabled={triggering}
          variant="outline" size="sm"
        >
          {triggering ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <Play className="size-3" />
          )}
          {triggering ? 'Running...' : 'Run Now'}
        </Button>
        <Button
          type="button"
          onClick={onEdit}
          variant="outline" size="sm"
        >
          <Pencil className="size-3" />
          Edit
        </Button>
        <Button variant="outline" size="sm" onClick={() => onToggle(!job.isEnabled)}>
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
        </Button>
        {job.provider === 'upstash' && (
          <Button
            type="button"
            onClick={onSyncQStash}
            variant="outline" size="sm"
          >
            <Cloud className="size-3" />
            Sync to QStash
          </Button>
        )}
        {!job.isSystem && (
          <Button
            type="button"
            onClick={onDelete}
            variant="destructive" size="sm"
          >
            <Trash2 className="size-3" />
            Delete
          </Button>
        )}
      </div>
    </div>
  )
}

function InfoBlock({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-micro text-muted-foreground">{label}</p>
      <p className={cn('text-body font-medium text-foreground', mono && 'font-mono text-caption')}>{value}</p>
    </div>
  )
}
