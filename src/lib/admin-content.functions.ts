import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { and, eq, desc, sql } from 'drizzle-orm'
import { db } from './db'
import { designAssets, fonts, nodSwatches, platformSettings, assetTypeEnum } from './db/schema'
import { requireAdmin } from './auth.functions'
import { logAdminAction } from './admin-audit.functions'
import { HEX_COLOR_RE } from './constants'
import { usableBackground, usablePaper } from './theme-assets'
import { upsertPlatformSetting, getPlatformSettingValue } from './services/platform-settings'

const assetTypeSchema = z.enum(assetTypeEnum.enumValues)
export type AssetType = z.infer<typeof assetTypeSchema>

export const getAdminContentData = createServerFn({
  method: 'GET',
  strict: false,
}).handler(async () => {
  await requireAdmin()
  const [assets, swatchList, fontList] = await Promise.all([
    db
      .select()
      .from(designAssets)
      .where(sql`not coalesce(${designAssets.metadata} @> '{"groupCover": true}'::jsonb, false)`)
      .orderBy(designAssets.displayOrder, desc(designAssets.createdAt)),
    db
      .select()
      .from(nodSwatches)
      .orderBy(nodSwatches.displayOrder, desc(nodSwatches.createdAt)),
    db
      .select()
      .from(fonts)
      .orderBy(fonts.displayOrder, desc(fonts.createdAt)),
  ])
  const coverDesigns = await db
    .select()
    .from(designAssets)
    .where(sql`coalesce(${designAssets.metadata} @> '{"groupCover": true}'::jsonb, false)`)
    .orderBy(designAssets.displayOrder, desc(designAssets.createdAt))

  return { assets, coverDesigns, swatches: swatchList, fonts: fontList }
})

// -- Assets ------------------------------------------------------------------

const upsertAssetSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(255),
  type: assetTypeSchema,
  fileUrl: z.string().max(2000).nullable().optional(),
  thumbnailUrl: z.string().max(2000).nullable().optional(),
  colorHex: z.string().max(20).nullable().optional(),
  isActive: z.boolean(),
  displayOrder: z.number().int().min(0),
})

export const upsertAdminAsset = createServerFn({ method: 'POST' })
  .validator((input: unknown) => upsertAssetSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin()
    const { id, ...fields } = data

    if (fields.type === 'solid_color') {
      fields.fileUrl = null
      fields.thumbnailUrl = null
      if (!fields.colorHex) throw new Error('Solid colors require a colorHex value')
    } else {
      if (!fields.fileUrl) throw new Error('File is required for this asset type')
      fields.thumbnailUrl = fields.fileUrl
    }

    if (id) {
      await db
        .update(designAssets)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(designAssets.id, id))
      await logAdminAction(userId, 'update_asset', 'design_asset', id, { name: fields.name, type: fields.type })
      return { ok: true }
    }
    await db.insert(designAssets).values(fields)
    await logAdminAction(userId, 'create_asset', 'design_asset', undefined, { name: fields.name, type: fields.type })
    return { ok: true }
  })

export const deleteAdminAsset = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.string().uuid().parse(input))
  .handler(async ({ data: id }) => {
    const { userId } = await requireAdmin()
    await db.delete(designAssets).where(eq(designAssets.id, id))
    await logAdminAction(userId, 'delete_asset', 'design_asset', id)
    return { ok: true }
  })

// -- Group card covers ------------------------------------------------------

export const COVER_PATTERNS = [
  'confetti',
  'sunburst',
  'polka',
  'waves',
  'stripes',
  'petals',
  'arches',
  'grid',
] as const

export type CoverPattern = (typeof COVER_PATTERNS)[number]

const coverPatternSchema = z.enum(COVER_PATTERNS)
const coverOccasionSchema = z.enum([
  'birthday',
  'farewell',
  'thank_you',
  'work_anniversary',
  'congratulations',
  'just_because',
  'custom',
])

const upsertCoverDesignSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(255),
  pattern: coverPatternSchema.nullable(),
  fileUrl: z.string().max(2000).nullable(),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  occasions: z.array(coverOccasionSchema).max(7),
  isActive: z.boolean(),
  displayOrder: z.number().int().min(0),
})

