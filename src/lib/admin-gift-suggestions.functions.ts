import { createServerFn } from '@tanstack/react-start'
import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { z } from 'zod/v4'
import { requireAdmin } from './auth.functions'
import { logAdminAction } from './admin-audit.functions'
import { db } from './db'
import {
  aiAgentSettings,
  giftSuggestionRules,
  giftSuggestionRuleProducts,
  productImages,
  products,
  vendors,
} from './db/schema'
import { OCCASION_OPTIONS } from './occasions'
import { buildSendRow, matchSuggestionRules, type SuggestionRule } from './send-row-gifts'

/** Rules with their products in display order. */
async function loadRules(): Promise<SuggestionRule[]> {
  const rules = await db
    .select()
    .from(giftSuggestionRules)
    .orderBy(desc(giftSuggestionRules.priority), asc(giftSuggestionRules.name))
  if (rules.length === 0) return []
  const links = await db
    .select({ ruleId: giftSuggestionRuleProducts.ruleId, productId: giftSuggestionRuleProducts.productId })
    .from(giftSuggestionRuleProducts)
    .where(inArray(giftSuggestionRuleProducts.ruleId, rules.map((r) => r.id)))
    .orderBy(asc(giftSuggestionRuleProducts.position))
  return rules.map((r) => ({
    id: r.id,
    name: r.name,
    occasion: r.occasion,
    keywords: r.keywords,
    startsOn: r.startsOn,
    endsOn: r.endsOn,
    priority: r.priority,
    isActive: r.isActive,
    productIds: links.filter((l) => l.ruleId === r.id).map((l) => l.productId),
  }))
}

export const getGiftSuggestionRules = createServerFn({ method: 'GET' }).handler(async () => {
  await requireAdmin('support_agent')
  return loadRules()
})

/**
 * Every product an admin can pick, with what decides whether the Send row can
 * show it (status, stock, custom amount).
 */
export const getGiftSuggestionProducts = createServerFn({ method: 'GET' }).handler(async () => {
  await requireAdmin('support_agent')
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      basePrice: products.basePrice,
      salePrice: products.salePrice,
      currencyCode: sql<string>`coalesce(${vendors.currencyCode}, 'NGN')`,
      stockQuantity: products.stockQuantity,
      status: products.status,
      isFeatured: products.isFeatured,
      isCustomAmount: products.isCustomAmount,
      vendorActive: vendors.isActive,
      vendorId: products.vendorId,
    })
    .from(products)
    .leftJoin(vendors, eq(products.vendorId, vendors.id))
    .where(isNull(products.deletedAt))
    .orderBy(asc(products.name))

  const images = rows.length
    ? await db
        .select({ productId: productImages.productId, imageUrl: productImages.imageUrl })
        .from(productImages)
        .where(and(inArray(productImages.productId, rows.map((r) => r.id)), eq(productImages.isPrimary, true)))
    : []
  const imageMap = new Map(images.map((i) => [i.productId, i.imageUrl]))

  return rows.map(({ vendorActive, vendorId, ...r }) => ({
    ...r,
    imageUrl: imageMap.get(r.id) ?? null,
    // Same test as the Send row: the product shows only when this is true.
    available:
      r.status === 'active' &&
      (r.stockQuantity ?? 0) > 0 &&
      !r.isCustomAmount &&
      (vendorId === null || vendorActive === true),
  }))
})

/**
 * Whether the composer's Send row also asks the AI for picks (after keyword
 * and occasion rules). No AI settings row yet means on, the column default.
 */
export const getAiGiftSuggestionsEnabled = createServerFn({ method: 'GET' }).handler(async () => {
  await requireAdmin('support_agent')
  const [settings] = await db
    .select({ enabled: aiAgentSettings.giftSuggestionsEnabled })
    .from(aiAgentSettings)
    .where(eq(aiAgentSettings.id, 'default'))
    .limit(1)
  return settings?.enabled ?? true
})

export const setAiGiftSuggestionsEnabled = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.boolean().parse(input))
  .handler(async ({ data: enabled }) => {
    const { userId } = await requireAdmin('admin')
    await db
      .insert(aiAgentSettings)
      .values({ id: 'default', giftSuggestionsEnabled: enabled })
      .onConflictDoUpdate({ target: aiAgentSettings.id, set: { giftSuggestionsEnabled: enabled, updatedAt: new Date() } })
    await logAdminAction(userId, enabled ? 'enable_ai_gift_suggestions' : 'disable_ai_gift_suggestions', 'ai_agent_settings', 'default')
    return { ok: true }
  })

