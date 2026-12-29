import { and, eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { checkProductImport, getProductsForExport, importProducts } from './admin-products.functions'
import { decodeCsv, findDelimiter, parseCells, toCsv } from './csv'
import { adminActionLogs, productCategories, productCategoryAssignments, productImages, products, vendors } from './db/schema'
import { MAX_IMPORT_ROWS, productsToCsv, readProductsCsv } from './product-csv'

const IMAGE = 'http://localhost:9000/products/rose.webp'
let vendorId: string
let gifts: string

beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await createTables()
  await signInAs((await createUser({ adminRole: 'admin' })).email)
  const [vendor] = await testDb.insert(vendors).values([
    { name: 'Lagos Flowers', countryCode: 'NG' }, { name: 'Twin', countryCode: 'NG' }, { name: 'twin', countryCode: 'GH' },
  ]).returning()
  vendorId = vendor!.id
  const [parent, other] = await testDb.insert(productCategories).values([{ name: 'Gifts' }, { name: 'Home' }]).returning()
  gifts = parent!.id
  await testDb.insert(productCategories).values([{ name: 'Candles', parentId: gifts }, { name: 'Candles', parentId: other!.id }])
})
beforeEach(async () => {
  await testDb.delete(products)
  await testDb.delete(adminActionLogs)
})

const rowsOf = (csv: string) => readProductsCsv(csv).rows
const check = (csv: string) => checkProductImport({ data: { rows: rowsOf(csv) } })
const run = (csv: string) => importProducts({ data: { rows: rowsOf(csv) } })
const add = async (values: Partial<typeof products.$inferInsert> = {}) =>
  (await testDb.insert(products).values({ name: 'Rose', slug: crypto.randomUUID(), sku: 'R1', vendorId, basePrice: '1500', stockQuantity: 7, ...values }).returning())[0]!
const stored = (id: string) => testDb.select().from(products).where(eq(products.id, id)).then((r) => r[0]!)

describe('the file', () => {
  it('reads quotes, line breaks and other delimiters', () => {
    expect(parseCells('a,"b ""x"", c\nd"\r\ne,f', ',').rows).toEqual([['a', 'b "x", c\nd'], ['e', 'f']])
    expect(findDelimiter('Name;Base price;Vendor\na,b;1;c')).toBe(';')
    expect(rowsOf('\uFEFFname;BASE PRICE\nRose;1500')).toEqual([{ row: 2, cells: { name: 'Rose', costPrice: '1500' } }])
    expect(rowsOf('Name;Cost price;Commission (%)\nRose;1500;10')[0]!.cells).toEqual({ name: 'Rose', costPrice: '1500', commissionPercent: '10' })
    // Excel's older encoding.
    expect(decodeCsv(new Uint8Array([0x43, 0x61, 0x66, 0xe9]).buffer)).toBe('Café')
  })

  it('counts rows as the spreadsheet does, past blank ones', () => {
    expect(rowsOf('Name\nA\n\n,\nB').map((r) => r.row)).toEqual([2, 5])
  })

  it('says what is wrong with the whole file', () => {
    expect(() => rowsOf('Colour\nred')).toThrow('headings')
    expect(() => rowsOf('Name\n')).toThrow('no products')
    expect(() => rowsOf('Name,name\na,b')).toThrow('two “Name” columns')
    expect(() => rowsOf('Name,Cost price,Base price\na,1,2')).toThrow('two “Cost price” columns')
    expect(() => rowsOf('Name\n"open')).toThrow('never closed')
    expect(() => rowsOf(`Name\n${'a\n'.repeat(MAX_IMPORT_ROWS + 1)}`)).toThrow('Import up to 1,000')
    expect(readProductsCsv('Name,Colour\na,red').ignored).toEqual(['Colour'])
  })

  it('never writes a cell Excel would run, and reads it back as it was', () => {
    const csv = toCsv([['Name'], ['=1+1']])
    expect(csv).toContain("'=1+1")
    expect(rowsOf(csv)[0]!.cells.name).toBe('=1+1')
  })
})

