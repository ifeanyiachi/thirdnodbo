import { Pool } from '@neondatabase/serverless'
import { drizzle, type NeonDatabase } from 'drizzle-orm/neon-serverless'
import { env } from '../env'

type Transaction = Parameters<Parameters<NeonDatabase['transaction']>[0]>[0]

/**
 * Runs an interactive transaction on a connection of its own. The shared `db` uses the
 * neon-http driver, whose `transaction` always throws.
 */
export async function withTransaction<T>(run: (tx: Transaction) => Promise<T>): Promise<T> {
  const pool = new Pool({ connectionString: env.DATABASE_URL })
  try {
    return await drizzle(pool).transaction(run)
  } finally {
    await pool.end()
  }
}
