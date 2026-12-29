export const COST_PRICE = /^\d{1,8}(\.\d{1,2})?$/
export const COMMISSION_PERCENT = /^\d{1,3}(\.\d{1,2})?$/

/** The most the price column holds. */
export const MAX_PRICE = 99_999_999.99

/** Empty means none is set here, so the next level's counts. 0 is a choice: no commission. */
type Rate = string | null | undefined

export type CommissionRates = {
  vendors: { id: string; name: string; commissionPercent: Rate }[]
  categories: { id: string; name: string; parentId: string | null; commissionPercent: Rate }[]
}

export type Commission = { percent: string; from: 'product' | 'category' | 'vendor' | null; name?: string }

/**
 * The product's own commission, else its category's, else its vendor's. A category without one uses
 * the category it is in. Of several categories, the highest counts.
 */
export function commissionFor(
  product: { commissionPercent: Rate; categoryIds: string[]; vendorId: string | null },
  rates: CommissionRates,
): Commission {
  if (product.commissionPercent) return { percent: product.commissionPercent, from: 'product' }

  const byId = new Map(rates.categories.map((c) => [c.id, c]))
  const [category] = product.categoryIds
    .flatMap((id) => {
      const own = byId.get(id)
      const parent = own?.parentId ? byId.get(own.parentId) : undefined
      return [own?.commissionPercent ? own : parent].filter((c) => !!c?.commissionPercent)
    })
    .sort((a, b) => Number(b!.commissionPercent) - Number(a!.commissionPercent))
  if (category) return { percent: category.commissionPercent!, from: 'category', name: category.name }

  const vendor = rates.vendors.find((v) => v.id === product.vendorId)
  if (vendor?.commissionPercent) return { percent: vendor.commissionPercent, from: 'vendor', name: vendor.name }
  return { percent: '0', from: null }
}

/** What customers pay: the cost with the commission added. Counted in hundredths, so nothing is lost to rounding. */
export function priceWithCommission(costPrice: string, commissionPercent: string): string {
  const cents = Math.round(Number(costPrice) * 100)
  const hundredthsOfPercent = Math.round(Number(commissionPercent) * 100)
  return (Math.round((cents * (10_000 + hundredthsOfPercent)) / 10_000) / 100).toFixed(2)
}

/** '7.50' from the database as '7.5', and none as an empty field. */
export const rateToField = (rate: Rate) => (rate ? String(Number(rate)) : '')

export const percentText = (percent: string) => `${Number(percent)}%`

export const pricesUpdated = (count: number) => `${count.toLocaleString('en-US')} shop ${count === 1 ? 'price' : 'prices'} updated`
