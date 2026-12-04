import {
  pgTable,
  uuid,
  varchar,
  boolean,
  integer,
  timestamp,
  jsonb,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import { assetTypeEnum, paperTypeEnum } from './enums'

export const nodSwatches = pgTable(
  'nod_swatches',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 255 }).notNull(),
    paperType: paperTypeEnum('paper_type'),
    previewUrl: varchar('preview_url', { length: 500 }),
    colorHex: varchar('color_hex', { length: 7 }),
    customization: jsonb().notNull().default({}),
    isActive: boolean('is_active').default(true),
    displayOrder: integer('display_order').default(0),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_nod_swatch_name').on(t.name),
    index('idx_nod_swatches_active').on(t.isActive),
    index('idx_nod_swatches_paper_type').on(t.paperType),
  ],
)

export const designAssets = pgTable(
  'design_assets',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 255 }).notNull(),
    type: assetTypeEnum().notNull(),
    fileUrl: varchar('file_url', { length: 500 }),
    thumbnailUrl: varchar('thumbnail_url', { length: 500 }),
    colorHex: varchar('color_hex', { length: 7 }),
    metadata: jsonb().default({}),
    isActive: boolean('is_active').default(true),
    displayOrder: integer('display_order').default(0),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_design_assets_type').on(t.type),
    index('idx_design_assets_active').on(t.isActive),
  ],
)

export const fonts = pgTable(
  'fonts',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 100 }).notNull(),
    familyName: varchar('family_name', { length: 100 }).notNull(),
    fileUrl: varchar('file_url', { length: 500 }).notNull(),
    previewUrl: varchar('preview_url', { length: 500 }),
    category: varchar({ length: 50 }),
    isActive: boolean('is_active').default(true),
    displayOrder: integer('display_order').default(0),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [index('idx_fonts_active').on(t.isActive)],
)
