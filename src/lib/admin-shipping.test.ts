import { beforeAll, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { getUnknownAddressPrice, saveUnknownAddressPrice } from './admin-shipping.functions'
import { platformSettings } from './db/schema'

beforeAll(async () => {
  await createTables()
  await signInAs((await createUser({ adminRole: 'admin' })).email)
})

it('saves the delivery price for unknown addresses where the main app reads it', async () => {
  expect(await getUnknownAddressPrice()).toBeNull()
  await saveUnknownAddressPrice({ data: { price: '2500' } })
  expect(await getUnknownAddressPrice()).toBe('2500')
  const [row] = await testDb.select().from(platformSettings).where(eq(platformSettings.key, 'unknown_address_delivery_price'))
  expect(row.value).toEqual({ price: '2500' })

  for (const price of ['0', '-5', '2,500', 'free']) await expect(saveUnknownAddressPrice({ data: { price } })).rejects.toThrow('Enter a price')
  await saveUnknownAddressPrice({ data: { price: null } })
  expect(await getUnknownAddressPrice()).toBeNull()
})
