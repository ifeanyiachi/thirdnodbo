import { beforeAll, describe, expect, it, vi } from 'vitest'
import { createUser, signInAs, signOutLocally } from '@/test/auth'
import { createTables } from '@/test/db'
import { requestHeaders } from '@/test/request'
import { hasRoleAtLeast, type AdminRole } from './roles'

// Every server function is a public endpoint, whether or not a page uses it. Each one must
// be listed here under the lowest role that may call it.
const PUBLIC = ['getAdminSession']
const LOWEST_ROLE: Record<AdminRole, string[]> = {
  super_admin: [
    'saveSmtpConfig', 'deleteSmtpConfig', 'testSmtpConnection', 'updatePlatformSetting',
    'saveCronConnection', 'deleteCronConnection', 'testCronConnection',
    'testAdminAiConnection', 'updateUserAdminRole',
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
    'updateOrderStatus', 'updateOrderItemFulfillment', 'initiateRefund',
    'upsertAdminProduct', 'deleteAdminProduct', 'bulkDeleteAdminProducts', 'upsertAdminVariant', 'deleteAdminVariant',
    'addAdminProductImage', 'updateAdminProductImage', 'deleteAdminProductImage',
    'saveDeliveryPrices', 'removeDeliveryPrices', 'saveNodCopyPrices',
    'createStoreCreditProduct', 'updateStoreCreditProduct', 'deleteStoreCreditProduct',
    'updateStoreCreditSettings', 'adminGrantCredit', 'adminAdjustCredit',
    'upsertAdminVendor', 'deleteAdminVendor', 'transferProducts',
    'updateWorkspaceSubscription',
  ],
  support_agent: [
    // Changes
    'reviewFlagReport', 'updateUserStatus', 'updateOrderNotes', 'removeWishlistItem', 'deactivateWishlist',
    'upsertAdminInternalNote', 'deleteAdminInternalNote',
    // Reads
    'getAdminAiSettings', 'getAiUsageStats',
    'getUserGrowthData', 'getNodActivityData', 'getRevenueData', 'getTopSearchQueries',
    'getGeographicDistribution', 'getAnalyticsSummary',
    'getAdminAuditLogs', 'getAuditFilterOptions', 'getAdminInternalNotes',
    'getAdminCategories', 'getAdminContentData', 'getSuccessHeadings', 'getThemePresets', 'getDefaultDesignConfig',
    'getCronJobs', 'getAdminDashboardStats', 'getAdminActivityFeed',
    'getAdminDeliveries', 'getAdminDeliveryDetail', 'getDeliveryPartners',
    'getAdminDiscounts', 'getAdminDiscountDetail',
    'getAdminProviders', 'getAdminProviderDetail', 'getAdminGiftCardProducts', 'getAdminGiftCardTransactions',
    'getGiftSuggestionRules', 'getGiftSuggestionProducts', 'getAiGiftSuggestionsEnabled', 'previewGiftSuggestions',
    'getFlaggedNods', 'getAdminNods', 'getAdminOrders', 'getAdminOrderDetail', 'getAdminProducts', 'getAdminProduct',
    'getAdminSettingsData', 'getPlatformSettings', 'getFeatureFlags', 'getDeliveryPrices', 'getNodCopyPrices',
    'getStoreCreditProducts', 'getStoreCreditSettings', 'getAdminUserWallet', 'getAdminUserTransactions',
    'getStoreCreditOverview', 'getStoreCreditExpiryReport',
    'getAdminUsers', 'getAdminUser', 'getAdminVendors', 'getAdminVendorDetail',
    'getAdminWishlists', 'getAdminWishlistDetails', 'getWishlistStats', 'getAdminWorkspaces', 'getAdminWorkspaceDetail',
  ],
}

type ServerFn = { rawHandler: (data: unknown) => Promise<unknown> }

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
})

/** Calls the handler with no input and returns the refusal, if that is what stopped it. */
async function refusal(name: string): Promise<string | null> {
  try {
    await serverFns.get(name)!.rawHandler({})
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message === 'Unauthorized' || message === 'Insufficient permissions') return message
  }
  return null
}

describe('server functions', () => {
  it('are all listed in this file', () => {
    const inSource = Object.entries(sources)
      .filter(([file]) => !file.includes('/test/') && !file.endsWith('.test.ts'))
      .reduce((total, [, source]) => total + (source.match(/createServerFn\(/g)?.length ?? 0), 0)
    expect(serverFns.size).toBe(inSource)
    expect([...guarded.map((g) => g.name), ...PUBLIC].sort()).toEqual([...serverFns.keys()].sort())
  })

  it.each(guarded)('$name needs at least $lowest', async ({ name, lowest }) => {
    signOutLocally()
    expect(await refusal(name)).toBe('Unauthorized')
    for (const role of ROLES) {
      requestHeaders.current = signedIn[role]
      expect(await refusal(name), role).toBe(hasRoleAtLeast(role, lowest) ? null : 'Insufficient permissions')
    }
  })
})
