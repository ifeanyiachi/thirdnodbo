import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { saveUnknownAddressPrice } from '@/lib/admin-shipping.functions'
import { Button } from '@/components/ui/button'
import { RequireRole, useHasRole } from '@/components/admin/require-role'

/** One delivery price for gifts whose sender doesn't know the address, wherever they end up going. */
export function UnknownAddressPriceSection({ price }: { price: string | null }) {
  const router = useRouter()
  const canEdit = useHasRole('admin')
  const [value, setValue] = useState(price ?? '')
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState('')

  async function handleSave(e: { preventDefault: () => void }) {
    e.preventDefault()
    setError('')
    setStatus('saving')
    try {
      await saveUnknownAddressPrice({ data: { price: value.trim() || null } })
      await router.invalidate()
      setStatus('saved')
    } catch (err) {
      setStatus('idle')
      setError(err instanceof Error ? err.message : 'Could not save the price')
    }
  }

  return (
    <form onSubmit={handleSave} className="mb-8 rounded-xl border border-border bg-card p-6">
      <h2 className="text-body font-semibold text-foreground">Gifts to an unknown address</h2>
      <p className="mt-0.5 text-body text-muted-foreground">
        Senders can pay without knowing where a gift goes, and the recipient adds the address when they claim it. This is what they pay for delivery, anywhere in Nigeria. Whatever it really costs, nothing more is charged or returned. Leave it empty to stop offering this.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <div className="space-y-1.5">
          <label htmlFor="unknown-address-price" className="block text-body font-medium text-foreground">Delivery price</label>
          <div className="flex h-11 w-52 items-center rounded-lg border-[1.5px] border-border focus-within:border-brand focus-within:ring-1 focus-within:ring-brand/20">
            <span aria-hidden="true" className="pl-3 text-body text-muted-foreground">₦</span>
            <input
              id="unknown-address-price"
              inputMode="decimal"
              readOnly={!canEdit}
              value={value}
              onChange={(e) => { setValue(e.target.value); setStatus('idle') }}
              placeholder="Not offered"
              className="w-full bg-transparent px-2 py-2 text-body text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
            />
          </div>
        </div>
        <RequireRole>
          <Button variant="brand" size="lg" type="submit" disabled={status === 'saving'}>
            {status === 'saving' ? 'Saving...' : status === 'saved' ? 'Saved' : 'Save price'}
          </Button>
        </RequireRole>
      </div>
      {error && <p role="alert" className="mt-3 text-body text-destructive">{error}</p>}
    </form>
  )
}
