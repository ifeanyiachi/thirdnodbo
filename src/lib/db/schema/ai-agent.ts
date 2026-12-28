import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  real,
  timestamp,
  jsonb,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { encryptedSecret } from './custom-types'
import { users } from './users'

export const aiAgentSettings = pgTable('ai_agent_settings', {
  id: varchar({ length: 50 }).primaryKey().default('default'),
  openrouterApiKey: encryptedSecret('ai.openrouter-key')('openrouter_api_key'),
  modelSlotA: varchar('model_slot_a', { length: 200 }),
  modelSlotB: varchar('model_slot_b', { length: 200 }),
  activeModelSlot: varchar('active_model_slot', { length: 1 }).default('a').notNull(),
  systemInstructions: text('system_instructions'),
  greetingMessage: text('greeting_message'),
  temperature: real().default(0.7),
  maxTokens: integer('max_tokens').default(1024),
  allowAddGiftsFromChat: boolean('allow_add_gifts_from_chat').default(true),
  visibility: jsonb().$type<Record<string, { enabled: boolean; requireAuth: boolean }>>().default({}),
  sessionMessageLimit: integer('session_message_limit'),
  userMessageLimit: integer('user_message_limit'),
  userLimitPeriod: varchar('user_limit_period', { length: 20 }),
  userLimitExpiresAt: timestamp('user_limit_expires_at'),
  // Signed-out visitors, counted per IP (only used where guests are allowed).
  guestMessageLimit: integer('guest_message_limit'),
  guestLimitPeriod: varchar('guest_limit_period', { length: 20 }),
  // AI picks in the nod composer's Send row (see send-row-gifts.ts).
  giftSuggestionsEnabled: boolean('gift_suggestions_enabled').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
})

export const aiAgentUsage = pgTable(
  'ai_agent_usage',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    messageCount: integer('message_count').default(0).notNull(),
    periodStart: timestamp('period_start').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [uniqueIndex('ai_agent_usage_user_idx').on(table.userId)],
)
