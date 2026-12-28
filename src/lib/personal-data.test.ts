import { eq } from 'drizzle-orm'
import { beforeAll, describe, expect, it } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { requestHeaders } from '@/test/request'
import { getAdminOrderDetail } from './admin-orders.functions'
import { getAdminUser } from './admin-users.functions'
import {
  adminActionLogs, discountCodes, discountUsage, giftCardProducts, giftCardProviders, giftCardTransactions, nods, orders,
  storeCreditTransactions, storeCreditWallets, users, wishlists, workspaceInvitations, workspaceMembers, workspaces,
} from './db/schema'
import { maskEmail } from './personal-data'

type ServerFn = { method: string; rawHandler: (data: unknown) => Promise<unknown> }
const modules = import.meta.glob<Record<string, unknown>>('./*.functions.ts', { eager: true })
const reads = Object.values(modules)
  .flatMap((exports) => Object.entries(exports))
  .filter(([name, fn]) => typeof fn === 'function' && (fn as unknown as ServerFn).method === 'GET' && name !== 'getMyAuthenticator')
  .map(([name, fn]) => [name, fn as unknown as ServerFn] as const)

// Opening one person's details. These show the full address, and are logged.
const DETAILS = ['getAdminUser', 'getAdminOrderDetail', 'getAdminWishlistDetails', 'getAdminDeliveryDetail']
const EMAIL = 'customer.person@example.com'
const MASKED = 'cu•••@example.com'

const headers = {} as Record<'support_agent' | 'admin', Headers>
const ids = {} as { user: string; order: string; discount: string; workspace: string }

beforeAll(async () => {
  await createTables()
  const customer = await createUser({ email: EMAIL })
  ids.user = customer.id
  await testDb.insert(nods).values({ senderId: customer.id, messageBody: 'Private', status: 'published' })
  const [discount] = await testDb
    .insert(discountCodes)
    .values({ code: 'X', discountType: 'percentage', discountValue: '5' })
    .returning()
  ids.discount = discount.id
  const [order] = await testDb
    .insert(orders)
    .values({ userId: customer.id, orderNumber: 'P-1', subtotal: '1', total: '1', currencyCode: 'NGN' })
    .returning()
  ids.order = order.id
  await testDb.insert(discountUsage).values({ discountCodeId: discount.id, userId: customer.id, orderId: order.id })
  await testDb.insert(wishlists).values({ userId: customer.id })
  const [wallet] = await testDb.insert(storeCreditWallets).values({ userId: customer.id }).returning()
  await testDb.insert(storeCreditTransactions).values({
    walletId: wallet.id, type: 'admin_adjustment', amount: '10', balanceAfter: '10', expiresAt: new Date(Date.now() + 5 * 86_400_000),
  })
  const [provider] = await testDb.insert(giftCardProviders).values({ name: 'P' }).returning()
  const [product] = await testDb
    .insert(giftCardProducts)
    .values({ providerId: provider.id, externalProductId: 'x', name: 'Card', countryCode: 'NG', currencyCode: 'NGN' })
    .returning()
  await testDb.insert(giftCardTransactions).values({
    buyerId: customer.id, giftCardProductId: product.id, providerId: provider.id, value: '1', currencyCode: 'NGN',
  })
  const [workspace] = await testDb.insert(workspaces).values({ name: 'W', slug: 'w', ownerId: customer.id }).returning()
  ids.workspace = workspace.id
  await testDb.insert(workspaceMembers).values({ workspaceId: workspace.id, userId: customer.id, role: 'member' } as typeof workspaceMembers.$inferInsert)
  await testDb.insert(workspaceInvitations).values({
    workspaceId: workspace.id, email: EMAIL, role: 'member', token: 't', invitedByUserId: customer.id, expiresAt: new Date(),
  } as typeof workspaceInvitations.$inferInsert)

  for (const adminRole of ['support_agent', 'admin'] as const) {
    await signInAs((await createUser({ adminRole })).email)
    headers[adminRole] = requestHeaders.current
  }
})

const readAll = async (role: 'support_agent' | 'admin') => {
  requestHeaders.current = headers[role]
  const found: Record<string, 'full' | 'part'> = {}
  for (const [name, { rawHandler }] of reads) {
    if (DETAILS.includes(name)) continue
    const result = await rawHandler({ period: 'daily', discountId: ids.discount, workspaceId: ids.workspace }).catch(() => null)
    const json = JSON.stringify(result) ?? ''
    if (json.includes(EMAIL)) found[name] = 'full'
    else if (json.includes(MASKED)) found[name] = 'part'
  }
  return found
}

describe('emails', () => {
  it.each([
    ['ifeanyi@gmail.com', 'if•••@gmail.com'],
    ['ab@x.co', 'a•••@x.co'],
    ['a@x.co', 'a•••@x.co'],
    ['odd', '•••'],
  ])('%s shows as %s', (email, masked) => expect(maskEmail(email)).toBe(masked))

  it('are part-hidden from support agents in every list, and shown to admins', async () => {
    const lists = [
      'getAdminDiscountDetail', 'getAdminGiftCardTransactions', 'getAdminNods', 'getAdminOrders', 'getAdminUsers',
      'getAdminWishlists', 'getAdminWorkspaceDetail', 'getAdminWorkspaces', 'getStoreCreditExpiryReport',
    ]
    expect(await readAll('support_agent')).toEqual(Object.fromEntries(lists.map((name) => [name, 'part'])))
    expect(await readAll('admin')).toEqual(Object.fromEntries(lists.map((name) => [name, 'full'])))
  })
})

it("opening someone's details shows everything, and is logged for support agents only", async () => {
  await testDb.delete(adminActionLogs)
  for (const role of ['support_agent', 'admin'] as const) {
    requestHeaders.current = headers[role]
    expect((await getAdminUser({ data: ids.user }))?.user.email).toBe(EMAIL)
    expect((await getAdminOrderDetail({ data: { orderId: ids.order } })).order.userEmail).toBe(EMAIL)
  }
  const logs = await testDb
    .select({ action: adminActionLogs.action, targetId: adminActionLogs.targetId, role: users.adminRole })
    .from(adminActionLogs)
    .innerJoin(users, eq(users.id, adminActionLogs.adminId))
  expect(logs).toEqual([
    { action: 'view_user', targetId: ids.user, role: 'support_agent' },
    { action: 'view_order', targetId: ids.order, role: 'support_agent' },
  ])
})
