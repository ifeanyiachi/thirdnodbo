import { and, eq, isNotNull, or, sql } from 'drizzle-orm'
import { designAssets, nodSwatches } from './db/schema'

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
