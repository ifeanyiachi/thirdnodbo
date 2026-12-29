import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Plus, Loader2, X } from 'lucide-react'
import { saveSuccessHeadings } from '@/lib/admin-content.functions'
import { Button } from '@/components/ui/button'
import { inputClass } from './content-helpers'

export function SuccessHeadingsSection({ initialHeadings }: { initialHeadings: string[] }) {
  const router = useRouter()
  const [headings, setHeadings] = useState<string[]>(initialHeadings)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canAdd = headings.length < 20

  function handleAdd() {
    if (!canAdd) return
    setHeadings((prev) => [...prev, ''])
  }

  function handleRemove(index: number) {
    setHeadings((prev) => prev.filter((_, i) => i !== index))
  }

  function handleChange(index: number, value: string) {
    setHeadings((prev) => prev.map((h, i) => (i === index ? value : h)))
  }

  async function handleSave() {
    const filtered = headings.map((h) => h.trim()).filter(Boolean)
    if (filtered.length === 0) {
      setError('At least one heading is required')
      return
    }
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      await saveSuccessHeadings({ data: { headings: filtered } })
      setHeadings(filtered)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
      router.invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="mb-4">
        <h3 className="text-body font-semibold text-foreground">
          Success Headings
        </h3>
        <p className="mt-0.5 text-caption text-muted-foreground">
          These headings are randomly shown on the success modal after a nod is sent. Max 20.
        </p>
      </div>

      <div className="space-y-2">
        {headings.map((heading, index) => (
          <div key={index} className="flex items-center gap-2">
            <span className="w-6 shrink-0 text-right text-caption text-muted-foreground">
              {index + 1}.
            </span>
            <input
              type="text"
              value={heading}
              onChange={(e) => handleChange(index, e.target.value)}
              maxLength={120}
              placeholder="e.g. Thank you for being kind & loving"
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => handleRemove(index)}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
            >
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>

      {headings.length === 0 && (
        <p className="mt-2 text-body text-muted-foreground">
          No headings configured. A default will be used.
        </p>
      )}

      <div className="mt-4 flex items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={handleAdd}
          disabled={!canAdd}
          className="gap-1.5"
        >
          <Plus className="size-3.5" />
          Add heading
        </Button>
        <Button
          variant="brand"
          size="sm"
          onClick={handleSave}
          disabled={saving}
          className="gap-1.5"
        >
          {saving ? (
            <><Loader2 className="size-3.5 animate-spin" /> Saving...</>
          ) : saved ? (
            'Saved!'
          ) : (
            'Save headings'
          )}
        </Button>
        {error && (
          <span className="text-caption text-destructive">{error}</span>
        )}
      </div>

      <p className="mt-3 text-caption text-muted-foreground">
        {headings.length}/20 headings
      </p>
    </div>
  )
}
