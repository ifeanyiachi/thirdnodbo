import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api'
import type { TestProject } from 'vitest/node'
import * as schema from '../lib/db/schema'

declare module 'vitest' {
  export interface ProvidedContext {
    schemaSql: string
  }
}

/** Builds the schema's SQL once. Doing it in every test file is slow enough to time out. */
export default async function setup(project: TestProject) {
  const statements = await generateMigration(generateDrizzleJson({}), generateDrizzleJson(schema))
  project.provide('schemaSql', statements.join('\n'))
}
