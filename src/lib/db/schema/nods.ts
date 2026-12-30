import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  index,
  unique,
  check,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import {
  nodStatusEnum,
  nodTypeEnum,
  deliveryChannelEnum,
  deliveryStatusEnum,
  physicalDeliveryTypeEnum,
} from './enums'
import { users } from './users'
import { groupNods } from './group-nods'
import { workspaces } from './workspaces'
import { tsvector, encryptedText } from './custom-types'

export const nods = pgTable(
  'nods',
  {
    id: uuid().primaryKey().defaultRandom(),
    senderId: uuid('sender_id').references(() => users.id),
    /** Who it's from when no user sent it (nods the admin panel sends from Thirdnod). */
    senderName: varchar('sender_name', { length: 100 }),
    groupNodId: uuid('group_nod_id').references(() => groupNods.id, {
      onDelete: 'cascade',
    }),
    workspaceId: uuid('workspace_id').references(() => workspaces.id),
    status: nodStatusEnum().default('draft'),
    nodType: nodTypeEnum('nod_type').default('individual'),
    messageBody: text('message_body').notNull(),
    summary: varchar({ length: 150 }),
    slug: varchar({ length: 200 }).unique(),
    audioUrl: varchar('audio_url', { length: 500 }),
    audioDurationSecs: integer('audio_duration_secs'),
    customization: jsonb().notNull().default({}),
    isCoverCard: boolean('is_cover_card').default(false),
    scheduledAt: timestamp('scheduled_at'),
    publishedAt: timestamp('published_at'),
    hiddenFromWall: boolean('hidden_from_wall').default(false),
    featuredOnWall: boolean('featured_on_wall').default(false),
    archivedAt: timestamp('archived_at'),
    searchVector: tsvector('search_vector'),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_nods_sender_id').on(t.senderId),
    index('idx_nods_group_nod_id').on(t.groupNodId),
    index('idx_nods_workspace_id').on(t.workspaceId),
    index('idx_nods_status').on(t.status),
    index('idx_nods_nod_type').on(t.nodType),
    index('idx_nods_published_at').on(t.publishedAt),
    index('idx_nods_featured_on_wall').on(t.featuredOnWall),
    index('idx_nods_hidden_from_wall').on(t.hiddenFromWall),
    index('idx_nods_slug').on(t.slug),
  ],
)

export const nodRecipients = pgTable(
  'nod_recipients',
  {
    id: uuid().primaryKey().defaultRandom(),
    nodId: uuid('nod_id').references(() => nods.id, {
      onDelete: 'cascade',
    }),
    groupNodId: uuid('group_nod_id').references(() => groupNods.id, {
      onDelete: 'cascade',
    }),
    recipientName: varchar('recipient_name', { length: 255 }).notNull(),
    email: varchar({ length: 255 }),
    phoneNumber: encryptedText('phone_number'),
    instagramHandle: encryptedText('instagram_handle'),
    twitterHandle: encryptedText('twitter_handle'),
    facebookProfile: encryptedText('facebook_profile'),
    deliveryAddress: jsonb('delivery_address'),
    sendPhysicalCopy: boolean('send_physical_copy').default(false),
    physicalType: physicalDeliveryTypeEnum('physical_type'),
    claimedByUserId: uuid('claimed_by_user_id').references(() => users.id),
    claimCode: varchar('claim_code', { length: 20 }).unique(),
    claimedAt: timestamp('claimed_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_nod_recipients_nod_id').on(t.nodId),
    index('idx_nod_recipients_group_nod_id').on(t.groupNodId),
    index('idx_nod_recipients_email').on(t.email),
    index('idx_nod_recipients_claimed_by').on(t.claimedByUserId),
    index('idx_nod_recipients_claim_code').on(t.claimCode),
    check(
      'nod_or_group_nod_required',
      sql`${t.nodId} IS NOT NULL OR ${t.groupNodId} IS NOT NULL`,
    ),
  ],
)

