import { env } from './env'

/** Asks the main app to do something only it can, such as moving money. Throws its reason if it refuses. */
export async function postToMainApp(path: `/api/admin/${string}`, adminUserId: string, body: Record<string, unknown>) {
  if (!env.THIRDNOD_PAYMENT_API_SECRET) throw new Error('Payment service boundary is not configured')

  const response = await fetch(new URL(path, env.THIRDNOD_URL), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-thirdnod-admin-secret': env.THIRDNOD_PAYMENT_API_SECRET,
      'x-thirdnod-admin-user-id': adminUserId,
    },
    body: JSON.stringify(body),
    redirect: 'error',
  }).catch(() => {
    throw new Error('Could not reach the main app. Check the order before you try again.')
  })
  const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null
  if (!response.ok || !payload) {
    throw new Error(typeof payload?.error === 'string' ? payload.error : 'The main app could not do this. Check the order before you try again.')
  }
  return payload
}
