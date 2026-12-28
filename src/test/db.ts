import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { inject } from 'vitest'

const client = new PGlite()
export const testDb = drizzle({ client })

export async function createTables() {
  await client.exec(inject('schemaSql'))
}