export const nodTags = pgTable(
  'nod_tags',
  {
    id: uuid().primaryKey().defaultRandom(),
    nodId: uuid('nod_id').references(() => nods.id, {
      onDelete: 'cascade',
    }),
    groupNodId: uuid('group_nod_id').references(() => groupNods.id, {
      onDelete: 'cascade',
    }),
    tag: varchar({ length: 50 }).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_nod_tags_nod_id').on(t.nodId),
    index('idx_nod_tags_group_nod_id').on(t.groupNodId),
    index('idx_nod_tags_tag').on(t.tag),
    check(
      'tag_nod_or_group_required',
      sql`${t.nodId} IS NOT NULL OR ${t.groupNodId} IS NOT NULL`,
    ),
  ],
)

export const nodDeliveries = pgTable(
  'nod_deliveries',
  {
    id: uuid().primaryKey().defaultRandom(),
    nodId: uuid('nod_id').references(() => nods.id, {
      onDelete: 'cascade',
    }),
    groupNodId: uuid('group_nod_id').references(() => groupNods.id, {
      onDelete: 'cascade',
    }),
    channel: deliveryChannelEnum().notNull(),
    status: deliveryStatusEnum().default('pending'),
    deliveredAt: timestamp('delivered_at'),
    errorMessage: text('error_message'),
    // WhatsApp only. Sent and filled in by the main app (services/whatsapp-dispatch.ts there).
    providerMessageId: varchar('provider_message_id', { length: 64 }),
    attempts: integer().default(0).notNull(),
    runAt: timestamp('run_at'),
    phoneHash: varchar('phone_hash', { length: 64 }),
    awaitingReply: boolean('awaiting_reply').default(false).notNull(),
    repliedAt: timestamp('replied_at'),
    readAt: timestamp('read_at'),
    openedAt: timestamp('opened_at'),
    // Set when the message is a gift's password. References gift_links in the main app's schema.
    giftLinkId: uuid('gift_link_id'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_nod_deliveries_nod_id').on(t.nodId),
    index('idx_nod_deliveries_group_nod_id').on(t.groupNodId),
    index('idx_nod_deliveries_channel').on(t.channel),
    index('idx_nod_deliveries_status').on(t.status),
    index('idx_nod_deliveries_run_at').on(t.runAt).where(sql`${t.runAt} IS NOT NULL`),
    index('idx_nod_deliveries_awaiting').on(t.phoneHash).where(sql`${t.awaitingReply}`),
    check(
      'delivery_nod_or_group_required',
      sql`${t.nodId} IS NOT NULL OR ${t.groupNodId} IS NOT NULL`,
    ),
  ],
)

/** Numbers that replied STOP to a WhatsApp nod. Only a keyed hash is kept. */
export const whatsappOptOuts = pgTable('whatsapp_opt_outs', {
  phoneHash: varchar('phone_hash', { length: 64 }).primaryKey(),
  createdAt: timestamp('created_at').defaultNow(),
})

export const nodReactions = pgTable(
  'nod_reactions',
  {
    id: uuid().primaryKey().defaultRandom(),
    nodId: uuid('nod_id')
      .notNull()
      .references(() => nods.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    emoji: varchar({ length: 10 }).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_nod_reactions_nod_id').on(t.nodId),
    index('idx_nod_reactions_user_id').on(t.userId),
    unique('uq_nod_reactions').on(t.nodId, t.userId, t.emoji),
  ],
)

export const nodResponses = pgTable(
  'nod_responses',
  {
    id: uuid().primaryKey().defaultRandom(),
    nodId: uuid('nod_id')
      .notNull()
      .references(() => nods.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    responseBody: text('response_body').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_nod_responses_nod_id').on(t.nodId),
    index('idx_nod_responses_user_id').on(t.userId),
  ],
)

export const pinnedNods = pgTable(
  'pinned_nods',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    nodId: uuid('nod_id')
      .notNull()
      .references(() => nods.id, { onDelete: 'cascade' }),
    displayOrder: integer('display_order').default(0),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    unique('uq_pinned_nods').on(t.userId, t.nodId),
    index('idx_pinned_nods_user_id').on(t.userId),
  ],
)
