import {
  pgTable,
  uuid,
  varchar,
  decimal,
  timestamp,
  index,
  unique,
  check,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { storeCreditTxTypeEnum } from './enums'
import { users } from './users'

export const storeCreditWallets = pgTable(
  'store_credit_wallets',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    balance: decimal({ precision: 12, scale: 2 }).notNull().default('0'),
    currencyCode: varchar('currency_code', { length: 3 })
      .notNull()
      .default('NGN'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_wallet_user').on(t.userId),
    index('idx_wallets_user').on(t.userId),
    check('chk_wallet_balance_non_negative', sql`${t.balance} >= 0`),
  ],
)

export const storeCreditTransactions = pgTable(
  'store_credit_transactions',
  {
    id: uuid().primaryKey().defaultRandom(),
    walletId: uuid('wallet_id')
      .notNull()
      .references(() => storeCreditWallets.id),
    type: storeCreditTxTypeEnum().notNull(),
    amount: decimal({ precision: 12, scale: 2 }).notNull(),
    balanceAfter: decimal('balance_after', {
      precision: 12,
      scale: 2,
    }).notNull(),
    referenceType: varchar('reference_type', { length: 50 }),
    referenceId: uuid('reference_id'),
    description: varchar({ length: 500 }),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_credit_tx_wallet').on(t.walletId),
    index('idx_credit_tx_type').on(t.type),
    index('idx_credit_tx_reference').on(t.referenceType, t.referenceId),
    unique('uq_credit_tx_reference_type').on(
      t.referenceType,
      t.referenceId,
      t.type,
    ),
    index('idx_credit_tx_expires').on(t.expiresAt),
    index('idx_credit_tx_created').on(t.createdAt),
  ],
)
