// Server only. Works out what a products spreadsheet would change, and saves it.
import { and, eq, getTableColumns, inArray, isNull, or, sql } from 'drizzle-orm'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { requestInfo } from '../admin-log'
import { COMMISSION_PERCENT, COST_PRICE, MAX_PRICE, commissionFor, priceWithCommission } from '../commission'
import {
  adminActionLogs,
  productCategories,
  productCategoryAssignments,
  productImages,
  products,
  vendors,
} from '../db/schema'
import { columnHeader, type ImportRow, type ProductColumn } from '../product-csv'
import { getR2PublicUrl } from '../r2'
import { groupBy, newSlug } from '../utils'
import { lockPrices } from './shop-prices'

type Executor = Pick<PgDatabase<PgQueryResultHKT, Record<string, never>>, 'select' | 'insert' | 'update' | 'delete' | 'execute'>
type Product = typeof products.$inferSelect
type Category = Pick<typeof productCategories.$inferSelect, 'id' | 'name' | 'parentId'>

/** What the import may change on a product. */
const EDITABLE = [
  'name', 'sku', 'vendorId', 'description', 'costPrice', 'commissionPercent', 'basePrice', 'salePrice',
  'stockQuantity', 'lowStockThreshold', 'weightGrams', 'status', 'isFeatured', 'displayOrder',
] as const
type Values = Pick<Product, (typeof EDITABLE)[number]>

const NEW_PRODUCT: Omit<Values, 'name' | 'vendorId' | 'costPrice' | 'basePrice'> = {
  sku: null, description: null, commissionPercent: null, salePrice: null, stockQuantity: 0, lowStockThreshold: 10,
  weightGrams: null, status: 'draft', isFeatured: false, displayOrder: 0,
}

export type RowPlan = {
  row: number
  name: string
  action: 'create' | 'update' | 'unchanged'
  /** Each one stops the import. */
  errors: string[]
  warnings: string[]
  changes: { column: string; from: string; to: string }[]
}
type Diff = Partial<Record<keyof Values, { from: unknown; to: unknown }>>
type FullPlan = RowPlan & { existing?: Product; diff: Diff; values: Values; categoryIds?: string[]; imageUrl?: string }

export const STATUS_NAMES = { draft: 'Draft', active: 'Active', out_of_stock: 'Out of stock', archived: 'Archived' } as const
type Status = keyof typeof STATUS_NAMES

const key = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ')

/** 'Gifts > Candles' for a category inside another. */
export function categoryPaths(categories: Category[]): Map<string, string> {
  const byId = new Map(categories.map((c) => [c.id, c]))
  return new Map(
    categories.map((c) => {
      const parent = c.parentId && byId.get(c.parentId)
      return [c.id, parent ? `${parent.name} > ${c.name}` : c.name]
    }),
  )
}

