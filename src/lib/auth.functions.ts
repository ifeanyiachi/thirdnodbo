import { createServerFn } from '@tanstack/react-start'
import { readAdminSession } from './admin-session'

export const getAdminSession = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await readAdminSession()
    return session?.codeOk ? { user: session.user } : null
  },
)
