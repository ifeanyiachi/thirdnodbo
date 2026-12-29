/** Shared by the Send nods page and its server function. Pure. */
import { parseCells } from './csv'

export const MAX_BULK_NODS = 100
/** For each admin, however many batches they send. */
export const MAX_BULK_NODS_PER_DAY = 500
/** Nods sent per request, so one never runs near the function timeout. */
export const BULK_CHUNK = 5
export const MAX_MESSAGE = 5000

export const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/

/** A random option among those used least so far, so none repeats until all have been used. */
export function pickLeastUsed<T extends string>(options: T[], used: (string | null)[]): T | null {
  if (options.length === 0) return null
  const uses = options.map((o) => used.filter((u) => u === o).length)
  const least = Math.min(...uses)
  const pool = options.filter((_, i) => uses[i] === least)
  return pool[Math.floor(Math.random() * pool.length)]!
}

export type PastedRow = { name: string; email: string; message: string; sender: string }

/** Columns: name, email, message and, optionally, sender. A header row and blank rows are skipped. */
export function parsePastedRows(text: string): PastedRow[] {
  // Cells copied from a spreadsheet are separated by tabs.
  const rows = parseCells(text, '\t').rows
    .map((cells) => cells.map((c) => c.trim()))
    .filter((cells) => cells.some(Boolean))
  if (/^e-?mail/i.test(rows[0]?.[1] ?? '')) rows.shift()
  return rows.map(([name = '', email = '', message = '', sender = '']) => ({ name, email, message, sender }))
}
