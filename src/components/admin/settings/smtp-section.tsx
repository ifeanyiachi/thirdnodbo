import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import {
  Trash2,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Server,
  Cloud,
  CircleAlert,
} from 'lucide-react'
import {
  saveSmtpConfig,
  deleteSmtpConfig,
  testSmtpConnection,
} from '@/lib/admin-settings.functions'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

type SmtpForm = {
  host: string
  port: string
  username: string
  password: string
  fromEmail: string
  fromName: string
  encryption: 'tls' | 'ssl'
}

const EMPTY_SMTP: SmtpForm = {
  host: '',
  port: '587',
  username: '',
  password: '',
  fromEmail: '',
  fromName: '',
  encryption: 'tls',
}

export function SmtpSection({
  initialConfig,
  hasEnvFallback,
  sesRegion,
}: {
  initialConfig: {
    host: string
    port: number
    username: string
    password: string
    fromEmail: string
    fromName: string
    encryption: 'tls' | 'ssl' | 'none'
  } | null
  hasEnvFallback: boolean
  sesRegion: string | null
}) {
  const router = useRouter()
  const [form, setForm] = useState<SmtpForm>(
    initialConfig
      ? {
          host: initialConfig.host,
          port: String(initialConfig.port),
          username: initialConfig.username,
          password: initialConfig.password,
          fromEmail: initialConfig.fromEmail,
          fromName: initialConfig.fromName,
          encryption: initialConfig.encryption === 'none' ? 'tls' : initialConfig.encryption,
        }
      : EMPTY_SMTP,
  )
  const [isPending, setIsPending] = useState(false)
  const [saveResult, setSaveResult] = useState<{ ok: boolean; error?: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const [testEmail, setTestEmail] = useState('')
  const [isTesting, setIsTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; error?: string } | null>(null)

  const hasDbConfig = !!initialConfig

  // The saved password only works with the server it was entered for.
  const needsPassword =
    !!initialConfig &&
    form.password === initialConfig.password &&
    (form.host.trim() !== initialConfig.host ||
      (parseInt(form.port) || 587) !== initialConfig.port ||
      form.username.trim() !== initialConfig.username ||
      form.encryption !== initialConfig.encryption)

  async function handleSave() {
    if (!form.host.trim() || !form.fromEmail.trim()) return
    setIsPending(true)
    setSaveResult(null)
    try {
      await saveSmtpConfig({
        data: {
          host: form.host.trim(),
          port: parseInt(form.port) || 587,
          username: form.username.trim(),
          password: form.password,
          fromEmail: form.fromEmail.trim(),
          fromName: form.fromName.trim(),
          encryption: form.encryption,
        },
      })
      setSaveResult({ ok: true })
      router.invalidate()
    } catch (err) {
      setSaveResult({ ok: false, error: err instanceof Error ? err.message : 'Failed to save' })
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete() {
    setIsPending(true)
    try {
      await deleteSmtpConfig()
      setForm(EMPTY_SMTP)
      setConfirmDelete(false)
      setSaveResult(null)
      router.invalidate()
    } catch {
      // ignore
    } finally {
      setIsPending(false)
    }
  }

  async function handleTest() {
    if (!testEmail.trim()) return
    setIsTesting(true)
    setTestResult(null)
    try {
      const result = await testSmtpConnection({
        data: { recipientEmail: testEmail.trim() },
      })
      setTestResult(result)
    } catch (err) {
      setTestResult({ ok: false, error: err instanceof Error ? err.message : 'Test failed' })
    } finally {
      setIsTesting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div
        className={cn(
          'flex items-center gap-3 rounded-xl border px-5 py-4',
          hasDbConfig
            ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30'
            : hasEnvFallback
              ? 'border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/30'
              : 'border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30',
        )}
      >
        {hasDbConfig ? (
          <Server className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        ) : hasEnvFallback ? (
          <Cloud className="size-5 shrink-0 text-blue-600 dark:text-blue-400" />
        ) : (
          <CircleAlert className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">
            {hasDbConfig
              ? 'Custom SMTP configured'
              : hasEnvFallback
                ? 'Using AWS SES (environment)'
                : 'No email delivery configured'}
          </p>
          <p className="text-xs text-muted-foreground">
            {hasDbConfig
              ? `${initialConfig!.host}:${initialConfig!.port}`
              : hasEnvFallback
                ? `Region: ${sesRegion}`
                : 'Configure SMTP below or set AWS SES environment variables'}
          </p>
        </div>
      </div>

      {/* SMTP Form */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="mb-4 text-sm font-semibold text-foreground">
          SMTP Configuration
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="smtp-host" className="text-sm font-medium text-foreground">Host</label>
            <input
              type="text"
              id="smtp-host"
              value={form.host}
              onChange={(e) => setForm({ ...form, host: e.target.value })}
              placeholder="smtp.example.com"
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="smtp-port" className="text-sm font-medium text-foreground">Port</label>
            <input
              type="number"
              id="smtp-port"
              value={form.port}
              onChange={(e) => setForm({ ...form, port: e.target.value })}
              placeholder="587"
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="smtp-username" className="text-sm font-medium text-foreground">Username</label>
            <input
              type="text"
              id="smtp-username"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              placeholder="user@example.com"
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="smtp-password" className="text-sm font-medium text-foreground">Password</label>
            <input
              type="password"
              id="smtp-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="••••••••"
              aria-describedby={needsPassword ? 'smtp-password-hint' : undefined}
              className={inputClass}
            />
            {needsPassword && (
              <p id="smtp-password-hint" className="text-xs text-destructive">
                Enter the password again to change the host, port, username or encryption.
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="smtp-from-email" className="text-sm font-medium text-foreground">From Email</label>
            <input
              type="email"
              id="smtp-from-email"
              value={form.fromEmail}
              onChange={(e) => setForm({ ...form, fromEmail: e.target.value })}
              placeholder="hello@thirdnod.com"
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="smtp-from-name" className="text-sm font-medium text-foreground">From Name</label>
            <input
              type="text"
              id="smtp-from-name"
              value={form.fromName}
              onChange={(e) => setForm({ ...form, fromName: e.target.value })}
              placeholder="Thirdnod"
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="smtp-encryption" className="text-sm font-medium text-foreground">Encryption</label>
            <select
              id="smtp-encryption"
              value={form.encryption}
              onChange={(e) =>
                setForm({ ...form, encryption: e.target.value as SmtpForm['encryption'] })
              }
              className="h-8 w-full border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
            >
              <option value="tls">TLS (recommended)</option>
              <option value="ssl">SSL</option>
            </select>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2">
          <Button onClick={handleSave} disabled={isPending || needsPassword || !form.host.trim() || !form.fromEmail.trim()}>
            {isPending ? <Loader2 className="size-3.5 animate-spin" /> : null}
            {isPending ? 'Saving...' : 'Save Configuration'}
          </Button>
          {hasDbConfig && !confirmDelete && (
            <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-3.5" />
              Remove
            </Button>
          )}
          {confirmDelete && (
            <div className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-1.5">
              <p className="text-xs text-destructive">Remove SMTP config?</p>
              <Button size="xs" variant="destructive" onClick={handleDelete} disabled={isPending}>
                Yes
              </Button>
              <Button size="xs" variant="ghost" onClick={() => setConfirmDelete(false)}>
                No
              </Button>
            </div>
          )}
        </div>

        {saveResult && (
          <p className={cn('mt-3 text-xs', saveResult.ok ? 'text-emerald-600' : 'text-destructive')}>
            {saveResult.ok ? 'Configuration saved successfully.' : saveResult.error}
          </p>
        )}
      </div>

      {/* Test Email */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="mb-4 text-sm font-semibold text-foreground">
          Send Test Email
        </h3>
        <div className="flex items-end gap-3">
          <div className="flex-1 space-y-1.5">
            <label htmlFor="test-email" className="text-sm font-medium text-foreground">Recipient</label>
            <input
              type="email"
              id="test-email"
              value={testEmail}
              onChange={(e) => {
                setTestEmail(e.target.value)
                setTestResult(null)
              }}
              placeholder="you@example.com"
              className={inputClass}
            />
          </div>
          <Button
            onClick={handleTest}
            disabled={isTesting || !testEmail.trim()}
            variant="outline"
          >
            {isTesting ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
            {isTesting ? 'Sending...' : 'Send Test'}
          </Button>
        </div>
        {testResult && (
          <div
            className={cn(
              'mt-3 flex items-center gap-2 text-xs',
              testResult.ok ? 'text-emerald-600' : 'text-destructive',
            )}
          >
            {testResult.ok ? (
              <CheckCircle2 className="size-3.5 shrink-0" />
            ) : (
              <AlertCircle className="size-3.5 shrink-0" />
            )}
            {testResult.ok ? 'Test email sent successfully!' : testResult.error}
          </div>
        )}
      </div>
    </div>
  )
}
