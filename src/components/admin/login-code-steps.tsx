import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { CodeField } from '@/components/admin/code-field'
import {
  confirmAuthenticatorSetup,
  startAuthenticatorSetup,
  submitAuthenticatorCode,
} from '@/lib/admin-two-factor.functions'

const buttonClass =
  'inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50'

function ErrorBox({ message }: { message: string }) {
  if (!message) return null
  return (
    <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
      {message}
    </div>
  )
}

/** Runs one server call for a step and keeps its pending and error state. */
function useStep() {
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  async function run(action: () => Promise<void>) {
    setError('')
    setPending(true)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setPending(false)
    }
  }
  return { error, pending, run }
}

export function CodeStep({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('')
  const { error, pending, run } = useStep()
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void run(async () => {
          await submitAuthenticatorCode({ data: { code } })
          onDone()
        })
      }}
      className="space-y-4"
    >
      <ErrorBox message={error} />
      <CodeField id="code" value={code} onChange={setCode} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? 'Checking...' : 'Continue'}
      </button>
    </form>
  )
}

export function SetupStep({ onDone }: { onDone: () => void }) {
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null)
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null)
  const [code, setCode] = useState('')
  const { error, pending, run } = useStep()

  if (backupCodes) {
    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-sm font-semibold">Save your backup codes</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            If you lose your phone, each of these signs you in once. Keep them somewhere safe. They won&apos;t be shown
            again.
          </p>
        </div>
        <ul className="space-y-1 rounded-md border border-border bg-muted/50 p-3 text-center font-mono text-sm">
          {backupCodes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <button type="button" onClick={onDone} className={buttonClass}>
          I&apos;ve saved them
        </button>
      </div>
    )
  }

  if (!setup) {
    return (
      <div className="space-y-4">
        <ErrorBox message={error} />
        <p className="text-sm text-muted-foreground">
          Admin accounts need a code from an authenticator app as well as a password. Install one on your phone first,
          such as Google Authenticator or Microsoft Authenticator.
        </p>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(async () => setSetup(await startAuthenticatorSetup()))}
          className={buttonClass}
        >
          {pending ? 'Loading...' : 'Set up authenticator app'}
        </button>
      </div>
    )
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void run(async () => setBackupCodes((await confirmAuthenticatorSetup({ data: { code } })).backupCodes))
      }}
      className="space-y-4"
    >
      <ErrorBox message={error} />
      <p className="text-sm text-muted-foreground">
        Scan this with your authenticator app, then enter the code it shows.
      </p>
      <div className="flex justify-center rounded-md border border-border bg-white p-4">
        <QRCodeSVG value={setup.uri} size={176} title="QR code for your authenticator app" />
      </div>
      <p className="text-xs text-muted-foreground">
        Can&apos;t scan it? Enter this key instead:{' '}
        <span className="break-all font-mono text-foreground">{setup.secret.match(/.{4}/g)?.join(' ')}</span>
      </p>
      <CodeField id="setup-code" value={code} onChange={setCode} allowBackup={false} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? 'Checking...' : 'Turn on'}
      </button>
    </form>
  )
}
