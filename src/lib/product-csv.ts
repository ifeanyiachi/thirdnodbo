/** The products spreadsheet: one layout for the template, the export and the import. Pure. */
import { findDelimiter, fromCell, parseCells, toCsv } from './csv'

export const MAX_IMPORT_ROWS = 1000
/** Well under the 4.5 MB a request to the server may carry. */
export const MAX_IMPORT_FILE_MB = 3

export const PRODUCT_COLUMNS = [
  { key: 'id', header: 'ID', help: 'Leave empty for a new product. The export fills it in, so the same product is updated.' },
  { key: 'name', header: 'Name', help: 'Needed for a new product.' },
  { key: 'sku', header: 'SKU', help: 'Your own code. If a product already has it, that product is updated.' },
  { key: 'vendor', header: 'Vendor', help: 'Needed for a new product. The vendor’s name, as on the Vendors page.' },
  { key: 'categories', header: 'Categories', help: 'Separate several with a semicolon: Flowers; Gifts > Candles' },
  { key: 'description', header: 'Description', help: 'Plain text.' },
  { key: 'costPrice', header: 'Cost price', help: 'Needed for a new product. What the vendor charges, in the vendor’s currency, such as 12500.' },
  { key: 'commissionPercent', header: 'Commission (%)', help: 'Added to the cost price to make the shop price, such as 10. Leave it empty to use the category’s or vendor’s.' },
  { key: 'salePrice', header: 'Sale price', help: 'What customers pay in a sale. No commission is added. Empty means no sale.' },
  { key: 'stockQuantity', header: 'Stock', help: 'Starts at 0. Leave this column out to keep the stock as it is.' },
  { key: 'lowStockThreshold', header: 'Low stock alert', help: 'Starts at 10.' },
  { key: 'weightGrams', header: 'Weight (g)', help: 'A whole number.' },
  { key: 'status', header: 'Status', help: 'Draft, Active, Out of stock or Archived. Starts as Draft.' },
  { key: 'isFeatured', header: 'Featured', help: 'Yes or No.' },
  { key: 'displayOrder', header: 'Display order', help: 'Starts at 0.' },
  { key: 'imageUrl', header: 'Image URL', help: 'The main image. Only links to images already uploaded here work.' },
] as const

export type ProductColumn = (typeof PRODUCT_COLUMNS)[number]['key']
export const PRODUCT_COLUMN_KEYS = PRODUCT_COLUMNS.map((c) => c.key) as [ProductColumn, ...ProductColumn[]]
export const columnHeader = (key: ProductColumn) => PRODUCT_COLUMNS.find((c) => c.key === key)!.header

/** A column that isn't in the file is missing here. An empty cell is ''. */
export type ProductCells = Partial<Record<ProductColumn, string>>
/** `row` is the row's number in the spreadsheet, counting the headings as 1. */
export type ImportRow = { row: number; cells: ProductCells }

export function productsToCsv(products: Record<ProductColumn, string>[]): string {
  return toCsv([PRODUCT_COLUMNS.map((c) => c.header), ...products.map((p) => PRODUCT_COLUMN_KEYS.map((key) => p[key]))])
}

/** Headings from older files. */
const OLD_HEADINGS: Record<string, ProductColumn> = { baseprice: 'costPrice' }

const plain = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Throws what is wrong with the file as a whole. Problems in single rows are the server's to find. */
export function readProductsCsv(text: string): { rows: ImportRow[]; ignored: string[] } {
  const source = text.replace(/^\uFEFF/, '')
  const { rows: all, unclosedQuote } = parseCells(source, findDelimiter(source))
  if (unclosedQuote) throw new Error('A quote (") in this file is never closed, so its rows can’t be told apart')

  const headings = all[0]!.map((h) => h.trim())
  const columns = headings.map((h) => PRODUCT_COLUMNS.find((c) => plain(c.header) === plain(h))?.key ?? OLD_HEADINGS[plain(h)])
  const known = columns.filter((c) => c !== undefined)
  if (!known.includes('name') && !known.includes('sku') && !known.includes('id')) {
    throw new Error('The first row must hold the template’s headings, with at least Name, SKU or ID')
  }
  const twice = known.find((c, i) => known.indexOf(c) !== i)
  if (twice) throw new Error(`There are two “${columnHeader(twice)}” columns. Remove one.`)

  const rows = all.flatMap((cells, i): ImportRow[] => {
    if (i === 0 || !cells.some((c) => c.trim())) return []
    return [{ row: i + 1, cells: Object.fromEntries(columns.flatMap((key, c) => (key ? [[key, fromCell(cells[c] ?? '').trim()]] : []))) }]
  })
  if (rows.length === 0) throw new Error('There are no products in this file')
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new Error(`This file has ${rows.length.toLocaleString('en-US')} products. Import up to ${MAX_IMPORT_ROWS.toLocaleString('en-US')} at a time.`)
  }
  return { rows, ignored: headings.filter((h, i) => h && !columns[i]) }
}
