import { createFileRoute } from '@tanstack/react-router'
import { auth } from '@/lib/auth'
import { rateLimitByIp } from '@/lib/rate-limit'

export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        return await auth.handler(request)
      },
      POST: async ({ request }: { request: Request }) => {
        const url = new URL(request.url)
        if (url.pathname.includes('/sign-in')) {
          const { ok } = rateLimitByIp(request, { name: 'auth:sign-in', limit: 10, windowMs: 60_000 })
          if (!ok) return new Response('Too many attempts. Please try again later.', { status: 429 })
        }
        return await auth.handler(request)
      },
    },
  },
})
