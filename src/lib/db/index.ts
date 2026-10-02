import { neon } from '@neondatabase/serverless'
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http'
import { env } from '../env'

let _db: NeonHttpDatabase | undefined

export const db = new Proxy({} as NeonHttpDatabase, {
  get(_, prop) {
    if (!_db) {
      const sql = neon(env.DATABASE_URL)
      _db = drizzle({ client: sql })
    }
    return Reflect.get(_db, prop)
  },
})
