import { and, eq, isNotNull, or, sql } from 'drizzle-orm'
import { db } from './db'
import { designAssets, fonts, nodSwatches } from './db/schema'

// Keep in sync with the main app's src/lib/theme-asset-filters.ts: this is what
// senders can pick there.

const HEX = '^#[0-9A-Fa-f]{6}$'

export const usableBackground = and(
  eq(designAssets.isActive, true),
  or(isNotNull(designAssets.fileUrl), sql`${designAssets.colorHex} ~ ${HEX}`),
  sql`not coalesce(${designAssets.metadata} @> '{"groupCover": true}'::jsonb, false)`,
)

export const usablePaper = and(
  eq(nodSwatches.isActive, true),
  or(isNotNull(nodSwatches.previewUrl), sql`${nodSwatches.colorHex} ~ ${HEX}`),
)

/** Throws when a chosen background, paper or font isn't one senders can use. */
export async function assertUsableTheme(theme: { backgroundId?: string | null; swatchId?: string | null; fontId?: string | null }) {
  if (theme.backgroundId) {
    const [row] = await db.select({ id: designAssets.id }).from(designAssets)
      .where(and(eq(designAssets.id, theme.backgroundId), usableBackground)).limit(1)
    if (!row) throw new Error('That background is not active')
  }
  if (theme.swatchId) {
    const [row] = await db.select({ id: nodSwatches.id }).from(nodSwatches)
      .where(and(eq(nodSwatches.id, theme.swatchId), usablePaper)).limit(1)
    if (!row) throw new Error('That nod paper is not active')
  }
  if (theme.fontId) {
    const [row] = await db.select({ id: fonts.id }).from(fonts)
      .where(and(eq(fonts.id, theme.fontId), eq(fonts.isActive, true))).limit(1)
    if (!row) throw new Error('That font is not active')
  }
}
