import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import {
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Zap,
  Key,
} from 'lucide-react'
import { toast } from '@/components/ui/sonner'
import { saveAdminAiSettings, testAdminAiConnection } from '@/lib/admin-ai-agent.functions'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { withCode } from '@/components/admin/confirm-code'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

type ConnectionForm = {
  openrouterApiKey: string
  modelSlotA: string
  modelSlotB: string
  activeModelSlot: 'a' | 'b'
}

export function ConnectionSection({
  settings,
}: {
  settings: {
    openrouterApiKey: string | null
    hasApiKey: boolean
    modelSlotA: string | null
    modelSlotB: string | null
    activeModelSlot: string
  } | null
}) {
  const router = useRouter()
  const [form, setForm] = useState<ConnectionForm>({
    openrouterApiKey: '',
    modelSlotA: settings?.modelSlotA ?? 'anthropic/claude-sonnet-4',
    modelSlotB: settings?.modelSlotB ?? '',
    activeModelSlot: (settings?.activeModelSlot as 'a' | 'b') ?? 'a',
  })
  const [showKey, setShowKey] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [isTesting, setIsTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ success: boolean; error?: string; model: string } | null>(null)

  async function handleSave() {
    setIsPending(true)
    try {
      const data: Record<string, unknown> = {
        modelSlotA: form.modelSlotA.trim() || null,
        modelSlotB: form.modelSlotB.trim() || null,
        activeModelSlot: form.activeModelSlot,
      }
      if (form.openrouterApiKey.trim()) {
        data.openrouterApiKey = form.openrouterApiKey.trim()
      }
      await withCode(() => saveAdminAiSettings({ data }))
      setForm((f) => ({ ...f, openrouterApiKey: '' }))
      toast.success('Connection settings saved')
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save connection settings')
    } finally {
      setIsPending(false)
    }
  }

  async function handleTest() {
    setIsTesting(true)
    setTestResult(null)
    try {
      const result = await testAdminAiConnection()
      setTestResult(result)
    } catch (err) {
      setTestResult({ success: false, error: err instanceof Error ? err.message : 'Test failed', model: '' })
    } finally {
      setIsTesting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Status */}
      <div
        className={cn(
          'flex items-center gap-3 rounded-xl border px-5 py-4',
          settings?.hasApiKey
            ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30'
            : 'border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30',
        )}
      >
        {settings?.hasApiKey ? (
          <Key className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <AlertCircle className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">
            {settings?.hasApiKey ? 'API key configured' : 'No API key configured'}
          </p>
          <p className="text-xs text-muted-foreground">
            {settings?.hasApiKey
              ? `Key: ${settings.openrouterApiKey}`
              : 'Enter your OpenRouter API key below to enable the AI agent'}
          </p>
        </div>
      </div>

      {/* API Key */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="mb-4 text-sm font-semibold text-foreground">OpenRouter API Key</h3>
        <div className="space-y-1.5">
          <label htmlFor="api-key" className="text-sm font-medium text-foreground">
            API Key {settings?.hasApiKey && <span className="text-xs text-muted-foreground">(leave blank to keep current)</span>}
          </label>
          <div className="relative">
            <input
              type={showKey ? 'text' : 'password'}
              id="api-key"
              value={form.openrouterApiKey}
              onChange={(e) => setForm({ ...form, openrouterApiKey: e.target.value })}
              placeholder={settings?.hasApiKey ? '••••••••' : 'sk-or-v1-...'}
              className={cn(inputClass, 'pr-10')}
            />
            <button
              type="button"
              onClick={() => setShowKey(!showKey)}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
            >
              {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Model Slots */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="mb-4 text-sm font-semibold text-foreground">Model Configuration</h3>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="model-a" className="text-sm font-medium text-foreground">
              Model Slot A
              {form.activeModelSlot === 'a' && (
                <span className="ml-1.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  Active
                </span>
              )}
            </label>
            <input
              type="text"
              id="model-a"
              value={form.modelSlotA}
              onChange={(e) => setForm({ ...form, modelSlotA: e.target.value })}
              placeholder="anthropic/claude-sonnet-4"
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="model-b" className="text-sm font-medium text-foreground">
              Model Slot B
              {form.activeModelSlot === 'b' && (
                <span className="ml-1.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  Active
                </span>
              )}
            </label>
            <input
              type="text"
              id="model-b"
              value={form.modelSlotB}
              onChange={(e) => setForm({ ...form, modelSlotB: e.target.value })}
              placeholder="google/gemini-2.5-flash"
              className={inputClass}
            />
          </div>
        </div>
        <div className="mt-4 space-y-1.5">
          <label htmlFor="active-slot" className="text-sm font-medium text-foreground">Active Slot</label>
          <select
            id="active-slot"
            value={form.activeModelSlot}
            onChange={(e) => setForm({ ...form, activeModelSlot: e.target.value as 'a' | 'b' })}
            className="h-9 w-48 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          >
            <option value="a">Slot A{form.modelSlotA ? ` — ${form.modelSlotA}` : ''}</option>
            <option value="b">Slot B{form.modelSlotB ? ` — ${form.modelSlotB}` : ''}</option>
          </select>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-3">
        <Button onClick={handleSave} disabled={isPending}>
          {isPending ? <Loader2 className="size-3.5 animate-spin" /> : null}
          {isPending ? 'Saving...' : 'Save Connection'}
        </Button>
        <Button variant="outline" onClick={handleTest} disabled={isTesting || !settings?.hasApiKey}>
          {isTesting ? <Loader2 className="size-3.5 animate-spin" /> : <Zap className="size-3.5" />}
          {isTesting ? 'Testing...' : 'Test Connection'}
        </Button>
      </div>

      {testResult && (
        <div
          className={cn(
            'flex items-center gap-2 text-xs',
            testResult.success ? 'text-emerald-600' : 'text-destructive',
          )}
        >
          {testResult.success ? (
            <CheckCircle2 className="size-3.5 shrink-0" />
          ) : (
            <AlertCircle className="size-3.5 shrink-0" />
          )}
          <span>
            {testResult.success
              ? `Connection successful — model: ${testResult.model}`
              : testResult.error}
          </span>
        </div>
      )}
    </div>
  )
}
