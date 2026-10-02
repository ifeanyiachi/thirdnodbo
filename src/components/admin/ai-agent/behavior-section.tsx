import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { toast } from '@/components/ui/sonner'
import { saveAdminAiSettings } from '@/lib/admin-ai-agent.functions'
import { Button } from '@/components/ui/button'
import { ToggleField } from '@/components/admin/toggle-field'
import { cn } from '@/lib/utils'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

type BehaviorForm = {
  systemInstructions: string
  greetingMessage: string
  temperature: string
  maxTokens: string
  allowAddGiftsFromChat: boolean
}

export function BehaviorSection({
  settings,
}: {
  settings: {
    systemInstructions: string | null
    greetingMessage: string | null
    temperature: number | null
    maxTokens: number | null
    allowAddGiftsFromChat: boolean | null
  } | null
}) {
  const router = useRouter()
  const [form, setForm] = useState<BehaviorForm>({
    systemInstructions: settings?.systemInstructions ?? '',
    greetingMessage: settings?.greetingMessage ?? '',
    temperature: String(settings?.temperature ?? 0.7),
    maxTokens: String(settings?.maxTokens ?? 1024),
    allowAddGiftsFromChat: settings?.allowAddGiftsFromChat ?? true,
  })
  const [isPending, setIsPending] = useState(false)

  async function handleSave() {
    setIsPending(true)
    try {
      await saveAdminAiSettings({
        data: {
          systemInstructions: form.systemInstructions.trim() || null,
          greetingMessage: form.greetingMessage.trim() || null,
          temperature: parseFloat(form.temperature) || 0.7,
          maxTokens: parseInt(form.maxTokens) || 1024,
          allowAddGiftsFromChat: form.allowAddGiftsFromChat,
        },
      })
      toast.success('Behavior settings saved')
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save behavior settings')
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* System Instructions */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="mb-1 text-sm font-semibold text-foreground">System Instructions</h3>
        <p className="mb-4 text-xs text-muted-foreground">
          Custom behavioral instructions appended to the agent's base prompt
        </p>
        <textarea
          value={form.systemInstructions}
          onChange={(e) => setForm({ ...form, systemInstructions: e.target.value })}
          rows={8}
          placeholder="e.g. Always suggest warm, thoughtful messages. Never recommend items over $100 without asking first..."
          className={cn(inputClass, 'resize-y min-h-[120px]')}
        />
      </div>

      {/* Greeting */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="mb-1 text-sm font-semibold text-foreground">Greeting Message</h3>
        <p className="mb-4 text-xs text-muted-foreground">
          First message shown when a user opens the chat widget
        </p>
        <textarea
          value={form.greetingMessage}
          onChange={(e) => setForm({ ...form, greetingMessage: e.target.value })}
          rows={3}
          placeholder="Hi! I'm your Nod Assistant. I can help you write the perfect message or find a great gift..."
          className={cn(inputClass, 'resize-y min-h-[72px]')}
        />
      </div>

      {/* Generation Parameters */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="mb-4 text-sm font-semibold text-foreground">Generation Parameters</h3>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="temperature" className="text-sm font-medium text-foreground">
              Temperature
            </label>
            <input
              type="number"
              id="temperature"
              value={form.temperature}
              onChange={(e) => setForm({ ...form, temperature: e.target.value })}
              min="0"
              max="2"
              step="0.1"
              className={inputClass}
            />
            <p className="text-[11px] text-muted-foreground">0 = focused, 2 = creative</p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="max-tokens" className="text-sm font-medium text-foreground">
              Max Tokens
            </label>
            <input
              type="number"
              id="max-tokens"
              value={form.maxTokens}
              onChange={(e) => setForm({ ...form, maxTokens: e.target.value })}
              min="64"
              max="16384"
              step="64"
              className={inputClass}
            />
            <p className="text-[11px] text-muted-foreground">Maximum response length</p>
          </div>
        </div>
      </div>

      {/* Capabilities */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="mb-4 text-sm font-semibold text-foreground">Capabilities</h3>
        <ToggleField
          label="Allow agent to add gifts to nods"
          checked={form.allowAddGiftsFromChat}
          onChange={(v) => setForm({ ...form, allowAddGiftsFromChat: v })}
        />
        <p className="mt-1.5 ml-11 text-[11px] text-muted-foreground">
          When enabled, the agent can suggest and add products directly to the user's nod
        </p>
      </div>

      {/* Save */}
      <div className="flex items-center gap-3">
        <Button onClick={handleSave} disabled={isPending}>
          {isPending ? <Loader2 className="size-3.5 animate-spin" /> : null}
          {isPending ? 'Saving...' : 'Save Behavior'}
        </Button>
      </div>

    </div>
  )
}
