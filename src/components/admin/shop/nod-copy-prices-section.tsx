import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { saveNodCopyPrices, type NodCopyPrices } from '@/lib/admin-shipping.functions'
import { Button } from '@/components/ui/button'
import { RequireRole, useHasRole } from '@/components/admin/require-role'

const COPIES = [
  { key: 'printed', label: 'Printed copy' },
  { key: 'handwritten', label: 'Handwritten copy' },
] as const

/** Prices for the paper copy a sender can add to a nod. Delivery comes from the prices below. */
export function NodCopyPricesSection({ prices }: { prices: NodCopyPrices }) {
  const router = useRouter()
  const canEdit = useHasRole('admin')
  const [form, setForm] = useState({ printed: prices.printed ?? '', handwritten: prices.handwritten ?? '' })
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState('')

  async function handleSave(e: { preventDefault: () => void }) {
    e.preventDefault()
    setError('')
    setStatus('saving')
    try {
      await saveNodCopyPrices({ data: { printed: form.printed.trim() || null, handwritten: form.handwritten.trim() || null } })
      await router.invalidate()
      setStatus('saved')
    } catch (err) {
      setStatus('idle')
      setError(err instanceof Error ? err.message : 'Could not save the prices')
    }
  }

  return (
    <form onSubmit={handleSave} className="mb-8 rounded-xl border border-border bg-card p-6">
      <h2 className="text-body font-semibold text-foreground">Nod copies</h2>
      <p className="mt-0.5 text-body text-muted-foreground">
        What senders pay for a paper copy of their nod. Delivery is added from the prices below. Leave a price empty to stop offering that copy.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        {COPIES.map(({ key, label }) => (
          <div key={key} className="space-y-1.5">
            <label htmlFor={`copy-${key}`} className="block text-body font-medium text-foreground">{label}</label>
            <div className="flex h-11 w-52 items-center rounded-lg border-[1.5px] border-border focus-within:border-brand focus-within:ring-1 focus-within:ring-brand/20">
              <span aria-hidden="true" className="pl-3 text-body text-muted-foreground">₦</span>
              <input
                id={`copy-${key}`}
                inputMode="decimal"
                readOnly={!canEdit}
                value={form[key]}
                onChange={(e) => { setForm({ ...form, [key]: e.target.value }); setStatus('idle') }}
                placeholder="Not offered"
                className="w-full bg-transparent px-2 py-2 text-body text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
              />
            </div>
          </div>
        ))}
        <RequireRole>
          <Button variant="brand" size="lg" type="submit" disabled={status === 'saving'}>
            {status === 'saving' ? 'Saving...' : status === 'saved' ? 'Saved' : 'Save prices'}
          </Button>
        </RequireRole>
      </div>
      {error && <p role="alert" className="mt-3 text-body text-destructive">{error}</p>}
    </form>
  )
}
