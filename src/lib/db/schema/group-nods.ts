import {
  pgTable,
  uuid,
  varchar,
  boolean,
  integer,
  timestamp,
  index,
} from 'drizzle-orm/pg-core'
import { nodStatusEnum } from './enums'
import { users } from './users'
import { workspaces } from './workspaces'
import { nods } from './nods'
import { encryptedText } from './custom-types'

export const groupNods = pgTable(
  'group_nods',
  {
    id: uuid().primaryKey().defaultRandom(),
    organizerId: uuid('organizer_id')
      .notNull()
      .references(() => users.id),
    workspaceId: uuid('workspace_id').references(() => workspaces.id),
    title: varchar({ length: 255 }),
    status: nodStatusEnum().default('draft'),
    isOpen: boolean('is_open').default(true),
    inviteCode: varchar('invite_code', { length: 20 }).unique().notNull(),
    submissionDeadline: timestamp('submission_deadline'),
    publishedAt: timestamp('published_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_group_nods_organizer_id').on(t.organizerId),
    index('idx_group_nods_workspace_id').on(t.workspaceId),
    index('idx_group_nods_invite_code').on(t.inviteCode),
    index('idx_group_nods_status').on(t.status),
  ],
)

export const groupNodContributors = pgTable(
  'group_nod_contributors',
  {
    id: uuid().primaryKey().defaultRandom(),
    groupNodId: uuid('group_nod_id')
      .notNull()
      .references(() => groupNods.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id),
    contributorName: varchar('contributor_name', { length: 255 }).notNull(),
    contributorEmail: encryptedText('contributor_email'),
    nodId: uuid('nod_id').references(() => nods.id),
    photoUrl: varchar('photo_url', { length: 500 }),
    isApproved: boolean('is_approved').default(true),
    displayOrder: integer('display_order').default(0),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_group_contributors_group_id').on(t.groupNodId),
    index('idx_group_contributors_user_id').on(t.userId),
    index('idx_group_contributors_nod_id').on(t.nodId),
  ],
)
