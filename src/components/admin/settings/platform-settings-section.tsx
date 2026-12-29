import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Pencil, CheckCircle2 } from 'lucide-react'
import {
  getPlatformSettings,
  updatePlatformSetting,
} from '@/lib/admin-settings.functions'
import { Button } from '@/components/ui/button'
import { textareaFieldClass } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { Modal, PanelActions, PanelError } from '@/components/admin/panel'

type SettingRow = Awaited<ReturnType<typeof getPlatformSettings>>[number]

export function PlatformSettingsSection({ items, canEdit }: { items: SettingRow[]; canEdit: boolean }) {
  const router = useRouter()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [isPending, setIsPending] = useState(false)
  const [savedId, setSavedId] = useState<string | null>(null)
  const [error, setError] = useState('')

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
    setSavedId(null)
    setError('')
  }

  function cancelEdit() {
    setEditingId(null)
    setEditValue('')
    setSavedId(null)
    setError('')
  }

  async function handleSave(id: string) {
    setIsPending(true)
    setSavedId(null)
    setError('')
    try {
      let parsed: unknown
      try {
        parsed = JSON.parse(editValue)
      } catch {
        parsed = editValue
      }
      await updatePlatformSetting({ data: { id, value: parsed } })
      setSavedId(id)
      setEditingId(null)
      router.invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the setting')
    } finally {
      setIsPending(false)
    }
  }

  const editing = items.find((i) => i.id === editingId)

  return (
    <div>
      <div className="mb-4">
        <p className="text-body text-muted-foreground">
          {items.length} setting{items.length !== 1 ? 's' : ''} configured. These values control platform behavior.
          {!canEdit && ' Only a super admin can change them.'}
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-12 text-center text-body text-muted-foreground">
          No platform settings found. Run the seed script to populate defaults.
        </div>
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border bg-card">
          {items.map((item) => (
            <div key={item.id} className="group px-5 py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-mono text-body font-medium text-foreground">
                      {item.key}
                    </p>
                    {savedId === item.id && (
                      <span className="flex items-center gap-1 text-micro text-success-strong">
                        <CheckCircle2 className="size-3" />
                        Saved
                      </span>
                    )}
                  </div>
                  {item.description && (
                    <p className="mt-0.5 text-caption text-muted-foreground">
                      {item.description}
                    </p>
                  )}
                </div>

                {canEdit && item.editable && (
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    onClick={() => startEdit(item)}
                    className="shrink-0 "
                  >
                    <Pencil className="size-3" />
                  </Button>
                )}
              </div>

                <div className="mt-1.5">
                  <code className="text-caption text-muted-foreground">
                    {item.valueJson}
                  </code>
                </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={editing !== undefined}
        onClose={cancelEdit}
        busy={isPending}
        title={<span className="font-mono">{editing?.key}</span>}
        description={editing?.description}
        footer={<PanelActions onCancel={cancelEdit} onSave={() => editing && handleSave(editing.id)} saving={isPending} />}
      >
        <PanelError>{error}</PanelError>
        <textarea
          aria-label={`Value of ${editing?.key}`}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          className={cn(textareaFieldClass, 'resize-y font-mono')}
          rows={editValue.includes('\n') ? Math.min(editValue.split('\n').length + 1, 16) : 2}
          spellCheck={false}
        />
      </Modal>
    </div>
  )
}
