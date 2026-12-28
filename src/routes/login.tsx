import { createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { CodeStep, SetupStep } from '@/components/admin/login-code-steps'
import { getLoginStep } from '@/lib/admin-two-factor.functions'
import { signIn, signOut } from '@/lib/auth-client'

export const Route = createFileRoute('/login')({
  loader: async () => {
    const step = await getLoginStep()
    if (step === 'done') throw redirect({ to: '/dashboard' })
    return { step }
  },
  component: LoginPage,
})

const STEP_TEXT = {
  password: 'Sign in with your admin account',
  code: 'Enter the code from your authenticator app',
  setup: 'Protect your account',
}

function LoginPage() {
  const { step } = Route.useLoaderData()
  const navigate = useNavigate()
  const router = useRouter()
  const goToDashboard = () => navigate({ to: '/dashboard' })
  const nextStep = () => router.invalidate()

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="w-full max-w-sm space-y-6 px-4 py-8">
        <div className="text-center">
          <h1 className="text-xl font-bold tracking-tight">
            <span style={{ color: 'var(--brand)' }}>thirdnod</span>
            <span className="ml-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              admin
            </span>
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">{STEP_TEXT[step]}</p>
        </div>

        {step === 'password' && <PasswordStep onDone={nextStep} />}
        {step === 'code' && <CodeStep onDone={goToDashboard} />}
        {step === 'setup' && <SetupStep onDone={goToDashboard} />}

        {step !== 'password' && (
          <button
            type="button"
            onClick={() => signOut().then(nextStep)}
            className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
          >
            Use a different account
          </button>
        )}
      </div>
    </div>
  )
}

function PasswordStep({ onDone }: { onDone: () => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const result = await signIn.email({ email, password })
      if (result.error) {
        setError(result.error.message ?? 'Login failed')
        return
      }
      await onDone()
    } catch {
      setError('An unexpected error occurred')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="space-y-2">
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <input
          id="email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          placeholder="admin@thirdnod.com"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="password" className="text-sm font-medium">
          Password
        </label>
        <input
          id="password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
      >
        {loading ? 'Signing in...' : 'Sign in'}
      </button>
    </form>
  )
}
