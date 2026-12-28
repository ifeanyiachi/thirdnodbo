import { createRouter } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { routeTree } from './routeTree.gen'

// A new nonce for each response; see content-policy.ts. Not in development, where Vite adds
// scripts of its own.
const getSsrOptions = createIsomorphicFn().server(() =>
  import.meta.env.PROD ? { nonce: crypto.randomUUID().replaceAll('-', '') } : undefined,
)

export function getRouter() {
  const router = createRouter({
    routeTree,
    ssr: getSsrOptions(),
    scrollRestoration: true,
    defaultPreload: 'intent',
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
