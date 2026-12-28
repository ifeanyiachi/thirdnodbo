import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Pencil, Loader2, CheckCircle2 } from 'lucide-react'
import {
  getPlatformSettings,
  updatePlatformSetting,
} from '@/lib/admin-settings.functions'
import { Button } from '@/components/ui/button'

type SettingRow = Awaited<ReturnType<typeof getPlatformSettings>>[number]

export function PlatformSettingsSection({ items, canEdit }: { items: SettingRow[]; canEdit: boolean }) {
  const router = useRouter()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [isPending, setIsPending] = useState(false)
  const [saveResult, setSaveResult] = useState<{ id: string; ok: boolean } | null>(null)

  function startEdit(item: SettingRow) {
    setEditingId(item.id)
    try {
      const parsed = JSON.parse(item.valueJson)
      setEditValue(
        typeof parsed === 'string' ? parsed : JSON.stringify(parsed, null, 2),
      )
    } catch {
      setEditValue(item.valueJson)
    }
    setSaveResult(null)
  }

  function cancelEdit() {
    setEditingId(null)
    setEditValue('')
    setSaveResult(null)
  }

  async function handleSave(id: string) {
    setIsPending(true)
    setSaveResult(null)
    try {
      let parsed: unknown
      try {
        parsed = JSON.parse(editValue)
      } catch {
        parsed = editValue
      }
      await updatePlatformSetting({ data: { id, value: parsed } })
      setSaveResult({ id, ok: true })
      setEditingId(null)
      router.invalidate()
    } catch {
      setSaveResult({ id, ok: false })
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div>
      <div className="mb-4">
        <p className="text-sm text-muted-foreground">
          {items.length} setting{items.length !== 1 ? 's' : ''} configured. These values control platform behavior.
          {!canEdit && ' Only a super admin can change them.'}
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          No platform settings found. Run the seed script to populate defaults.
        </div>
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border bg-card">
          {items.map((item) => (
            <div key={item.id} className="group px-5 py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-mono text-sm font-medium text-foreground">
                      {item.key}
                    </p>
                    {saveResult?.id === item.id && saveResult.ok && (
                      <span className="flex items-center gap-1 text-[11px] text-emerald-600">
                        <CheckCircle2 className="size-3" />
                        Saved
                      </span>
                    )}
                  </div>
                  {item.description && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {item.description}
                    </p>
                  )}
                </div>

                {canEdit && item.editable && editingId !== item.id && (
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    onClick={() => startEdit(item)}
                    className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
                  >
                    <Pencil className="size-3" />
                  </Button>
                )}
              </div>

              {editingId === item.id ? (
                <div className="mt-3">
                  <textarea
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    className="w-full resize-y border border-border bg-background px-3 py-2 font-mono text-xs text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
                    rows={editValue.includes('\n') ? Math.min(editValue.split('\n').length + 1, 10) : 2}
                    spellCheck={false}
                  />
                  <div className="mt-2 flex items-center gap-2">
                    <Button
                      size="xs"
                      onClick={() => handleSave(item.id)}
                      disabled={isPending}
                    >
                      {isPending ? <Loader2 className="size-3 animate-spin" /> : null}
                      Save
                    </Button>
                    <Button size="xs" variant="ghost" onClick={cancelEdit}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-1.5">
                  <code className="text-xs text-muted-foreground">
                    {item.valueJson}
                  </code>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