describe('importing', () => {
  it('adds products with sensible starting values', async () => {
    expect(await run('Name,Vendor,Base price,Categories,Image URL\nRose,lagos  FLOWERS,"₦12,500.50",Gifts; home > candles,' + IMAGE)).toEqual({ created: 1, updated: 0, unchanged: 0 })
    const [p] = await testDb.select().from(products)
    expect(p).toMatchObject({ name: 'Rose', vendorId, basePrice: '12500.50', costPrice: '12500.50', commissionPercent: null, status: 'draft', stockQuantity: 0, lowStockThreshold: 10, sku: null })
    expect(p!.slug).toMatch(/^rose-/)
    expect(await testDb.select().from(productCategoryAssignments)).toHaveLength(2)
    expect(await testDb.select().from(productImages)).toMatchObject([{ imageUrl: IMAGE, isPrimary: true }])
    expect(await testDb.select().from(adminActionLogs)).toMatchObject([{ action: 'create_product', targetId: p!.id }])
  })

  it('updates by ID or SKU, and leaves alone what the file leaves out', async () => {
    const p = await add({ salePrice: '1000', description: 'Red', widthCm: '4.00', slug: 'rose', metadata: { a: 1 } })
    expect(await check('SKU,Base price,Sale price\nR1,2000,')).toMatchObject([{
      action: 'update', errors: [], changes: [{ column: 'Cost price', from: '1500.00', to: '2000' }, { column: 'Shop price', from: '1500.00', to: '2000.00' }, { column: 'Sale price', from: '1000.00', to: 'empty' }],
    }])
    expect((await stored(p.id)).basePrice).toBe('1500.00')

    await run('SKU,Base price,Sale price\nR1,2000,')
    expect(await stored(p.id)).toMatchObject({ basePrice: '2000.00', salePrice: null, name: 'Rose', description: 'Red', stockQuantity: 7, widthCm: '4.00', slug: 'rose', metadata: { a: 1 } })
    expect(await testDb.select().from(adminActionLogs)).toMatchObject([{ action: 'update_product', details: { basePrice: { from: '1500.00', to: '2000.00' } } }])

    await run(`ID,SKU\n${p.id},R2`)
    expect((await stored(p.id)).sku).toBe('R2')
  })

  it('takes an exported file back without changing anything', async () => {
    const p = await add({ name: '-Rose, "big"\nred', description: '=SUM(1)', status: 'out_of_stock', isFeatured: true, sku: '007' })
    const [candles] = await testDb.select().from(productCategories).where(and(eq(productCategories.name, 'Candles'), eq(productCategories.parentId, gifts)))
    await testDb.insert(productCategoryAssignments).values([{ productId: p.id, categoryId: gifts }, { productId: p.id, categoryId: candles!.id }])
    await testDb.insert(productImages).values({ productId: p.id, imageUrl: 'https://elsewhere.example/a.png', isPrimary: true })
    await add({ sku: 'credit', productType: 'store_credit', vendorId: null })

    const { rows, nextOffset } = await getProductsForExport({ data: {} })
    expect(nextOffset).toBeNull()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ categories: 'Gifts; Gifts > Candles', status: 'Out of stock', isFeatured: 'Yes' })
    expect(await check(productsToCsv(rows))).toMatchObject([{ action: 'unchanged', errors: [], warnings: [] }])
    expect(await run(productsToCsv(rows))).toEqual({ created: 0, updated: 0, unchanged: 1 })
  })

  it('exports only what the filters show', async () => {
    await add({ status: 'active' })
    await add({ name: 'Tulip', sku: 'T1' })
    const names = async (data: { search?: string; status?: string }) => (await getProductsForExport({ data })).rows.map((r) => r.name)
    expect(await names({ status: 'active' })).toEqual(['Rose'])
    expect(await names({ search: 't1' })).toEqual(['Tulip'])
  })

  it.each([
    ['Name,Vendor,Base price\n,Lagos Flowers,1', 'Name: this can’t be empty'],
    ['Name\nRose', 'Vendor: this can’t be empty'],
    ['Name,Vendor,Base price\nA,Nobody,1', 'no vendor called “Nobody”'],
    ['Name,Vendor,Base price\nA,TWIN,1', 'more than one vendor'],
    ['Name,Vendor,Base price\nA,Lagos Flowers,"12,5"', 'isn’t a price'],
    ['Name,Vendor,Base price\nA,Lagos Flowers,-5', 'isn’t a price'],
    ['Name,Vendor,Cost price,Commission (%)\nA,Lagos Flowers,1,lots', 'isn’t a percentage'],
    ['Name,Vendor,Cost price,Commission (%)\nA,Lagos Flowers,1,-5', 'isn’t a percentage'],
    ['Name,Vendor,Cost price,Commission (%)\nA,Lagos Flowers,99999999,10', 'shop price is too high'],
    ['Name,Vendor,Base price,Stock\nA,Lagos Flowers,1,2.5', 'isn’t a whole number'],
    ['Name,Vendor,Base price,Status\nA,Lagos Flowers,1,Live', 'isn’t one of Draft'],
    ['Name,Vendor,Base price,Featured\nA,Lagos Flowers,1,maybe', 'write Yes or No'],
    ['Name,Vendor,Base price,Categories\nA,Lagos Flowers,1,Candles', 'more than one is called “Candles”'],
    ['Name,Vendor,Base price,Categories\nA,Lagos Flowers,1,Shoes', 'no category called “Shoes”'],
    ['ID,Name\nnope,A', 'no product has this ID'],
    ['Name,SKU,Vendor,Base price\nA,X,Lagos Flowers,1\nB,X,Lagos Flowers,1', 'also in row 2'],
  ])('refuses %j', async (csv, message) => {
    expect((await check(csv)).flatMap((p) => p.errors).join()).toContain(message)
    await expect(run(csv)).rejects.toThrow('Nothing was saved')
    expect(await testDb.select().from(products)).toHaveLength(0)
  })

  it('protects deleted products, store credit and another product’s SKU', async () => {
    const gone = await add({ sku: 'GONE', deletedAt: new Date() })
    await add({ sku: 'CREDIT', productType: 'store_credit' })
    const rose = await add()
    const [a, b, c, d] = await check(`ID,SKU,Name\n${gone.id},,A\n,GONE,B\n,CREDIT,C\n${rose.id},GONE,D`)
    expect(a!.errors.join()).toContain('no product has this ID')
    expect(b!.errors.join()).toContain('was deleted')
    expect(c!.errors.join()).toContain('store credit')
    expect(d!.errors.join()).toContain('belongs to another product')
  })

  it('saves nothing when one row is wrong', async () => {
    const p = await add()
    await expect(run('SKU,Name,Vendor,Base price\nR1,New name,Lagos Flowers,1\nR9,A,Nobody,1')).rejects.toThrow('Nothing was saved')
    expect((await stored(p.id)).name).toBe('Rose')
  })

  it('warns about second copies, sales that aren’t, and images from other sites', async () => {
    await add()
    const [row] = await check('Name,Vendor,Base price,Sale price,Image URL\nrose,Lagos Flowers,100,100,https://elsewhere.example/a.png')
    expect(row).toMatchObject({ action: 'create', errors: [] })
    expect(row!.warnings).toHaveLength(3)
    await run('Name,Vendor,Base price,Image URL\nLily,Lagos Flowers,100,https://elsewhere.example/a.png')
    expect(await testDb.select().from(productImages)).toHaveLength(0)
  })

  it('saves the most a file can hold', async () => {
    const csv = `Name,Vendor,Base price,Categories\n${Array.from({ length: MAX_IMPORT_ROWS }, (_, i) => `P${i},Lagos Flowers,${i + 1},Gifts`).join('\n')}`
    expect(await run(csv)).toEqual({ created: MAX_IMPORT_ROWS, updated: 0, unchanged: 0 })
    const first = await getProductsForExport({ data: {} })
    expect(first).toMatchObject({ nextOffset: 500 })
    expect((await getProductsForExport({ data: { offset: 500 } }))).toMatchObject({ nextOffset: null, rows: { length: 500 } })
  })
})
