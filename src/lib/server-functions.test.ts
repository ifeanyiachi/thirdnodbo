import { sql } from 'drizzle-orm'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { createUser, signInAs, signOutLocally } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { requestHeaders } from '@/test/request'
import { CODE_REQUIRED } from './constants'
import { adminSessionChecks, adminTwoFactor, users } from './db/schema'
import { hasRoleAtLeast, type AdminRole } from './roles'

// Every server function is a public endpoint, whether or not a page uses it. Each one must
// be listed here under the lowest role that may call it.
const PUBLIC = ['getAdminSession', 'getLoginStep']
// The step between the password and the code. It needs a password session only.
const AFTER_PASSWORD = ['submitAuthenticatorCode']
const LOWEST_ROLE: Record<AdminRole, string[]> = {
  super_admin: [
    'saveSmtpConfig', 'deleteSmtpConfig', 'testSmtpConnection', 'updatePlatformSetting',
    'saveCronConnection', 'deleteCronConnection', 'testCronConnection',
    'testAdminAiConnection', 'updateUserAdminRole', 'resetAuthenticator',
  ],
  admin: [
    // Also needs super_admin to change the key or models: see admin-ai-agent.test.ts
    'saveAdminAiSettings',
    'upsertEmailTemplate', 'deleteEmailTemplate', 'sendTestTemplateEmail', 'updateFeatureFlag', 'uploadImage',
    'upsertAdminAsset', 'deleteAdminAsset', 'upsertAdminCoverDesign', 'deleteAdminCoverDesign',
    'upsertAdminFont', 'deleteAdminFont', 'upsertAdminNodSwatch', 'deleteAdminNodSwatch',
    'saveSuccessHeadings', 'upsertThemePreset', 'deleteThemePreset', 'saveDefaultDesignConfig',
    'sendBulkNods', 'updateNodStatus',
    'upsertAdminCategory', 'deleteAdminCategory',
    'seedSystemCronJobs', 'createCronJob', 'updateCronJob', 'toggleCronJob', 'deleteCronJob', 'triggerCronJob',
    'getCloudflareCronConfig', 'getCloudflareTriggers', 'syncAllToCloudflare', 'getQStashSchedules',
    'syncAllToQStash', 'syncOneToQStash', 'removeFromQStash', 'getCronConnections',
    'updateDeliveryStatus', 'updateDeliveryDetails', 'upsertDeliveryPartner', 'deleteDeliveryPartner',
    'upsertAdminDiscount', 'deleteAdminDiscount', 'toggleAdminDiscountActive',
    'upsertAdminProvider', 'deleteAdminProvider', 'upsertProviderCountry', 'deleteProviderCountry',
    'upsertAdminGiftCardProduct', 'deleteAdminGiftCardProduct',
    'toggleGiftCardProductFeatured', 'toggleGiftCardProductVisibility',
    'setAiGiftSuggestionsEnabled', 'upsertGiftSuggestionRule', 'setGiftSuggestionRuleActive', 'deleteGiftSuggestionRule',
    'updateOrderStatus', 'updateOrderItemFulfillment', 'initiateRefund', 'cancelOrder',
    'upsertAdminProduct', 'deleteAdminProduct', 'checkProductImport', 'importProducts', 'bulkDeleteAdminProducts', 'upsertAdminVariant', 'deleteAdminVariant',
    'addAdminProductImage', 'updateAdminProductImage', 'deleteAdminProductImage',
    'saveDeliveryPrices', 'removeDeliveryPrices', 'saveNodCopyPrices', 'saveUnknownAddressPrice',
    'createStoreCreditProduct', 'updateStoreCreditProduct', 'deleteStoreCreditProduct',
    // Also needs super_admin to change the wallet limit: see admin-store-credit.test.ts
    'updateStoreCreditSettings', 'adminGrantCredit',
    'upsertAdminVendor', 'deleteAdminVendor', 'transferProducts',
    'updateWorkspaceSubscription',
  ],
  support_agent: [
    // Changes
    'reviewFlagReport', 'updateUserStatus', 'updateOrderNotes', 'removeWishlistItem', 'deactivateWishlist',
    'upsertAdminInternalNote', 'deleteAdminInternalNote',
    'startAuthenticatorSetup', 'confirmAuthenticatorSetup', 'turnOffAuthenticator',
    // Reads
    'getMyAuthenticator',
    'getAdminAiSettings', 'getAiUsageStats',
    'getUserGrowthData', 'getNodActivityData', 'getRevenueData', 'getTopSearchQueries',
    'getGeographicDistribution', 'getAnalyticsSummary', 'getWhatsAppSummary',
    'getAdminAuditLogs', 'getAuditFilterOptions', 'getAdminInternalNotes',
    'getAdminCategories', 'getAdminContentData', 'getSuccessHeadings', 'getThemePresets', 'getDefaultDesignConfig',
    'getCronJobs', 'getAdminDashboardStats', 'getAdminActivityFeed',
    'getAdminDeliveries', 'getAdminDeliveryDetail', 'getDeliveryPartners',
    'getAdminDiscounts', 'getAdminDiscountDetail',
    'getAdminProviders', 'getAdminProviderDetail', 'getAdminGiftCardProducts', 'getAdminGiftCardTransactions',
    'getGiftSuggestionRules', 'getGiftSuggestionProducts', 'getAiGiftSuggestionsEnabled', 'previewGiftSuggestions',
    'getFlaggedNods', 'getAdminNods', 'getAdminOrders', 'getAdminOrderDetail', 'getAdminProducts', 'getAdminProduct', 'getProductsForExport',
    'getAdminSettingsData', 'getPlatformSettings', 'getFeatureFlags', 'getDeliveryPrices', 'getNodCopyPrices', 'getUnknownAddressPrice',
    'getStoreCreditProducts', 'getStoreCreditSettings', 'getAdminUserWallet', 'getAdminUserTransactions',
    'getStoreCreditOverview', 'getStoreCreditExpiryReport',
    'getAdminUsers', 'getAdminUser', 'getAdminVendors', 'getAdminVendorDetail',
    'getAdminWishlists', 'getAdminWishlistDetails', 'getWishlistStats', 'getAdminWorkspaces', 'getAdminWorkspaceDetail',
  ],
}

