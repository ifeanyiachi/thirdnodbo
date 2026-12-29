import { useEffect, useRef, useState } from 'react'
import { CodeField } from '@/components/admin/code-field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { submitAuthenticatorCode } from '@/lib/admin-two-factor.functions'
import { CODE_REQUIRED } from '@/lib/constants'

let askForCode: (() => Promise<boolean>) | null = null

/**
 * Runs a server call that may need a recent authenticator code. If it does, asks for one and
 * runs the call again. The server refuses before doing anything, so the first try changes nothing.
 */
export async function withCode<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action()
  } catch (error) {
    if (!(error instanceof Error) || error.message !== CODE_REQUIRED || !askForCode) throw error
    if (!(await askForCode())) throw new Error('Cancelled. Nothing was changed.', { cause: error })
    return action()
  }
}

/** Mounted once, in the admin layout. */
export function ConfirmCodeDialog() {
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const answer = useRef<((ok: boolean) => void) | null>(null)

  useEffect(() => {
    askForCode = () =>
      new Promise((resolve) => {
        answer.current?.(false)
        answer.current = resolve
        setCode('')
        setError('')
        setOpen(true)
      })
    return () => {
      askForCode = null
    }
  }, [])

  function close(ok: boolean) {
    setOpen(false)
    answer.current?.(ok)
    answer.current = null
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setPending(true)
    setError('')
    try {
      await submitAuthenticatorCode({ data: { code } })
      close(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check the code')
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close(false)}>
      <DialogContent>
        <DialogTitle>Confirm it&apos;s you</DialogTitle>
        <DialogDescription>
          This action needs a code from your authenticator app. You won&apos;t be asked again for 10 minutes.
        </DialogDescription>
        <form onSubmit={handleSubmit} className="space-y-4">
          <CodeField id="confirm-code" value={code} onChange={setCode} />
          {error && <p role="alert" className="text-body text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button variant="brand" type="submit" disabled={pending || code.trim().length < 6}>
              {pending ? 'Checking...' : 'Confirm'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
