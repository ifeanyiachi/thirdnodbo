import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import {
  getFeatureFlags,
  updateFeatureFlag,
} from '@/lib/admin-settings.functions'
import { Badge } from '@/components/ui/badge'
import { ToggleField } from '@/components/admin/toggle-field'

type FlagRow = Awaited<ReturnType<typeof getFeatureFlags>>[number]

export function FeatureFlagsSection({ items }: { items: FlagRow[] }) {
  const router = useRouter()
  const [pendingId, setPendingId] = useState<string | null>(null)

  async function handleToggle(flag: FlagRow) {
    setPendingId(flag.id)
    try {
      await updateFeatureFlag({ data: { id: flag.id, enabled: !flag.enabled } })
      router.invalidate()
    } catch {
      // ignore
    } finally {
      setPendingId(null)
    }
  }

  const enabledCount = items.filter((f) => f.enabled).length

  return (
    <div>
      <div className="mb-4">
        <p className="text-body text-muted-foreground">
          {enabledCount} of {items.length} flag{items.length !== 1 ? 's' : ''} enabled.
          Toggle features on or off instantly.
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-12 text-center text-body text-muted-foreground">
          No feature flags found. Run the seed script to populate defaults.
        </div>
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border bg-card">
          {items.map((flag) => (
            <div
              key={flag.id}
              className="flex items-center gap-4 px-5 py-3.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="font-mono text-body font-medium text-foreground">
                    {flag.key}
                  </p>
                  <Badge
                    variant={flag.enabled ? 'secondary' : 'outline'}
                    className="text-micro"
                  >
                    {flag.enabled ? 'On' : 'Off'}
                  </Badge>
                </div>
                {flag.description && (
                  <p className="mt-0.5 text-caption text-muted-foreground">
                    {flag.description}
                  </p>
                )}
              </div>

              <div className="shrink-0">
                {pendingId === flag.id ? (
                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                ) : (
                  <ToggleField
                    label=""
                    checked={flag.enabled}
                    onChange={() => handleToggle(flag)}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