type ServerFn = { method: string; validate: ((data: unknown) => unknown) | null; rawHandler: (data: unknown) => Promise<unknown> }

const modules = import.meta.glob<Record<string, unknown>>('./*.functions.ts', { eager: true })
const sources = import.meta.glob<string>('../**/*.{ts,tsx}', { eager: true, query: '?raw', import: 'default' })

const serverFns = new Map(
  Object.values(modules)
    .flatMap((exports) => Object.entries(exports))
    .filter(([, value]) => typeof value === 'function' && 'rawHandler' in value)
    .map(([name, value]) => [name, value as unknown as ServerFn]),
)
const guarded = Object.entries(LOWEST_ROLE).flatMap(([lowest, names]) =>
  names.map((name) => ({ name, lowest: lowest as AdminRole })),
)

const ROLES: AdminRole[] = ['support_agent', 'admin', 'super_admin']
const signedIn = {} as Record<AdminRole, Headers>
let passwordOnly: Headers

// Money, roles and secrets. These need a code from the last 10 minutes.
const NEEDS_RECENT_CODE = [
  'initiateRefund', 'cancelOrder', 'adminGrantCredit', 'updateStoreCreditSettings', 'upsertAdminProvider',
  'updateUserAdminRole', 'resetAuthenticator', 'saveSmtpConfig', 'deleteSmtpConfig', 'saveCronConnection',
  'deleteCronConnection', 'turnOffAuthenticator',
]

beforeAll(async () => {
  // Nothing here may reach a real service.
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('No network in tests') }))
  vi.stubGlobal('WebSocket', undefined)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await createTables()
  for (const adminRole of ROLES) {
    await signInAs((await createUser({ adminRole })).email)
    signedIn[adminRole] = requestHeaders.current
  }
  await signInAs((await createUser({ adminRole: 'super_admin' })).email, undefined, { code: false })
  passwordOnly = requestHeaders.current
  // Everyone here has an authenticator, so a session needs a code check.
  for (const { id } of await testDb.select({ id: users.id }).from(users)) await turnOn(id)
})

const turnOn = (userId: string) =>
  testDb
    .insert(adminTwoFactor)
    .values({ userId, secret: 'A'.repeat(32), confirmedAt: new Date() })
    .onConflictDoUpdate({ target: adminTwoFactor.userId, set: { confirmedAt: new Date() } })

/** Calls the handler with no input and returns the refusal, if that is what stopped it. */
async function refusal(name: string): Promise<string | null> {
  try {
    await serverFns.get(name)!.rawHandler({})
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (['Unauthorized', 'Insufficient permissions', CODE_REQUIRED].includes(message)) return message
  }
  return null
}

describe('server functions', () => {
  it('are all listed in this file', () => {
    const inSource = Object.entries(sources)
      .filter(([file]) => !file.includes('/test/') && !file.endsWith('.test.ts'))
      .reduce((total, [, source]) => total + (source.match(/createServerFn\(/g)?.length ?? 0), 0)
    expect(serverFns.size).toBe(inSource)
    expect([...guarded.map((g) => g.name), ...PUBLIC, ...AFTER_PASSWORD].sort()).toEqual([...serverFns.keys()].sort())
  })

  it('check their input', () => {
    const junk = { junk: true }
    const unchecked = [...serverFns].filter(([, { validate }]) => {
      if (!validate) return false
      try {
        // A real check either refuses this or drops the unknown field.
        return JSON.stringify(validate(junk)).includes('junk')
      } catch {
        return false
      }
    })
    expect(unchecked.map(([name]) => name)).toEqual([])
  })

  // GET input goes in the address, which gets logged, and GET is meant to change nothing.
  it('use GET only to read', () => {
    const gets = [...serverFns].filter(([, fn]) => fn.method === 'GET').map(([name]) => name)
    expect(gets.filter((name) => !name.startsWith('get'))).toEqual([])
  })

  it.each(guarded)('$name needs at least $lowest', async ({ name, lowest }) => {
    signOutLocally()
    expect(await refusal(name)).toBe('Unauthorized')
    requestHeaders.current = passwordOnly
    expect(await refusal(name), 'password only').toBe('Unauthorized')
    for (const role of ROLES) {
      requestHeaders.current = signedIn[role]
      expect(await refusal(name), role).toBe(hasRoleAtLeast(role, lowest) ? null : 'Insufficient permissions')
    }
  })

  it.each(AFTER_PASSWORD)('%s needs at least a password', async (name) => {
    signOutLocally()
    expect(await refusal(name)).toBe('Unauthorized')
    requestHeaders.current = passwordOnly
    expect(await refusal(name)).toBeNull()
  })

  it('ask for a recent code before money, roles and secrets, and nothing else', async () => {
    // The tests above turned some of these off by calling turnOffAuthenticator.
    for (const { id } of await testDb.select({ id: users.id }).from(users)) await turnOn(id)
    await testDb.update(adminSessionChecks).set({ codeAt: sql`now() - interval '11 minutes'` })
    requestHeaders.current = signedIn.super_admin
    const asked: string[] = []
    for (const { name } of guarded) if ((await refusal(name)) === CODE_REQUIRED) asked.push(name)
    expect(asked.sort()).toEqual([...NEEDS_RECENT_CODE].sort())
  })
})
