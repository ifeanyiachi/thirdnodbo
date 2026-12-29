import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { toast } from '@/components/ui/sonner'
import { saveAdminAiSettings } from '@/lib/admin-ai-agent.functions'
import { Button } from '@/components/ui/button'
import { ToggleField } from '@/components/admin/toggle-field'
type PlacementConfig = { enabled: boolean; requireAuth: boolean }

const PLACEMENTS: { key: string; label: string; description: string }[] = [
  {
    key: 'nodCreation',
    label: 'Nod Creation',
    description: 'Show AI assistant on the new nod page',
  },
  {
    key: 'shop',
    label: 'Gift Shop',
    description: 'Show AI assistant on the shop/browse page',
  },
  {
    key: 'workspaceNods',
    label: 'Workspace Nods',
    description: 'Show AI assistant in workspace nod views',
  },
]

export function VisibilitySection({
  settings,
}: {
  settings: {
    visibility: Record<string, PlacementConfig> | null
  } | null
}) {
  const router = useRouter()
  const initial = settings?.visibility ?? {}
  const [config, setConfig] = useState<Record<string, PlacementConfig>>(
    Object.fromEntries(
      PLACEMENTS.map(({ key }) => [
        key,
        initial[key] ?? { enabled: false, requireAuth: true },
      ]),
    ),
  )
  const [isPending, setIsPending] = useState(false)

  function updatePlacement(key: string, field: keyof PlacementConfig, value: boolean) {
    setConfig((prev) => ({
      ...prev,
      [key]: { ...prev[key], [field]: value },
    }))
  }

  async function handleSave() {
    setIsPending(true)
    try {
      await saveAdminAiSettings({ data: { visibility: config } })
      toast.success('Visibility settings saved')
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save visibility settings')
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="mb-1 text-body font-semibold text-foreground">Placement Visibility</h3>
        <p className="mb-5 text-caption text-muted-foreground">
          Control where the AI chat widget appears across the platform
        </p>

        <div className="space-y-5">
          {PLACEMENTS.map(({ key, label, description }) => (
            <div key={key} className="rounded-lg border border-border px-4 py-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-body font-medium text-foreground">{label}</p>
                  <p className="text-caption text-muted-foreground">{description}</p>
                </div>
                <ToggleField
                  label=""
                  checked={config[key].enabled}
                  onChange={(v) => updatePlacement(key, 'enabled', v)}
                />
              </div>
              {config[key].enabled && (
                <div className="mt-3 border-t border-border pt-3">
                  <ToggleField
                    label="Require authentication"
                    checked={config[key].requireAuth}
                    onChange={(v) => updatePlacement(key, 'requireAuth', v)}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button variant="brand" onClick={handleSave} disabled={isPending}>
          {isPending ? <Loader2 className="size-3.5 animate-spin" /> : null}
          {isPending ? 'Saving...' : 'Save Visibility'}
        </Button>
      </div>

    </div>
  )
}
