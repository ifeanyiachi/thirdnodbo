import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { SetupSteps } from '@/components/admin/authenticator-steps'
import { withCode } from '@/components/admin/confirm-code'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/sonner'
import { getMyAuthenticator, turnOffAuthenticator } from '@/lib/admin-two-factor.functions'
import { Page, PageHeader } from '@/components/admin/page'

export const Route = createFileRoute('/_admin/security')({
  loader: () => getMyAuthenticator(),
  component: SecurityPage,
})

function SecurityPage() {
  const { on, backupCodesLeft } = Route.useLoaderData()
  const router = useRouter()
  const [pending, setPending] = useState(false)

  async function handleTurnOff() {
    if (!confirm('Turn off your authenticator app? You will sign in with only your password.')) return
    setPending(true)
    try {
      await withCode(() => turnOffAuthenticator())
      await router.invalidate()
      toast.success('Authenticator app turned off')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not turn it off')
    } finally {
      setPending(false)
    }
  }

  return (
    <Page>
      <PageHeader
        title="Security"
        description="How you sign in to the admin site"
      />

      <div className="mt-6">
        <div className="max-w-md rounded-xl border border-border bg-card p-6">
          <h2 className="text-body font-semibold text-foreground">Authenticator app: {on ? 'on' : 'off'}</h2>
          <p className="mt-1 mb-4 text-body text-muted-foreground">
            {on
              ? 'You enter a code from your phone when you sign in, and before refunds, store credit, role changes and changes to secrets.'
              : 'Your password is all anyone needs to sign in as you. Turn this on to also ask for a code from your phone.'}
          </p>
          {on ? (
            <>
              <p className="mb-4 text-body text-foreground">
                {backupCodesLeft} backup {backupCodesLeft === 1 ? 'code' : 'codes'} left
              </p>
              <p className="mb-4 text-caption text-muted-foreground">
                For a new phone or new backup codes, turn this off and set it up again.
              </p>
              <Button variant="outline" onClick={handleTurnOff} disabled={pending}>
                {pending ? 'Turning off...' : 'Turn off'}
              </Button>
            </>
          ) : (
            <SetupSteps onDone={() => router.invalidate()} />
          )}
        </div>
      </div>
    </Page>
  )
}
