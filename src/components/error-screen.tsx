import { useState } from 'react'
import { useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { RotateCcw, ArrowLeft, Home, LogIn, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  NotFoundIllustration,
  PermissionIllustration,
  NetworkIllustration,
  GenericErrorIllustration,
} from '@/components/error-illustrations'

type ErrorCategory = 'not-found' | 'permission' | 'network' | 'generic'

function classifyError(error: Error): ErrorCategory {
  const msg = error?.message?.toLowerCase() ?? ''
  if (msg.includes('not found')) return 'not-found'
  if (
    msg.includes('access required') ||
    msg.includes('not a workspace member') ||
    msg.includes('forbidden') ||
    msg.includes('not authorized')
  )
    return 'permission'
  if (
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('load failed') ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  )
    return 'network'
  return 'generic'
}

const ERROR_CONFIG = {
  'not-found': {
    illustration: NotFoundIllustration,
    heading: "We couldn't find that",
    body: "The page or item you're looking for may have been moved or no longer exists.",
  },
  permission: {
    illustration: PermissionIllustration,
    heading: "You don't have access",
    body: "You don't have permission to view this page. Contact a super admin if you think this is a mistake.",
  },
  network: {
    illustration: NetworkIllustration,
    heading: 'Connection problem',
    body: "We're having trouble reaching the server. Check your internet connection and try again.",
  },
  generic: {
    illustration: GenericErrorIllustration,
    heading: 'Something unexpected happened',
    body: "We ran into an issue loading this page. If the problem persists, try signing out and back in.",
  },
} as const

export function ErrorScreen({ error: thrown, reset }: Pick<ErrorComponentProps, 'error' | 'reset'>) {
  const router = useRouter()
  // Routes can throw anything; the screen reads message/stack off an Error.
  const error = thrown instanceof Error ? thrown : new Error(typeof thrown === 'string' ? thrown : 'Unknown error')
  const [showDetails, setShowDetails] = useState(false)

  const msg = error?.message ?? ''
  const isAuthError =
    msg.includes('Unauthorized') || msg.includes('session') || msg.includes('Session')

  if (isAuthError) {
    router.navigate({ to: '/login' })
    return null
  }

  const category = classifyError(error)
  const config = ERROR_CONFIG[category]
  const Illustration = config.illustration

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="mx-auto max-w-md text-center">
        <Illustration className="mx-auto" />

        <h1 className="mt-5 text-title-sm text-foreground">{config.heading}</h1>
        <p className="mx-auto mt-2 max-w-sm text-body text-balance text-muted-foreground">
          {config.body}
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {category === 'network' || category === 'generic' ? (
            <Button variant="brand" onClick={() => (reset ? reset() : router.invalidate())}>
              <RotateCcw data-icon="inline-start" /> Try again
            </Button>
          ) : (
            <Button variant="brand" onClick={() => router.history.back()}>
              <ArrowLeft data-icon="inline-start" /> Go back
            </Button>
          )}
          <Button variant="outline" onClick={() => router.navigate({ to: '/dashboard' })}>
            <Home data-icon="inline-start" /> Dashboard
          </Button>
          {category === 'generic' && (
            <Button variant="outline" onClick={() => router.navigate({ to: '/login' })}>
              <LogIn data-icon="inline-start" /> Sign in
            </Button>
          )}
        </div>

        {import.meta.env.DEV && (
          <div className="mt-8">
            <button
              type="button"
              onClick={() => setShowDetails(!showDetails)}
              className="inline-flex items-center gap-1 text-caption text-muted-foreground/50 hover:text-muted-foreground"
            >
              <ChevronDown
                className={cn('size-3 transition-transform', showDetails && 'rotate-180')}
              />
              Technical details
            </button>
            {showDetails && (
              <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-muted p-3 text-left text-caption text-muted-foreground/70">
                {error?.stack || error?.message || 'Unknown error'}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
