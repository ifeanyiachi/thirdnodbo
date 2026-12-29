import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { deleteAdminCategory, upsertAdminCategory } from './admin-categories.functions'
import { checkProductImport, getAdminProduct, getProductsForExport, importProducts, upsertAdminProduct } from './admin-products.functions'
import { transferProducts, upsertAdminVendor } from './admin-vendors.functions'
import { commissionFor, priceWithCommission } from './commission'
import { adminActionLogs, productCategories, products, vendors } from './db/schema'
import { productsToCsv, readProductsCsv } from './product-csv'

let vendorId: string
let categoryId: string

beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await createTables()
  await signInAs((await createUser({ adminRole: 'admin' })).email)
})
beforeEach(async () => {
  await testDb.delete(products)
  await testDb.delete(productCategories)
  await testDb.delete(vendors)
  await testDb.delete(adminActionLogs)
  vendorId = (await testDb.insert(vendors).values({ name: 'Lagos Flowers', countryCode: 'NG' }).returning())[0]!.id
  categoryId = (await testDb.insert(productCategories).values({ name: 'Gifts' }).returning())[0]!.id
})

const setVendor = (commissionPercent: string | null, id = vendorId, name = 'Lagos Flowers') =>
  upsertAdminVendor({ data: { id, name, countryCode: 'NG', currencyCode: 'NGN', isActive: true, commissionPercent } })
const setCategory = (commissionPercent: string | null, values: { id?: string; name?: string; parentId?: string } = {}) =>
  upsertAdminCategory({ data: { id: categoryId, name: 'Gifts', displayOrder: 0, isActive: true, commissionPercent, ...values } })
let slug = 0
const save = (values: Record<string, unknown> = {}) =>
  upsertAdminProduct({ data: { name: 'Rose', slug: `rose-${slug++}`, vendorId, status: 'active', costPrice: '450', categoryIds: [categoryId], ...values } }).then((r) => r.id)
const price = async (id: string) => (await testDb.select().from(products).where(eq(products.id, id)))[0]!.basePrice
const run = (csv: string) => importProducts({ data: { rows: readProductsCsv(csv).rows } })

describe('the price', () => {
  it.each([
    ['450', '10', '495.00'],
    ['450', '7.5', '483.75'],
    ['1.15', '10', '1.27'],
    ['450', '0', '450.00'],
    ['99999.99', '12.25', '112249.99'],
  ])('adds the commission to a cost of %s at %s%%', (cost, percent, expected) => {
    expect(priceWithCommission(cost, percent)).toBe(expected)
  })
})

describe('which commission counts', () => {
  const rates = {
    vendors: [{ id: 'v', name: 'V', commissionPercent: '5' }],
    categories: [
      { id: 'a', name: 'A', parentId: null, commissionPercent: '10' },
      { id: 'b', name: 'B', parentId: null, commissionPercent: '20' },
      { id: 'inA', name: 'In A', parentId: 'a', commissionPercent: null },
      { id: 'zeroInA', name: 'Zero in A', parentId: 'a', commissionPercent: '0' },
      { id: 'none', name: 'None', parentId: null, commissionPercent: null },
    ],
  }
  it.each([
    ['the product’s own first', '30', ['a'], '30', 'product'],
    ['0 on the product as no commission', '0', ['a'], '0', 'product'],
    ['the category before the vendor', null, ['a'], '10', 'category'],
    ['the highest of several categories', null, ['a', 'b'], '20', 'category'],
    ['the parent of a category without one', null, ['inA'], '10', 'category'],
    ['0 on a category as no commission', null, ['zeroInA'], '0', 'category'],
    ['the vendor when its categories have none', null, ['none'], '5', 'vendor'],
    ['the vendor when an empty field is sent', '', [], '5', 'vendor'],
  ])('uses %s', (_, own, categoryIds, percent, from) => {
    expect(commissionFor({ commissionPercent: own, categoryIds, vendorId: 'v' }, rates)).toMatchObject({ percent, from })
  })
  it('is 0 when none is set anywhere', () => {
    expect(commissionFor({ commissionPercent: null, categoryIds: ['none'], vendorId: 'other' }, rates)).toEqual({ percent: '0', from: null })
  })
})

