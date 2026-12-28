import { z } from 'zod/v4'

const whole = (min: number, max: number) => z.number().int().min(min).max(max)
const perMinutes = z.strictObject({ limit: whole(1, 10_000), windowMinutes: whole(1, 1440) })
const perHours = z.strictObject({ limit: whole(1, 10_000), windowHours: whole(1, 168) })

/**
 * The settings the Platform Settings page can change, and what each accepts. Settings that
 * are missing here either have their own page (prices, themes, headings) or hold secrets.
 */
export const PLATFORM_SETTING_SCHEMAS: Record<string, z.ZodType> = {
  allowed_image_types: z.array(z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])).min(1),
  default_currency: z.string().regex(/^[A-Z]{3}$/, 'Use a 3-letter currency code'),
  expired_token_hours: whole(1, 8760),
  gift_link_expiry_days: z.strictObject({ days: whole(1, 3650) }),
  max_image_dimension: whole(100, 10_000),
  max_nod_message_length: whole(1, 50_000),
  max_tags_per_nod: whole(0, 50),
  max_upload_size_mb: whole(1, 100),
  profanity_filter_enabled: z.boolean(),
  rate_limit_api: perMinutes,
  rate_limit_auth: perMinutes,
  rate_limit_public: perMinutes,
  rate_limit_upload: perHours,
  stale_cart_hours: whole(1, 8760),
  store_credit_max_balance: z.strictObject({ amount: whole(0, 100_000_000), currency: z.literal('NGN') }),
  supported_countries: z.array(z.string().regex(/^[A-Z]{2}$/, 'Use 2-letter country codes')).min(1),
  wall_page_size: whole(1, 100),
}

export function isEditablePlatformSetting(key: string): boolean {
  return Object.hasOwn(PLATFORM_SETTING_SCHEMAS, key)
}
