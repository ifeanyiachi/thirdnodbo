import { eq } from 'drizzle-orm'
import { db } from '../db'
import { platformSettings } from '../db/schema'

export async function upsertPlatformSetting(
  key: string,
  value: unknown,
  description?: string,
) {
  const [existing] = await db
    .select({ id: platformSettings.id })
    .from(platformSettings)
    .where(eq(platformSettings.key, key))
    .limit(1)

  if (existing) {
    await db
      .update(platformSettings)
      .set({ value, updatedAt: new Date() })
      .where(eq(platformSettings.key, key))
  } else {
    await db.insert(platformSettings).values({
      key,
      value,
      ...(description ? { description } : {}),
    })
  }
}

export async function getPlatformSettingValue<T = unknown>(key: string): Promise<T | null> {
  const [row] = await db
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, key))
    .limit(1)
  return (row?.value as T) ?? null
}
