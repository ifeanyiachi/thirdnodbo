import { z } from 'zod/v4'

const isDev = ['development', 'test'].includes(process.env.NODE_ENV ?? '')
const optInDev = <T extends z.ZodType>(schema: T) =>
  isDev ? schema.optional() : schema

const envSchema = z.object({
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  ENCRYPTION_KEY: z.string().length(64),
  APP_URL: z.url(),
  THIRDNOD_URL: z.url(),
  THIRDNOD_PAYMENT_API_SECRET: z.string().min(32).optional(),
  NODE_ENV: z.enum(['development', 'staging', 'production', 'test']),

  R2_ACCOUNT_ID: z.string().min(1),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET: z.string().min(1),
  R2_PUBLIC_URL: z.url(),

  AWS_SES_REGION: z.string().min(1).optional(),
  AWS_SES_ACCESS_KEY_ID: z.string().min(1).optional(),
  AWS_SES_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  SES_FROM_EMAIL: z.email().optional(),

  CRON_SECRET: optInDev(z.string().min(32)),
  QSTASH_TOKEN: z.string().min(1).optional(),
  CF_API_TOKEN: z.string().min(1).optional(),
  CF_ACCOUNT_ID: z.string().min(1).optional(),
  CF_WORKER_NAME: z.string().min(1).optional(),
}).superRefine((input, context) => {
  if (input.NODE_ENV !== 'development' && !input.THIRDNOD_PAYMENT_API_SECRET) {
    context.addIssue({
      code: 'custom',
      path: ['THIRDNOD_PAYMENT_API_SECRET'],
      message: 'Required outside development for the payment boundary',
    })
  }
})

export type Env = z.infer<typeof envSchema>

function validateEnv(): Env {
  const input: Record<string, string | undefined> = { ...process.env }
  if (isDev) {
    for (const key in input) {
      if (input[key] === '') input[key] = undefined
    }
  }
  const result = envSchema.safeParse(input)
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `  ${issue.path.join('.')}: ${issue.message}`)
      .join('\n')
    throw new Error(`Missing or invalid environment variables:\n${formatted}`)
  }
  return result.data
}

export const env = typeof window === 'undefined' ? validateEnv() : ({} as Env)
