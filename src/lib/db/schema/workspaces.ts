import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  decimal,
  boolean,
  timestamp,
  date,
  jsonb,
  index,
  unique,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core'
import {
  workspaceRoleEnum,
  workspaceInviteStatusEnum,
  subscriptionPlanEnum,
  subscriptionStatusEnum,
  giftBudgetPeriodEnum,
  recognitionModeEnum,
  voteCostModeEnum,
} from './enums'
import { users } from './users'

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 255 }).notNull(),
    slug: varchar({ length: 255 }).unique().notNull(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id),
    logoUrl: varchar('logo_url', { length: 500 }),
    description: text(),
    brandColor: varchar('brand_color', { length: 7 }),
    subscriptionPlan: subscriptionPlanEnum('subscription_plan').default('free'),
    subscriptionStatus: subscriptionStatusEnum('subscription_status').default('active'),
    maxSeats: integer('max_seats'),
    currencyCode: varchar('currency_code', { length: 3 }).default('NGN'),
    giftBudgetTotal: decimal('gift_budget_total', { precision: 10, scale: 2 }).default('0'),
    giftBudgetRemaining: decimal('gift_budget_remaining', { precision: 10, scale: 2 }).default('0'),
    giftBudgetPerEmployee: decimal('gift_budget_per_employee', { precision: 10, scale: 2 }),
    giftBudgetPeriod: giftBudgetPeriodEnum('gift_budget_period'),
    allowPublicWall: boolean('allow_public_wall').default(true),
    showLeaderboard: boolean('show_leaderboard').default(true),
    joinLinkEnabled: boolean('join_link_enabled').default(false),
    joinLinkToken: varchar('join_link_token', { length: 255 }).unique(),
    defaultJoinRole: workspaceRoleEnum('default_join_role').default('member'),
    allowedEmailDomains: text('allowed_email_domains').array(),
    autoCelebrateBirthdays: boolean('auto_celebrate_birthdays').default(false),
    autoCelebrateAnniversaries: boolean('auto_celebrate_anniversaries').default(false),
    celebrationMode: varchar('celebration_mode', { length: 20 }).default('notify'),
    allowDonationRewards: boolean('allow_donation_rewards').default(true),
    recognitionMode: recognitionModeEnum('recognition_mode').default('points'),
    pointValue: decimal('point_value', { precision: 10, scale: 2 }),
    monthlyPointsAllowance: integer('monthly_points_allowance').default(0),
    voteCostMode: voteCostModeEnum('vote_cost_mode').default('allowance'),
    maxVotesPerRecognition: integer('max_votes_per_recognition'),
    pointsExpireMonths: integer('points_expire_months'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_workspaces_owner').on(t.ownerId),
    index('idx_workspaces_slug').on(t.slug),
    index('idx_workspaces_join_link_token').on(t.joinLinkToken),
  ],
)

export const workspaceMembers = pgTable(
  'workspace_members',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    role: workspaceRoleEnum().default('member'),
    jobTitle: varchar('job_title', { length: 255 }),
    department: varchar({ length: 255 }),
    workPhone: varchar('work_phone', { length: 50 }),
    deliveryAddress: jsonb('delivery_address'),
    giftBudgetUsed: decimal('gift_budget_used', { precision: 10, scale: 2 }).default('0'),
    giftBudgetPeriodStart: timestamp('gift_budget_period_start'),
    managerMemberId: uuid('manager_member_id').references((): AnyPgColumn => workspaceMembers.id),
    dateOfBirth: date('date_of_birth'),
    employmentStartDate: date('employment_start_date'),
    birthdayOptOut: boolean('birthday_opt_out').default(false),
    whatsappOptIn: boolean('whatsapp_opt_in').default(false),
    status: varchar('status', { length: 20 }).default('active'),
    pointsAllowanceRemaining: integer('points_allowance_remaining').default(0),
    pointsRedeemableBalance: integer('points_redeemable_balance').default(0),
    pointsAllowancePeriodStart: timestamp('points_allowance_period_start'),
    pointsEarnedLifetime: integer('points_earned_lifetime').default(0),
    joinedAt: timestamp('joined_at').defaultNow(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_workspace_member').on(t.workspaceId, t.userId),
    index('idx_workspace_members_workspace').on(t.workspaceId),
    index('idx_workspace_members_user').on(t.userId),
    index('idx_workspace_members_department').on(t.department),
    index('idx_workspace_members_manager').on(t.workspaceId, t.managerMemberId),
  ],
)

export const workspaceInvitations = pgTable(
  'workspace_invitations',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    invitedByUserId: uuid('invited_by_user_id')
      .notNull()
      .references(() => users.id),
    email: varchar({ length: 255 }).notNull(),
    role: workspaceRoleEnum().default('member'),
    status: workspaceInviteStatusEnum().default('pending'),
    token: varchar({ length: 255 }).unique().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_workspace_invitations_workspace').on(t.workspaceId),
    index('idx_workspace_invitations_email').on(t.email),
    index('idx_workspace_invitations_token').on(t.token),
    index('idx_workspace_invitations_status').on(t.status),
  ],
)

export const workspaceBudgetUsage = pgTable(
  'workspace_budget_usage',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    month: integer().notNull(),
    year: integer().notNull(),
    amountUsed: decimal('amount_used', { precision: 10, scale: 2 })
      .notNull()
      .default('0'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_budget_usage').on(t.workspaceId, t.userId, t.month, t.year),
    index('idx_budget_usage_workspace').on(t.workspaceId),
    index('idx_budget_usage_user').on(t.userId),
  ],
)
