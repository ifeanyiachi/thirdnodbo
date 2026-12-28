import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { toast } from '@/components/ui/sonner'
import { saveAdminAiSettings } from '@/lib/admin-ai-agent.functions'
import { Button } from '@/components/ui/button'
const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

type RateLimitForm = {
  sessionMessageLimit: string
  userMessageLimit: string
  userLimitPeriod: 'daily' | 'weekly' | 'monthly' | ''
  guestMessageLimit: string
  guestLimitPeriod: 'hourly' | 'daily' | ''
}

export function RateLimitsSection({
  settings,
  usageStats,
}: {
  settings: {
    sessionMessageLimit: number | null
    userMessageLimit: number | null
    userLimitPeriod: string | null
    guestMessageLimit: number | null
    guestLimitPeriod: string | null
    visibility: Record<string, { enabled: boolean; requireAuth: boolean }> | null
  } | null
  usageStats: { totalMessages: number; activeUsers: number; totalUsers: number }
}) {
  const router = useRouter()
  const [form, setForm] = useState<RateLimitForm>({
    sessionMessageLimit: settings?.sessionMessageLimit ? String(settings.sessionMessageLimit) : '',
    userMessageLimit: settings?.userMessageLimit ? String(settings.userMessageLimit) : '',
    userLimitPeriod: (settings?.userLimitPeriod as RateLimitForm['userLimitPeriod']) ?? '',
    guestMessageLimit: settings?.guestMessageLimit ? String(settings.guestMessageLimit) : '',
    guestLimitPeriod: (settings?.guestLimitPeriod as RateLimitForm['guestLimitPeriod']) ?? '',
  })
  const guestsAllowed = Object.values(settings?.visibility ?? {}).some(
    (p) => p.enabled && !p.requireAuth,
  )
  const guestDefault = !form.guestMessageLimit || !form.guestLimitPeriod
  const [isPending, setIsPending] = useState(false)

  async function handleSave() {
    setIsPending(true)
    try {
      await saveAdminAiSettings({
        data: {
          sessionMessageLimit: form.sessionMessageLimit ? parseInt(form.sessionMessageLimit) : null,
          userMessageLimit: form.userMessageLimit ? parseInt(form.userMessageLimit) : null,
          userLimitPeriod: form.userLimitPeriod || null,
          guestMessageLimit: form.guestMessageLimit ? parseInt(form.guestMessageLimit) : null,
          guestLimitPeriod: form.guestLimitPeriod || null,
        },
      })
      toast.success('Rate limit settings saved')
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save rate limit settings')
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Usage Stats */}
      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-xl border border-border bg-card px-5 py-4">
          <p className="text-2xl font-semibold text-foreground">{usageStats.totalMessages}</p>
          <p className="text-xs text-muted-foreground">Total messages sent</p>
        </div>
        <div className="rounded-xl border border-border bg-card px-5 py-4">
          <p className="text-2xl font-semibold text-foreground">{usageStats.activeUsers}</p>
          <p className="text-xs text-muted-foreground">Active users</p>
        </div>
        <div className="rounded-xl border border-border bg-card px-5 py-4">
          <p className="text-2xl font-semibold text-foreground">{usageStats.totalUsers}</p>
          <p className="text-xs text-muted-foreground">Total users tracked</p>
        </div>
      </div>

      {/* Session Limits */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="mb-1 text-sm font-semibold text-foreground">Session Limit</h3>
        <p className="mb-4 text-xs text-muted-foreground">
          Maximum messages per chat session (page visit). Leave blank for unlimited.
        </p>
        <div className="max-w-xs space-y-1.5">
          <label htmlFor="session-limit" className="text-sm font-medium text-foreground">
            Messages per session
          </label>
          <input
            type="number"
            id="session-limit"
            value={form.sessionMessageLimit}
            onChange={(e) => setForm({ ...form, sessionMessageLimit: e.target.value })}
            placeholder="e.g. 30"
            min="1"
            className={inputClass}
          />
        </div>
      </div>

      {/* User Limits */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="mb-1 text-sm font-semibold text-foreground">Per-User Rate Limit</h3>
        <p className="mb-4 text-xs text-muted-foreground">
          Maximum messages per user within a rolling period. If the number or the period is
          blank, it is 50 a day.
        </p>
        <div className="grid grid-cols-2 gap-4 max-w-lg">
          <div className="space-y-1.5">
            <label htmlFor="user-limit" className="text-sm font-medium text-foreground">
              Messages per period
            </label>
            <input
              type="number"
              id="user-limit"
              value={form.userMessageLimit}
              onChange={(e) => setForm({ ...form, userMessageLimit: e.target.value })}
              placeholder="e.g. 100"
              min="1"
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="user-period" className="text-sm font-medium text-foreground">
              Period
            </label>
            <select
              id="user-period"
              value={form.userLimitPeriod}
              onChange={(e) =>
                setForm({ ...form, userLimitPeriod: e.target.value as RateLimitForm['userLimitPeriod'] })
              }
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
            >
              <option value="">No period</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>
        </div>
      </div>

      {/* Guest Limits */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="mb-1 text-sm font-semibold text-foreground">Guest Rate Limit</h3>
        <p className="mb-4 text-xs text-muted-foreground">
          Maximum messages for signed-out visitors, counted per IP address. Only applies where a
          placement has "Require authentication" turned off. If the number or the period
          is blank, it is 20 a day.
        </p>
        <div className="grid grid-cols-2 gap-4 max-w-lg">
          <div className="space-y-1.5">
            <label htmlFor="guest-limit" className="text-sm font-medium text-foreground">
              Messages per period
            </label>
            <input
              type="number"
              id="guest-limit"
              value={form.guestMessageLimit}
              onChange={(e) => setForm({ ...form, guestMessageLimit: e.target.value })}
              placeholder="e.g. 20"
              min="1"
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="guest-period" className="text-sm font-medium text-foreground">
              Period
            </label>
            <select
              id="guest-period"
              value={form.guestLimitPeriod}
              onChange={(e) =>
                setForm({ ...form, guestLimitPeriod: e.target.value as RateLimitForm['guestLimitPeriod'] })
              }
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
            >
              <option value="">No period</option>
              <option value="hourly">Hourly</option>
              <option value="daily">Daily</option>
            </select>
          </div>
        </div>
        {guestsAllowed && guestDefault && (
          <p className="mt-4 text-xs text-amber-700">
            Guests can use AI on at least one placement. Until you set both a number and a period, they
            get 20 messages a day.
          </p>
        )}
      </div>

      {/* Save */}
      <div className="flex items-center gap-3">
        <Button onClick={handleSave} disabled={isPending}>
          {isPending ? <Loader2 className="size-3.5 animate-spin" /> : null}
          {isPending ? 'Saving...' : 'Save Rate Limits'}
        </Button>
      </div>

    </div>
  )
}