describe('shop prices follow the commissions', () => {
  it('when a vendor’s, a category’s or the product’s changes', async () => {
    const id = await save()
    expect(await price(id)).toBe('450.00')

    expect(await setVendor('10')).toMatchObject({ repriced: 1 })
    expect(await price(id)).toBe('495.00')
    await setCategory('20')
    expect(await price(id)).toBe('540.00')
    await save({ id, commissionPercent: '30' })
    expect(await price(id)).toBe('585.00')

    // Clearing each one falls back to the next.
    await save({ id, commissionPercent: null })
    expect(await price(id)).toBe('540.00')
    await setCategory(null)
    expect(await price(id)).toBe('495.00')
    await setVendor(null)
    expect(await price(id)).toBe('450.00')
  })

  it('and leave alone products that have their own, and store credit', async () => {
    const own = await save({ commissionPercent: '0' })
    const [credit] = await testDb.insert(products).values({ name: 'Credit', slug: 'credit', vendorId, basePrice: '1000', productType: 'store_credit' }).returning()
    expect(await setVendor('10')).toMatchObject({ repriced: 0 })
    expect([await price(own), await price(credit!.id)]).toEqual(['450.00', '1000.00'])
  })

  it('when a product changes category or vendor, or its category is moved or deleted', async () => {
    await setVendor('10')
    const [other] = await testDb.insert(vendors).values({ name: 'Other', countryCode: 'NG', commissionPercent: '50' }).returning()
    const { id: gifts } = await upsertAdminCategory({ data: { name: 'Parent', displayOrder: 0, isActive: true, commissionPercent: '20' } })
    const id = await save()
    expect(await price(id)).toBe('495.00')

    await setCategory(null, { parentId: gifts })
    expect(await price(id)).toBe('540.00')
    await save({ id, categoryIds: [] })
    expect(await price(id)).toBe('495.00')
    await transferProducts({ data: { productIds: [id], targetVendorId: other!.id } })
    expect(await price(id)).toBe('675.00')

    await save({ id, categoryIds: [categoryId] })
    expect(await price(id)).toBe('540.00')
    await deleteAdminCategory({ data: categoryId })
    expect(await price(id)).toBe('495.00')
  })

  it('from the original cost each time, for a product saved without one', async () => {
    const [old] = await testDb.insert(products).values({ name: 'Old', slug: 'old', vendorId, basePrice: '450' }).returning()
    await setVendor('10')
    await setVendor('20')
    expect((await getAdminProduct({ data: old!.id })).product).toMatchObject({ costPrice: '450.00', basePrice: '540.00', vendorCommissionPercent: '20.00' })
  })

  it('or change nothing when one price would be too high', async () => {
    const id = await save({ costPrice: '99999999' })
    await expect(setVendor('10')).rejects.toThrow('“Rose” too high')
    expect(await price(id)).toBe('99999999.00')
    expect((await testDb.select().from(vendors))[0]!.commissionPercent).toBeNull()
    await expect(save({ commissionPercent: '-1' })).rejects.toThrow()
  })

  it('and the log says how many moved', async () => {
    const id = await save()
    await setVendor('10')
    await save({ id, commissionPercent: '20' })
    const logs = await testDb.select().from(adminActionLogs)
    expect(logs.find((l) => l.action === 'update_vendor')!.details).toMatchObject({ commissionPercent: { from: null, to: '10' }, productsRepriced: 1 })
    expect(logs.find((l) => l.action === 'update_product')!.details).toMatchObject({ basePrice: { from: '495.00', to: '540.00' } })
  })
})

describe('the spreadsheet', () => {
  it('uses the same rule, and shows the new shop price before saving', async () => {
    await setVendor('10')
    await setCategory('20')
    await run('Name,SKU,Vendor,Cost price,Categories,Commission (%)\nA,A,Lagos Flowers,450,,\nB,B,Lagos Flowers,450,Gifts,\nC,C,Lagos Flowers,450,Gifts,30%\nD,D,Lagos Flowers,450,Gifts,0')
    const saved = await testDb.select().from(products).orderBy(products.name)
    expect(saved.map((p) => p.basePrice)).toEqual(['495.00', '540.00', '585.00', '450.00'])

    const [row] = await checkProductImport({ data: { rows: readProductsCsv('SKU,Commission (%)\nC,').rows } })
    expect(row!.changes).toEqual([{ column: 'Commission (%)', from: '30.00', to: 'empty' }, { column: 'Shop price', from: '585.00', to: '540.00' }])
    await run('SKU,Categories\nB,')
    expect(await price(saved[1]!.id)).toBe('495.00')
  })

  it('exports the cost and the product’s own commission, so importing it again changes nothing', async () => {
    await setVendor('10')
    await save({ sku: 'A' })
    await save({ name: 'Lily', sku: 'B', commissionPercent: '0' })
    const { rows } = await getProductsForExport({ data: {} })
    expect(rows).toMatchObject([{ name: 'Lily', costPrice: '450.00', commissionPercent: '0' }, { name: 'Rose', costPrice: '450.00', commissionPercent: '' }])
    expect(await run(productsToCsv(rows))).toEqual({ created: 0, updated: 0, unchanged: 2 })
  })
})