export const upsertAdminCoverDesign = createServerFn({ method: 'POST' })
  .validator((input: unknown) => upsertCoverDesignSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin()
    if (!data.pattern && !data.fileUrl) {
      throw new Error('Choose a pattern or upload a cover image')
    }

    const { id, pattern, fileUrl, ...fields } = data
    const values = {
      ...fields,
      type: 'abstract' as const,
      fileUrl: pattern ? null : fileUrl,
      thumbnailUrl: pattern ? null : fileUrl,
      metadata: {
        groupCover: true,
        pattern,
        accent: data.accent,
        occasions: data.occasions,
      },
    }

    if (id) {
      await db
        .update(designAssets)
        .set({ ...values, updatedAt: new Date() })
        .where(and(
          eq(designAssets.id, id),
          sql`coalesce(${designAssets.metadata} @> '{"groupCover": true}'::jsonb, false)`,
        ))
      await logAdminAction(userId, 'update_cover_design', 'design_asset', id, {
        name: fields.name,
        pattern,
      })
      return { ok: true }
    }

    await db.insert(designAssets).values(values)
    await logAdminAction(userId, 'create_cover_design', 'design_asset', undefined, {
      name: fields.name,
      pattern,
    })
    return { ok: true }
  })

export const deleteAdminCoverDesign = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.string().uuid().parse(input))
  .handler(async ({ data: id }) => {
    const { userId } = await requireAdmin()
    await db.delete(designAssets).where(and(
      eq(designAssets.id, id),
      sql`coalesce(${designAssets.metadata} @> '{"groupCover": true}'::jsonb, false)`,
    ))
    await logAdminAction(userId, 'delete_cover_design', 'design_asset', id)
    return { ok: true }
  })

// -- Fonts -------------------------------------------------------------------

const upsertFontSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(255),
  familyName: z.string().min(1).max(255),
  fileUrl: z.string().min(1).max(2000),
  previewUrl: z.string().max(2000).nullable().optional(),
  category: z.string().max(100).nullable().optional(),
  isActive: z.boolean(),
  displayOrder: z.number().int().min(0),
})

export const upsertAdminFont = createServerFn({ method: 'POST' })
  .validator((input: unknown) => upsertFontSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin()
    const { id, ...fields } = data
    if (id) {
      await db.update(fonts).set({ ...fields, updatedAt: new Date() }).where(eq(fonts.id, id))
      await logAdminAction(userId, 'update_font', 'font', id, { name: fields.name })
      return { ok: true }
    }
    await db.insert(fonts).values(fields)
    await logAdminAction(userId, 'create_font', 'font', undefined, { name: fields.name })
    return { ok: true }
  })

export const deleteAdminFont = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.string().uuid().parse(input))
  .handler(async ({ data: id }) => {
    const { userId } = await requireAdmin()
    await db.delete(fonts).where(eq(fonts.id, id))
    await logAdminAction(userId, 'delete_font', 'font', id)
    return { ok: true }
  })

// -- Swatches ----------------------------------------------------------------

const upsertNodSwatchSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(255),
  /** A paper is an image or a solid colour; the image wins when both are sent. */
  previewUrl: z.string().max(2000).nullable().optional(),
  colorHex: z.string().regex(HEX_COLOR_RE, 'Use a 6-digit hex colour').nullable().optional(),
  customization: z.record(z.string(), z.unknown()),
  isActive: z.boolean(),
  displayOrder: z.number().int().min(0),
})

export const upsertAdminNodSwatch = createServerFn({ method: 'POST' })
  .validator((input: unknown) => upsertNodSwatchSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin()
    const { id, ...rest } = data
    if (!rest.previewUrl && !rest.colorHex) throw new Error('Add an image or choose a colour')
    const fields = {
      ...rest,
      colorHex: rest.previewUrl ? null : rest.colorHex,
      paperType: rest.previewUrl ? ('texture' as const) : ('solid_color' as const),
    }
    if (id) {
      await db
        .update(nodSwatches)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(nodSwatches.id, id))
      await logAdminAction(userId, 'update_nod_swatch', 'nod_swatch', id, { name: fields.name })
      return { ok: true }
    }
    await db.insert(nodSwatches).values(fields)
    await logAdminAction(userId, 'create_nod_swatch', 'nod_swatch', undefined, { name: fields.name })
    return { ok: true }
  })

export const deleteAdminNodSwatch = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.string().uuid().parse(input))
  .handler(async ({ data: id }) => {
    const { userId } = await requireAdmin()
    await db.delete(nodSwatches).where(eq(nodSwatches.id, id))
    await logAdminAction(userId, 'delete_nod_swatch', 'nod_swatch', id)
    return { ok: true }
  })

// -- Success Headings --------------------------------------------------------

export const getSuccessHeadings = createServerFn({ method: 'GET' }).handler(
  async () => {
    const [row] = await db
      .select({ value: platformSettings.value })
      .from(platformSettings)
      .where(eq(platformSettings.key, 'success_headings'))
      .limit(1)
    return (row?.value as string[]) ?? ['Thank you for being kind & loving']
  },
)