const occasionKeys = OCCASION_OPTIONS.map((o) => o.key) as [string, ...string[]]
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const upsertRuleSchema = z
  .object({
    id: z.uuid().optional(),
    name: z.string().trim().min(1).max(120),
    occasion: z.enum(occasionKeys).nullable(),
    keywords: z.array(z.string().trim().toLowerCase().min(1).max(60)).max(50),
    startsOn: isoDate.nullable(),
    endsOn: isoDate.nullable(),
    priority: z.int().min(-1000).max(1000),
    isActive: z.boolean(),
    productIds: z.array(z.uuid()).max(20),
  })
  .refine((d) => !d.startsOn || !d.endsOn || d.startsOn <= d.endsOn, {
    message: 'The window must end on or after it starts',
    path: ['endsOn'],
  })

export const upsertGiftSuggestionRule = createServerFn({ method: 'POST' })
  .validator((input: unknown) => upsertRuleSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')
    const keywords = [...new Set(data.keywords)]
    const productIds = [...new Set(data.productIds)]
    const values = {
      name: data.name,
      occasion: data.occasion,
      keywords,
      startsOn: data.startsOn,
      endsOn: data.endsOn,
      priority: data.priority,
      isActive: data.isActive,
    }

    let id = data.id
    if (id) {
      await db.update(giftSuggestionRules).set({ ...values, updatedAt: new Date() }).where(eq(giftSuggestionRules.id, id))
      await db.delete(giftSuggestionRuleProducts).where(eq(giftSuggestionRuleProducts.ruleId, id))
    } else {
      const [row] = await db.insert(giftSuggestionRules).values(values).returning({ id: giftSuggestionRules.id })
      id = row.id
    }
    if (productIds.length > 0) {
      await db
        .insert(giftSuggestionRuleProducts)
        .values(productIds.map((productId, position) => ({ ruleId: id!, productId, position })))
    }

    await logAdminAction(userId, data.id ? 'update_gift_suggestion_rule' : 'create_gift_suggestion_rule', 'gift_suggestion_rule', id)
    return { id }
  })

export const setGiftSuggestionRuleActive = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.object({ id: z.uuid(), isActive: z.boolean() }).parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')
    await db
      .update(giftSuggestionRules)
      .set({ isActive: data.isActive, updatedAt: new Date() })
      .where(eq(giftSuggestionRules.id, data.id))
    await logAdminAction(userId, data.isActive ? 'activate_gift_suggestion_rule' : 'deactivate_gift_suggestion_rule', 'gift_suggestion_rule', data.id)
    return { ok: true }
  })

export const deleteGiftSuggestionRule = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.uuid().parse(input))
  .handler(async ({ data: id }) => {
    const { userId } = await requireAdmin('admin')
    await db.delete(giftSuggestionRules).where(eq(giftSuggestionRules.id, id))
    await logAdminAction(userId, 'delete_gift_suggestion_rule', 'gift_suggestion_rule', id)
    return { ok: true }
  })

/**
 * Which 3 gifts a message would get, and why, using the same matching as the
 * Send row (whole store, no country filter).
 */
export const previewGiftSuggestions = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.object({ message: z.string().max(5000), date: isoDate }).parse(input))
  .handler(async ({ data }) => {
    await requireAdmin('support_agent')
    const [rules, rows] = await Promise.all([
      loadRules(),
      db
        .select({
          id: products.id,
          name: products.name,
          basePrice: products.basePrice,
          salePrice: products.salePrice,
          currencyCode: sql<string>`coalesce(${vendors.currencyCode}, 'NGN')`,
          isFeatured: products.isFeatured,
        })
        .from(products)
        .leftJoin(vendors, eq(products.vendorId, vendors.id))
        .where(
          and(
            isNull(products.deletedAt),
            eq(products.status, 'active'),
            eq(products.isCustomAmount, false),
            sql`${products.stockQuantity} > 0`,
            or(eq(vendors.isActive, true), isNull(products.vendorId)),
          ),
        ),
    ])

    const candidates = rows.map((r) => {
      const onSale = r.salePrice !== null && Number(r.salePrice) < Number(r.basePrice)
      return { ...r, isFeatured: r.isFeatured ?? false, price: Number(onSale ? r.salePrice : r.basePrice) }
    })
    const context = { message: data.message, today: data.date }
    const matches = matchSuggestionRules(rules, context)
    const row = buildSendRow(candidates, rules, context)

    return {
      matches: matches.map((m) => ({ ruleId: m.rule.id, name: m.rule.name, reason: m.reason, keyword: m.keyword ?? null })),
      gifts: row.map(({ product, source }) => ({
        id: product.id,
        name: product.name,
        price: product.price,
        currencyCode: product.currencyCode,
        source,
        ruleName: source.startsWith('rule:') ? (rules.find((r) => `rule:${r.id}` === source)?.name ?? null) : null,
      })),
    }
  })