/** `lock` holds the products until the transaction ends, so an order can't change their stock midway. */
async function plan(db: Executor, rows: ImportRow[], lock: boolean): Promise<FullPlan[]> {
  if (lock) await lockPrices(db)
  const cell = (column: ProductColumn) => [...new Set(rows.map((r) => r.cells[column]).filter((v): v is string => !!v))]
  const ids = cell('id').filter((id) => z.uuid().safeParse(id).success)
  const skus = cell('sku')

  const mentioned = db
    .select()
    .from(products)
    .where(or(inArray(products.id, ids), inArray(products.sku, skus)))
    .orderBy(products.id)
  const matched: Product[] = ids.length + skus.length === 0 ? [] : await (lock ? mentioned.for('update') : mentioned)
  // A product saved without a cost never had commission added, so its price is its cost.
  const found = matched.map((p) => ({ ...p, costPrice: p.costPrice ?? p.basePrice }))
  const foundIds = found.map((p) => p.id)
  const names = cell('name').map((n) => n.toLowerCase())

  const [allVendors, categories, assignments, images, sameName] = await Promise.all([
    db.select().from(vendors),
    db.select().from(productCategories),
    db.select().from(productCategoryAssignments).where(inArray(productCategoryAssignments.productId, foundIds)),
    db.select().from(productImages).where(and(inArray(productImages.productId, foundIds), eq(productImages.isPrimary, true))),
    db
      .select({ name: products.name, vendorId: products.vendorId })
      .from(products)
      .where(and(isNull(products.deletedAt), inArray(sql`lower(${products.name})`, names))),
  ])

  const byId = new Map(found.map((p) => [p.id, p]))
  const bySku = new Map(found.flatMap((p) => (p.sku ? [[p.sku, p] as const] : [])))
  const vendorById = new Map(allVendors.map((v) => [v.id, v]))
  const vendorsByName = groupBy(allVendors, (v) => key(v.name))
  const paths = categoryPaths(categories)
  const categoriesByName = groupBy(categories, (c) => key(c.name))
  const categoriesByPath = groupBy(categories, (c) => key(paths.get(c.id)!))
  const categoriesOf = groupBy(assignments, (a) => a.productId)
  const imageOf = new Map(images.map((i) => [i.productId, i.imageUrl]))
  const taken = new Set(sameName.map((p) => `${p.name.toLowerCase()}|${p.vendorId}`))
  const firstRow = { id: new Map<string, number>(), sku: new Map<string, number>() }

  return rows.map(({ row, cells }): FullPlan => {
    const errors: string[] = []
    const warnings: string[] = []

    // Which product is this?
    let existing: Product | undefined
    const skuOwner = cells.sku ? bySku.get(cells.sku) : undefined
    if (cells.id) {
      existing = byId.get(cells.id.toLowerCase())
      if (!existing || existing.deletedAt) {
        errors.push('ID: no product has this ID. Leave it empty to add a new product.')
        existing = undefined
      } else if (skuOwner && skuOwner.id !== existing.id) {
        errors.push(`SKU: “${cells.sku}” belongs to another product${skuOwner.deletedAt ? ', which was deleted' : ''}`)
      }
    } else if (skuOwner?.deletedAt) {
      errors.push(`SKU: “${cells.sku}” belonged to a product that was deleted. Use another one.`)
    } else existing = skuOwner
    if (existing?.productType === 'store_credit') errors.push('This is a store credit product. Edit it on the Store credit page.')

    for (const [column, value] of [['id', existing?.id], ['sku', cells.sku]] as const) {
      if (!value) continue
      const first = firstRow[column].get(value)
      if (first) errors.push(`${columnHeader(column)}: the same product is also in row ${first}`)
      else firstRow[column].set(value, row)
    }

    const values: Values = { name: '', vendorId: null, costPrice: null, basePrice: '', ...NEW_PRODUCT, ...(existing && pick(existing)) }
    /** Runs when the column is in the file, or when a new product can't do without it. */
    const read = (column: ProductColumn, use: (value: string) => void, needed = false) => {
      const value = cells[column]
      if (value) use(value)
      else if (needed && (value === '' || !existing)) errors.push(`${columnHeader(column)}: this can’t be empty`)
    }
    const clears = (column: ProductColumn) => cells[column] === ''

    const text = (column: ProductColumn, max: number, set: (v: string) => void) => (value: string) =>
      value.length > max ? errors.push(`${columnHeader(column)}: use up to ${max.toLocaleString('en-US')} characters`) : set(value)
    const price = (column: ProductColumn, set: (v: string) => void) => (value: string) => {
      const amount = value.replace(/^(₦|[A-Z]{3})\s*/i, '')
      const digits = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(amount) ? amount.replaceAll(',', '') : amount
      if (COST_PRICE.test(digits)) set(digits)
      else errors.push(`${columnHeader(column)}: “${value}” isn’t a price. Write it like 12500 or 12500.50`)
    }
    const whole = (column: ProductColumn, set: (v: number) => void) => (value: string) => {
      const digits = value.replace(/^(\d{1,3}(?:,\d{3})+)$/, (v) => v.replaceAll(',', '')).replace(/\.0+$/, '')
      if (/^\d{1,7}$/.test(digits)) set(Number(digits))
      else errors.push(`${columnHeader(column)}: “${value}” isn’t a whole number from 0 up`)
    }

    read('name', text('name', 255, (v) => { values.name = v }), true)
    read('sku', text('sku', 100, (v) => { values.sku = v }))
    if (clears('sku')) values.sku = null
    read('description', text('description', 20_000, (v) => { values.description = v }))
    if (clears('description')) values.description = null
    read('vendor', (value) => {
      const matches = vendorsByName.get(key(value)) ?? []
      // Two vendors can share a name. The product's own one is meant when it is among them.
      const vendor = matches.find((v) => v.id === existing?.vendorId) ?? (matches.length === 1 ? matches[0] : undefined)
      if (vendor) values.vendorId = vendor.id
      else errors.push(`Vendor: ${matches.length ? `more than one vendor is called “${value}”` : `there is no vendor called “${value}”`}`)
    }, true)
    read('costPrice', price('costPrice', (v) => { values.costPrice = v }), true)
    read('commissionPercent', (value) => {
      const percent = value.replace(/\s*%$/, '')
      if (COMMISSION_PERCENT.test(percent)) values.commissionPercent = percent
      else errors.push(`${columnHeader('commissionPercent')}: “${value}” isn’t a percentage. Write it like 10 or 7.5`)
    })
    if (clears('commissionPercent')) values.commissionPercent = null
    read('salePrice', price('salePrice', (v) => { values.salePrice = v }))
    if (clears('salePrice')) values.salePrice = null
    read('stockQuantity', whole('stockQuantity', (v) => { values.stockQuantity = v }))
    read('lowStockThreshold', whole('lowStockThreshold', (v) => { values.lowStockThreshold = v }))
    read('displayOrder', whole('displayOrder', (v) => { values.displayOrder = v }))
    read('weightGrams', whole('weightGrams', (v) => { values.weightGrams = v }))
    if (clears('weightGrams')) values.weightGrams = null
    read('status', (value) => {
      const status = key(value).replace(/[ -]/g, '_')
      if (status in STATUS_NAMES) values.status = status as Status
      else errors.push(`Status: “${value}” isn’t one of ${Object.values(STATUS_NAMES).join(', ')}`)
    })
    read('isFeatured', (value) => {
      if (/^(yes|y|true|1)$/i.test(value)) values.isFeatured = true
      else if (/^(no|n|false|0)$/i.test(value)) values.isFeatured = false
      else errors.push(`Featured: write Yes or No, not “${value}”`)
    })

    const oldCategories = (existing && categoriesOf.get(existing.id)?.map((a) => a.categoryId)) ?? []
    let categoryIds: string[] | undefined
    if (cells.categories !== undefined) {
      const picked = cells.categories.split(';').map((c) => c.trim()).filter(Boolean).flatMap((name) => {
        const path = key(name.replace(/\s*>\s*/g, ' > '))
        const matches = categoriesByPath.get(path) ?? categoriesByName.get(path) ?? []
        if (matches.length === 1) return [matches[0]!.id]
        errors.push(
          matches.length
            ? `Categories: more than one is called “${name}”. Write it as Parent > ${name}.`
            : `Categories: there is no category called “${name}”`,
        )
        return []
      })
      const next = [...new Set(picked)]
      if (next.length !== oldCategories.length || next.some((id) => !oldCategories.includes(id))) categoryIds = next
    }

    if (values.costPrice) {
      const { percent } = commissionFor({ ...values, categoryIds: categoryIds ?? oldCategories }, { vendors: allVendors, categories })
      values.basePrice = priceWithCommission(values.costPrice, percent)
      if (Number(values.basePrice) > MAX_PRICE) errors.push('Cost price: with its commission, the shop price is too high')
    }

    const oldImage = existing && imageOf.get(existing.id)
    let imageUrl: string | undefined
    read('imageUrl', (value) => {
      if (value === oldImage) return
      // Both sites only show images from our own storage.
      if (value.startsWith(`${getR2PublicUrl()}/`) && value.length <= 500) imageUrl = value
      else warnings.push('Image URL: skipped, because it isn’t an image uploaded here. Add the image on the product’s page.')
    })

    if (values.salePrice && values.basePrice && Number(values.salePrice) >= Number(values.basePrice)) {
      warnings.push('Sale price: it isn’t lower than the shop price, so there is no sale')
    }
    const product = `${values.name.toLowerCase()}|${values.vendorId}`
    if (!existing && values.name && values.vendorId) {
      if (taken.has(product)) warnings.push('This vendor already has a product with this name. This adds a second one.')
      taken.add(product)
    }

    const show = (field: string, value: unknown): string => {
      if (value === null || value === undefined || value === '') return 'empty'
      if (field === 'vendorId') return vendorById.get(String(value))?.name ?? 'unknown'
      if (field === 'status') return STATUS_NAMES[value as Status]
      if (typeof value === 'boolean') return value ? 'Yes' : 'No'
      const shown = String(value)
      return shown.length > 60 ? `${shown.slice(0, 60)}…` : shown
    }
    const diff = existing ? diffOf(existing, values) : {}
    const changed = Object.entries(diff).map(([field, { from, to }]) => ({
      column: field === 'basePrice' ? 'Shop price' : columnHeader(field === 'vendorId' ? 'vendor' : (field as ProductColumn)),
      from: show(field, from),
      to: show(field, to),
    }))
    const listCategories = (list: string[]) => list.map((id) => paths.get(id)).join('; ') || 'empty'
    if (existing && categoryIds) {
      changed.push({ column: 'Categories', from: listCategories(oldCategories), to: listCategories(categoryIds) })
    }
    if (existing && imageUrl) changed.push({ column: 'Image URL', from: oldImage ? 'the current image' : 'empty', to: 'a new image' })

    return {
      row,
      name: values.name || cells.sku || cells.id || 'No name',
      action: !existing ? 'create' : changed.length > 0 ? 'update' : 'unchanged',
      errors, warnings, changes: changed, existing, diff, values, categoryIds, imageUrl,
    }
  })
}

