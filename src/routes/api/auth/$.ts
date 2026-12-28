import { createFileRoute } from '@tanstack/react-router'
import { auth } from '@/lib/auth'
import { rateLimitByIp } from '@/lib/rate-limit'

// Better Auth serves many more endpoints than this site uses. Only these are open.
const SIGN_IN_PATH = '/api/auth/sign-in/email'
const ALLOWED_POST_PATHS = [SIGN_IN_PATH, '/api/auth/sign-out']
const ALLOWED_GET_PATHS = ['/api/auth/get-session']

const notFound = () => new Response('Not found', { status: 404 })

export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!ALLOWED_GET_PATHS.includes(new URL(request.url).pathname)) return notFound()
        return await auth.handler(request)
      },
      POST: async ({ request }: { request: Request }) => {
        const { pathname } = new URL(request.url)
        if (!ALLOWED_POST_PATHS.includes(pathname)) return notFound()
        if (pathname === SIGN_IN_PATH) {
          const { ok } = await rateLimitByIp(request, { name: 'admin-sign-in-ip', limit: 10, windowMs: 60_000 })
          if (!ok) return Response.json({ message: 'Too many attempts. Please wait a minute and try again.' }, { status: 429 })
        }
        return await auth.handler(request)
      },
    },
  },
})
