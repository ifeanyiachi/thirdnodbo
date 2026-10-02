import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import { visibilityEnum, winVisibilityEnum } from './enums'
import { users } from './users'
import { boolean } from 'drizzle-orm/pg-core'

export const userProfileSettings = pgTable('user_profile_settings', {
  id: uuid().primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .unique()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  profileVisibility: visibilityEnum('profile_visibility').default('public'),
  receivedNodsVisibility: visibilityEnum('received_nods_visibility').default(
    'public',
  ),
  sentNodsVisibility: visibilityEnum('sent_nods_visibility').default(
    'public',
  ),
  winsVisibility: visibilityEnum('wins_visibility').default('public'),
  sendMeNodEnabled: boolean('send_me_nod_enabled').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
})

export const wins = pgTable(
  'wins',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: varchar({ length: 255 }).notNull(),
    description: text(),
    imageUrl: varchar('image_url', { length: 500 }),
    visibility: winVisibilityEnum().default('public'),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_wins_user_id').on(t.userId),
    index('idx_wins_visibility').on(t.visibility),
    index('idx_wins_created_at').on(t.createdAt),
  ],
)

export const winTags = pgTable(
  'win_tags',
  {
    id: uuid().primaryKey().defaultRandom(),
    winId: uuid('win_id')
      .notNull()
      .references(() => wins.id, { onDelete: 'cascade' }),
    tag: varchar({ length: 50 }).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [index('idx_win_tags_win_id').on(t.winId)],
)

export const winReactions = pgTable(
  'win_reactions',
  {
    id: uuid().primaryKey().defaultRandom(),
    winId: uuid('win_id')
      .notNull()
      .references(() => wins.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    emoji: varchar({ length: 10 }).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    unique('uq_win_reactions').on(t.winId, t.userId, t.emoji),
    index('idx_win_reactions_win_id').on(t.winId),
  ],
)
