/** Reading and writing spreadsheet files. Pure. */

/** Splits text into rows of cells. A quoted cell may hold the delimiter and line breaks. */
export function parseCells(text: string, delimiter: string): { rows: string[][]; unclosedQuote: boolean } {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const src = text.replace(/\r\n?/g, '\n')
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!
    if (quoted) {
      if (c !== '"') cell += c
      else if (src[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = false
    } else if (c === '"' && cell === '') quoted = true
    else if (c === delimiter || c === '\n') {
      row.push(cell)
      cell = ''
      if (c === '\n') {
        rows.push(row)
        row = []
      }
    } else cell += c
  }
  rows.push([...row, cell])
  return { rows, unclosedQuote: quoted }
}

/** Excel writes semicolons in some countries, so go by whichever the first line has most of. */
export function findDelimiter(text: string): string {
  const [header = ''] = text.split(/[\r\n]/, 1)
  const uses = (d: string) => header.split(d).length
  return [',', ';', '\t'].reduce((best, d) => (uses(d) > uses(best) ? d : best))
}

// Excel runs a cell that starts with one of these as a formula. A leading ' makes it plain text.
const FORMULA = /^[=+\-@\t\r]/

export function toCsv(rows: string[][]): string {
  const cell = (value: string) => {
    const safe = FORMULA.test(value) ? `'${value}` : value
    return /[",;\t\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
  }
  // Without the mark at the start, Excel misreads ₦ and accented letters.
  return `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`
}

/** Undoes the ' that `toCsv` adds. */
export const fromCell = (value: string) => (value.startsWith("'") && FORMULA.test(value.slice(1)) ? value.slice(1) : value)

/** Excel's plain "CSV" on Windows isn't UTF-8. */
export function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}
