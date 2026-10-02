import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, desc } from 'drizzle-orm'
import { db } from './db'
import { designAssets, fonts, nodSwatches, platformSettings, assetTypeEnum } from './db/schema'
import { requireAdmin } from './auth.functions'
import { logAdminAction } from './admin-audit.functions'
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
  return { assets, swatches: swatchList, fonts: fontList }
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
  previewUrl: z.string().max(2000).nullable().optional(),
  customization: z.record(z.string(), z.unknown()),
  isActive: z.boolean(),
  displayOrder: z.number().int().min(0),
})

export const upsertAdminNodSwatch = createServerFn({ method: 'POST' })
  .validator((input: unknown) => upsertNodSwatchSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin()
    const { id, ...fields } = data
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

// -- Default Design ----------------------------------------------------------

const defaultDesignConfigSchema = z.object({
  backgroundId: z.string().uuid().optional(),
  swatchId: z.string().uuid().optional(),
  fontId: z.string().uuid().optional(),
})

type DefaultDesignConfig = z.infer<typeof defaultDesignConfigSchema>

export const getDefaultDesignConfig = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin()
    const value = await getPlatformSettingValue<DefaultDesignConfig>('default_design')
    return value ?? {}
  },
)

export const saveDefaultDesignConfig = createServerFn({ method: 'POST' })
  .validator((input: unknown) => defaultDesignConfigSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin()

    const value: DefaultDesignConfig = {}
    if (data.backgroundId) value.backgroundId = data.backgroundId
    if (data.swatchId) value.swatchId = data.swatchId
    if (data.fontId) value.fontId = data.fontId

    await upsertPlatformSetting(
      'default_design',
      value,
      'Default background, nod swatch, and font for new nods',
    )
    await logAdminAction(userId, 'update_default_design', 'platform_setting', undefined, value)
    return { ok: true }
  })