const NUMERIC = new Set<keyof Values>(['costPrice', 'commissionPercent', 'basePrice', 'salePrice'])

/** Prices come back from the database as '1500.00'. Everything else must match exactly, so SKU 007 isn't 7. */
function diffOf(before: Product, after: Values): Diff {
  const same = (field: keyof Values) =>
    NUMERIC.has(field) && before[field] && after[field]
      ? Number(before[field]) === Number(after[field])
      : before[field] === after[field]
  return Object.fromEntries(EDITABLE.filter((f) => !same(f)).map((f) => [f, { from: before[f], to: after[f] }]))
}

const forLog = (value: unknown) => (typeof value === 'string' && value.length > 200 ? `${value.slice(0, 200)}…` : value)

function pick(product: Product): Values {
  return Object.fromEntries(EDITABLE.map((field) => [field, product[field]])) as Values
}

export async function checkImport(db: Executor, rows: ImportRow[]): Promise<RowPlan[]> {
  return (await plan(db, rows, false)).map(({ row, name, action, errors, warnings, changes: changed }) => ({
    row, name, action, errors, warnings, changes: changed,
  }))
}

/** Saves every row, or throws and saves none. Call it in a transaction. */
export async function runImport(tx: Executor, rows: ImportRow[], adminId: string) {
  const planned = await plan(tx, rows, true)
  if (planned.some((p) => p.errors.length > 0)) {
    throw new Error('Something changed since the file was checked. Nothing was saved. Choose the file again to see what.')
  }
  const now = new Date()
  const work = planned
    .filter((p) => p.action !== 'unchanged')
    .map((p) => ({ ...p, id: p.existing?.id ?? crypto.randomUUID() }))
  const created = work.filter((p) => p.action === 'create').length
  const result = { created, updated: work.length - created, unchanged: planned.length - work.length }
  if (work.length === 0) return result

  // One statement for new and existing products alike, however many there are.
  const columns = getTableColumns(products)
  await tx
    .insert(products)
    .values(work.map((p) => ({ ...(p.existing ?? { slug: newSlug(p.values.name) }), ...p.values, id: p.id, updatedAt: now })))
    .onConflictDoUpdate({
      target: products.id,
      set: Object.fromEntries([...EDITABLE, 'updatedAt' as const].map((f) => [f, sql.raw(`excluded."${columns[f].name}"`)])),
    })

  const recategorised = work.filter((p) => p.categoryIds)
  if (recategorised.length > 0) {
    await tx.delete(productCategoryAssignments).where(inArray(productCategoryAssignments.productId, recategorised.map((p) => p.id)))
    const assignments = recategorised.flatMap((p) => p.categoryIds!.map((categoryId) => ({ productId: p.id, categoryId })))
    if (assignments.length > 0) await tx.insert(productCategoryAssignments).values(assignments)
  }

  const withImage = work.filter((p) => p.imageUrl)
  if (withImage.length > 0) {
    await tx.update(productImages).set({ isPrimary: false }).where(inArray(productImages.productId, withImage.map((p) => p.id)))
    await tx.insert(productImages).values(withImage.map((p) => ({ productId: p.id, imageUrl: p.imageUrl!, altText: p.values.name, isPrimary: true })))
  }

  const { ip } = requestInfo()
  await tx.insert(adminActionLogs).values(
    work.map((p) => ({
      adminId,
      action: p.existing ? 'update_product' : 'create_product',
      targetType: 'product',
      targetId: p.id,
      ipAddress: ip,
      details: {
        name: p.values.name,
        from: 'spreadsheet',
        ...Object.fromEntries(Object.entries(p.diff).map(([field, { from, to }]) => [field, { from: forLog(from), to: forLog(to) }])),
        ...(p.existing && p.categoryIds && { categoryIds: p.categoryIds }),
        ...(p.existing && p.imageUrl && { imageUrl: p.imageUrl }),
      },
    })),
  )
  return result
}