export const saveSuccessHeadings = createServerFn({ method: 'POST' })
  .validator((input: { headings: string[] }) => {
    if (!Array.isArray(input.headings)) throw new Error('headings must be an array')
    if (input.headings.length > 20) throw new Error('Maximum 20 headings allowed')
    const filtered = input.headings.map((h) => h.trim()).filter(Boolean)
    if (filtered.length === 0) throw new Error('At least one heading is required')
    return { headings: filtered }
  })
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin()
    await upsertPlatformSetting(
      'success_headings',
      data.headings,
      'Randomized headings shown on the post-send success modal',
    )
    await logAdminAction(userId, 'update_success_headings', 'platform_setting', undefined, { count: data.headings.length })
    return { ok: true }
  })

/** Throws when a chosen background, paper or font isn't one senders can use. */
async function assertUsableTheme(theme: { backgroundId?: string | null; swatchId?: string | null; fontId?: string | null }) {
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

// -- Theme presets -----------------------------------------------------------

/** Read by the main app (src/lib/theme-presets.ts there): keep the key and shape in sync. */
const THEME_PRESETS_KEY = 'theme_presets'
const MAX_PRESETS = 30

export type ThemePreset = {
  id: string
  name: string
  backgroundId: string | null
  swatchId: string | null
  fontId: string | null
  isActive: boolean
}

const upsertThemePresetSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(60),
  backgroundId: z.string().uuid().nullable(),
  swatchId: z.string().uuid().nullable(),
  fontId: z.string().uuid().nullable(),
  isActive: z.boolean(),
})

async function readThemePresets(): Promise<ThemePreset[]> {
  const value = await getPlatformSettingValue<ThemePreset[]>(THEME_PRESETS_KEY)
  return Array.isArray(value) ? value : []
}

async function writeThemePresets(presets: ThemePreset[]) {
  await upsertPlatformSetting(THEME_PRESETS_KEY, presets, 'Themes the nod creator offers; each new nod opens on a random active one')
}

export const getThemePresets = createServerFn({ method: 'GET' }).handler(async () => {
  await requireAdmin()
  return readThemePresets()
})

export const upsertThemePreset = createServerFn({ method: 'POST' })
  .validator((input: unknown) => upsertThemePresetSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin()
    await assertUsableTheme(data)
    const presets = await readThemePresets()
    const preset: ThemePreset = { ...data, id: data.id ?? crypto.randomUUID() }
    const exists = presets.some((p) => p.id === preset.id)
    if (data.id && !exists) throw new Error('That preset no longer exists')
    if (!exists && presets.length >= MAX_PRESETS) throw new Error(`You can have up to ${MAX_PRESETS} presets`)
    await writeThemePresets(exists ? presets.map((p) => (p.id === preset.id ? preset : p)) : [...presets, preset])
    await logAdminAction(userId, exists ? 'update_theme_preset' : 'create_theme_preset', 'platform_setting', undefined, { presetId: preset.id, name: preset.name })
    return { ok: true }
  })

export const deleteThemePreset = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.string().uuid().parse(input))
  .handler(async ({ data: id }) => {
    const { userId } = await requireAdmin()
    const presets = await readThemePresets()
    await writeThemePresets(presets.filter((p) => p.id !== id))
    await logAdminAction(userId, 'delete_theme_preset', 'platform_setting', undefined, { presetId: id })
    return { ok: true }
  })

// -- Default Design ----------------------------------------------------------

const defaultDesignConfigSchema = z.object({
  backgroundId: z.string().uuid().optional(),
  swatchId: z.string().uuid().optional(),
  /** Forward-compatible alias; persisted storage remains swatchId. */
  paperId: z.string().uuid().optional(),
  fontId: z.string().uuid().optional(),
})

export type DefaultDesignConfig = z.infer<typeof defaultDesignConfigSchema>

export const getDefaultDesignConfig = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin()
    const value = await getPlatformSettingValue<DefaultDesignConfig>('default_design')
    return value?.swatchId || !value?.paperId
      ? (value ?? {})
      : { ...value, swatchId: value.paperId }
  },
)

export const saveDefaultDesignConfig = createServerFn({ method: 'POST' })
  .validator((input: unknown) => defaultDesignConfigSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin()
    const paperId = data.paperId ?? data.swatchId

    await assertUsableTheme({ ...data, swatchId: paperId })

    const value: DefaultDesignConfig = {}
    if (data.backgroundId) value.backgroundId = data.backgroundId
    if (paperId) value.swatchId = paperId
    if (data.fontId) value.fontId = data.fontId

    await upsertPlatformSetting(
      'default_design',
      value,
      'Default background, nod swatch, and font for new nods',
    )
    await logAdminAction(userId, 'update_default_design', 'platform_setting', undefined, value)
    return { ok: true }
  })
