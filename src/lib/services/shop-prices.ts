// Server only. Keeps the shop prices in step with the commissions.
import { and, inArray, sql } from 'drizzle-orm'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import { MAX_PRICE, commissionFor, priceWithCommission, type CommissionRates } from '../commission'
import { productCategories, productCategoryAssignments, products, vendors } from '../db/schema'
import { groupBy } from '../utils'

type Executor = Pick<PgDatabase<PgQueryResultHKT, Record<string, never>>, 'select' | 'execute'>

/** One change at a time until the transaction ends. Otherwise a product saved while a rate changes could keep the old price. */
export const lockPrices = (tx: Executor) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('shop-prices'))`)

export async function loadRates(db: Executor): Promise<CommissionRates> {
  const [vendorRates, categoryRates] = await Promise.all([
    db.select({ id: vendors.id, name: vendors.name, commissionPercent: vendors.commissionPercent }).from(vendors),
    db
      .select({
        id: productCategories.id,
        name: productCategories.name,
        parentId: productCategories.parentId,
        commissionPercent: productCategories.commissionPercent,
      })
      .from(productCategories),
  ])
  return { vendors: vendorRates, categories: categoryRates }
}

/**
 * Works the shop prices out again, for every product or the ones given, and saves those that differ.
 * Call it last in the transaction, after anything that changes a cost, a commission, a category or a vendor.
 */
export async function repriceProducts(tx: Executor, productIds?: string[]): Promise<{ id: string; from: string; to: string }[]> {
  await lockPrices(tx)
  const [rates, found, assignments] = await Promise.all([
    loadRates(tx),
    tx
      .select({
        id: products.id,
        name: products.name,
        vendorId: products.vendorId,
        costPrice: products.costPrice,
        commissionPercent: products.commissionPercent,
        basePrice: products.basePrice,
      })
      .from(products)
      .where(and(sql`${products.productType} is distinct from 'store_credit'`, productIds && inArray(products.id, productIds))),
    tx
      .select({ productId: productCategoryAssignments.productId, categoryId: productCategoryAssignments.categoryId })
      .from(productCategoryAssignments)
      .where(productIds && inArray(productCategoryAssignments.productId, productIds)),
  ])
  const categoriesOf = groupBy(assignments, (a) => a.productId)

  const changed = found.flatMap((p) => {
    // A product saved without a cost never had commission added, so its price is its cost.
    const cost = p.costPrice ?? p.basePrice
    const categoryIds = categoriesOf.get(p.id)?.map((a) => a.categoryId) ?? []
    const price = priceWithCommission(cost, commissionFor({ ...p, categoryIds }, rates).percent)
    if (Number(price) > MAX_PRICE) throw new Error(`This commission makes the price of “${p.name}” too high`)
    return Number(price) === Number(p.basePrice) ? [] : [{ id: p.id, cost, from: p.basePrice, to: price }]
  })
  if (changed.length > 0) {
    await tx.execute(sql`
      update ${products} set base_price = v."to", cost_price = v.cost, updated_at = now()
      from json_to_recordset(${JSON.stringify(changed)}::json) as v(id uuid, cost numeric, "to" numeric)
      where ${products.id} = v.id`)
  }
  return changed.map(({ id, from, to }) => ({ id, from, to }))
}
