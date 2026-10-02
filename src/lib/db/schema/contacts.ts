import { pgTable, uuid, varchar, timestamp, index } from 'drizzle-orm/pg-core'
import { users } from './users'
import { encryptedText } from './custom-types'

export const contacts = pgTable(
  'contacts',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    name: varchar({ length: 255 }).notNull(),
    email: varchar({ length: 255 }),
    phoneNumber: encryptedText('phone_number'),
    streetAddress: encryptedText('street_address'),
    city: encryptedText('city'),
    state: encryptedText('state'),
    country: encryptedText('country'),
    postalCode: encryptedText('postal_code'),
    instagramHandle: encryptedText('instagram_handle'),
    twitterHandle: encryptedText('twitter_handle'),
    tiktokHandle: encryptedText('tiktok_handle'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [index('idx_contacts_user_id').on(t.userId)],
)
