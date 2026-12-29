import { eq, isNull } from 'drizzle-orm'
import { beforeAll, expect, it } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { bulkDeleteAdminProducts } from './admin-products.functions'
import { adminActionLogs, products } from './db/schema'

beforeAll(async () => {
  await createTables()
  await signInAs((await createUser({ adminRole: 'admin' })).email)
})

it('deletes only the products selected', async () => {
  const saved = await testDb
    .insert(products)
    .values(['Rose', 'Lily', 'Tulip'].map((name) => ({ name, slug: name, basePrice: '100' })))
    .returning()

  await bulkDeleteAdminProducts({ data: { productIds: [saved[0]!.id, saved[1]!.id] } })

  expect((await testDb.select().from(products).where(isNull(products.deletedAt))).map((p) => p.name)).toEqual(['Tulip'])
  const logs = await testDb.select().from(adminActionLogs).where(eq(adminActionLogs.action, 'bulk_delete_products'))
  expect(logs).toMatchObject([{ details: { count: 2 } }])
})
