import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { db } from './db'
import { platformSettings, emailTemplates, featureFlags } from './db/schema'
import { encryptFor } from './crypto'
import { sendEmail, interpolateTemplate } from './email'
import { requireAdmin } from './admin-session'
import { isEditablePlatformSetting, PLATFORM_SETTING_SCHEMAS } from './platform-setting-schemas'
import { changes, insertAdminLog, logAdminAction } from './admin-log'
import { withTransaction } from './db/transaction'

const PASSWORD_MASK = '••••••••'

// These hold encrypted secrets and have their own functions. getPlatformSettings must
// never return them.
function isSecretSettingKey(key: string): boolean {
  return key === 'smtp_config' || key.startsWith('cron_')
}

export const getAdminSettingsData = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')

    const [smtpRow] = await db
      .select({ value: platformSettings.value })
      .from(platformSettings)
      .where(eq(platformSettings.key, 'smtp_config'))
      .limit(1)

    const rawTemplates = await db
      .select()
      .from(emailTemplates)
      .orderBy(emailTemplates.slug)

    const templates = rawTemplates.map((t) => ({
      ...t,
      variables: (t.variables ?? []) as Array<{ name: string; description: string; sample: string }>,
      isActive: t.isActive ?? true,
      createdAt: t.createdAt?.toISOString() ?? null,
      updatedAt: t.updatedAt?.toISOString() ?? null,
    }))

    type StoredConfig = {
      host: string
      port: number
      username: string
      passwordEncrypted: string
      fromEmail: string
      fromName: string
      encryption: 'tls' | 'ssl' | 'none'
    }

    let smtpConfig: {
      host: string
      port: number
      username: string
      password: string
      fromEmail: string
      fromName: string
      encryption: 'tls' | 'ssl' | 'none'
    } | null = null

    if (smtpRow) {
      const stored = smtpRow.value as StoredConfig
      if (stored.host) {
        smtpConfig = {
          host: stored.host,
          port: stored.port,
          username: stored.username,
          password: PASSWORD_MASK,
          fromEmail: stored.fromEmail,
          fromName: stored.fromName,
          encryption: stored.encryption,
        }
      }
    }

    const hasEnvFallback = !!(
      process.env.AWS_SES_REGION &&
      process.env.AWS_SES_ACCESS_KEY_ID &&
      process.env.AWS_SES_SECRET_ACCESS_KEY &&
      process.env.SES_FROM_EMAIL
    )

    return {
      smtpConfig,
      hasEnvFallback,
      sesRegion: process.env.AWS_SES_REGION ?? null,
      templates,
    }
  },
)

const saveSmtpConfigSchema = z.object({
  host: z.string().min(1).max(255),
  port: z.number().int().min(1).max(65535),
  username: z.string().min(1).max(255),
  password: z.string().min(1).max(500),
  fromEmail: z.string().min(1).max(255),
  fromName: z.string().max(255),
  encryption: z.enum(['tls', 'ssl']),
})

export const saveSmtpConfig = createServerFn({ method: 'POST' })
  .validator((data: unknown) => saveSmtpConfigSchema.parse(data))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('super_admin', { recentCode: true })

    let passwordEncrypted: string

    if (data.password === PASSWORD_MASK) {
      const [existing] = await db
        .select({ value: platformSettings.value })
        .from(platformSettings)
        .where(eq(platformSettings.key, 'smtp_config'))
        .limit(1)
      if (!existing) throw new Error('No existing config to preserve password from')
      const stored = existing.value as {
        host: string
        port: number
        username: string
        encryption: string
        passwordEncrypted: string
      }
      // Otherwise the saved password could be sent to a server someone else controls.
      if (
        stored.host !== data.host ||
        stored.port !== data.port ||
        stored.username !== data.username ||
        stored.encryption !== data.encryption
      ) {
        throw new Error('Enter the SMTP password again to change the host, port, username or encryption')
      }
      passwordEncrypted = stored.passwordEncrypted
    } else {
      passwordEncrypted = encryptFor('smtp.password', data.password)
    }

    const value = {
      host: data.host,
      port: data.port,
      username: data.username,
      passwordEncrypted,
      fromEmail: data.fromEmail,
      fromName: data.fromName,
      encryption: data.encryption,
    }

    await withTransaction(async (tx) => {
      const [before] = await tx
        .select({ value: platformSettings.value })
        .from(platformSettings)
        .where(eq(platformSettings.key, 'smtp_config'))
        .limit(1)
      await tx
        .insert(platformSettings)
        .values({ key: 'smtp_config', value, description: 'SMTP email delivery configuration' })
        .onConflictDoUpdate({ target: platformSettings.key, set: { value, updatedAt: new Date() } })
      await insertAdminLog(tx, userId, 'update_smtp_config', 'platform_setting', 'smtp_config', changes(before?.value as object, value))
    })

    return { ok: true }
  })

export const deleteSmtpConfig = createServerFn({ method: 'POST' }).handler(
  async () => {
    const { userId } = await requireAdmin('super_admin', { recentCode: true })
    await withTransaction(async (tx) => {
      await tx.delete(platformSettings).where(eq(platformSettings.key, 'smtp_config'))
      await insertAdminLog(tx, userId, 'delete_smtp_config', 'platform_setting', 'smtp_config')
    })
    return { ok: true }
  },
)

// Test emails go only to the admin who asks, so they can't be used to email anyone else.
export const testSmtpConnection = createServerFn({ method: 'POST' })
  .handler(async () => {
    const { userId, email } = await requireAdmin('super_admin')

    const result = await sendEmail({
      to: email,
      subject: 'Thirdnod — SMTP Test Email',
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 20px;">
          <div style="text-align: center; margin-bottom: 32px;">
            <h1 style="color: #c84a3a; font-size: 24px; margin: 0;">thirdnod</h1>
          </div>
          <div style="background: #f9fafb; border-radius: 12px; padding: 32px; text-align: center;">
            <p style="font-size: 20px; font-weight: 600; margin: 0 0 8px;">SMTP Configuration Working</p>
            <p style="color: #6b7280; margin: 0;">Your email delivery settings are correctly configured.</p>
          </div>
          <p style="color: #9ca3af; font-size: 12px; text-align: center; margin-top: 32px;">
            Sent from Thirdnod Admin Panel
          </p>
        </div>
      `,
    })

    await logAdminAction(userId, 'test_smtp', 'platform_setting')

    return result
  })

const upsertEmailTemplateSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().min(1).max(100),
  name: z.string().min(1).max(255),
  subject: z.string().min(1).max(500),
  htmlBody: z.string().min(1),
  textBody: z.string().optional(),
  variables: z.array(z.object({
    name: z.string().min(1),
    description: z.string(),
    sample: z.string(),
  })),
  isActive: z.boolean(),
})

export const upsertEmailTemplate = createServerFn({ method: 'POST' })
  .validator((data: unknown) => upsertEmailTemplateSchema.parse(data))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    if (data.id) {
      await db
        .update(emailTemplates)
        .set({
          slug: data.slug,
          name: data.name,
          subject: data.subject,
          htmlBody: data.htmlBody,
          textBody: data.textBody ?? null,
          variables: data.variables,
          isActive: data.isActive,
          updatedAt: new Date(),
        })
        .where(eq(emailTemplates.id, data.id))
      await logAdminAction(userId, 'update_email_template', 'email_template', data.id)
    } else {
      const [inserted] = await db.insert(emailTemplates).values({
        slug: data.slug,
        name: data.name,
        subject: data.subject,
        htmlBody: data.htmlBody,
        textBody: data.textBody ?? null,
        variables: data.variables,
        isActive: data.isActive,
      }).returning({ id: emailTemplates.id })
      await logAdminAction(userId, 'create_email_template', 'email_template', inserted.id)
    }

    return { ok: true }
  })

const deleteEmailTemplateSchema = z.object({
  id: z.string().uuid(),
})

export const deleteEmailTemplate = createServerFn({ method: 'POST' })
  .validator((data: unknown) => deleteEmailTemplateSchema.parse(data))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')
    await db.delete(emailTemplates).where(eq(emailTemplates.id, data.id))
    await logAdminAction(userId, 'delete_email_template', 'email_template', data.id)
    return { ok: true }
  })

const sendTestTemplateEmailSchema = z.object({
  templateId: z.string().uuid(),
})

export const sendTestTemplateEmail = createServerFn({ method: 'POST' })
  .validator((data: unknown) => sendTestTemplateEmailSchema.parse(data))
  .handler(async ({ data }) => {
    const { userId, email } = await requireAdmin('admin')

    const [template] = await db
      .select()
      .from(emailTemplates)
      .where(eq(emailTemplates.id, data.templateId))
      .limit(1)

    if (!template) return { ok: false, error: 'Template not found' }

    const vars = (template.variables as Array<{ name: string; sample: string }>) ?? []
    const sampleVars: Record<string, string> = {}
    for (const v of vars) {
      sampleVars[v.name] = v.sample
    }

    const html = interpolateTemplate(template.htmlBody, sampleVars)
    const subject = interpolateTemplate(template.subject, sampleVars)
    const text = template.textBody
      ? interpolateTemplate(template.textBody, sampleVars)
      : undefined

    await logAdminAction(userId, 'test_email_template', 'email_template', data.templateId)

    return sendEmail({ to: email, subject: `[TEST] ${subject}`, html, text })
  })

export const getPlatformSettings = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')
    const rows = await db
      .select()
      .from(platformSettings)
      .orderBy(platformSettings.key)
    return rows.filter((r) => !isSecretSettingKey(r.key)).map((r) => ({
      id: r.id,
      key: r.key,
      valueJson: JSON.stringify(r.value),
      description: r.description,
      editable: isEditablePlatformSetting(r.key),
      updatedAt: r.updatedAt?.toISOString() ?? null,
    }))
  },
)

const updatePlatformSettingSchema = z.object({
  id: z.string().uuid(),
  value: z.unknown(),
})

export const updatePlatformSetting = createServerFn({ method: 'POST' })
  .validator((data: unknown) => updatePlatformSettingSchema.parse(data))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('super_admin')
    const [row] = await db
      .select({ key: platformSettings.key, value: platformSettings.value })
      .from(platformSettings)
      .where(eq(platformSettings.id, data.id))
      .limit(1)
    if (!row) throw new Error('Setting not found')
    if (!isEditablePlatformSetting(row.key)) throw new Error('This setting cannot be changed here')
    const parsed = PLATFORM_SETTING_SCHEMAS[row.key].safeParse(data.value)
    if (!parsed.success) throw new Error(`Invalid value: ${z.prettifyError(parsed.error)}`)
    await withTransaction(async (tx) => {
      await tx.update(platformSettings).set({ value: parsed.data, updatedAt: new Date() }).where(eq(platformSettings.id, data.id))
      await insertAdminLog(tx, userId, 'update_platform_setting', 'platform_setting', data.id, {
        key: row.key,
        ...changes({ value: row.value }, { value: parsed.data }),
      })
    })
    return { ok: true }
  })

export const getFeatureFlags = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')
    const rows = await db
      .select()
      .from(featureFlags)
      .orderBy(featureFlags.key)
    return rows.map((r) => ({
      id: r.id,
      key: r.key,
      enabled: r.enabled ?? false,
      description: r.description,
      updatedAt: r.updatedAt?.toISOString() ?? null,
    }))
  },
)

const updateFeatureFlagSchema = z.object({
  id: z.string().uuid(),
  enabled: z.boolean(),
})

export const updateFeatureFlag = createServerFn({ method: 'POST' })
  .validator((data: unknown) => updateFeatureFlagSchema.parse(data))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')
    const [row] = await db
      .select({ key: featureFlags.key, enabled: featureFlags.enabled })
      .from(featureFlags)
      .where(eq(featureFlags.id, data.id))
      .limit(1)
    await db
      .update(featureFlags)
      .set({ enabled: data.enabled, updatedAt: new Date() })
      .where(eq(featureFlags.id, data.id))
    await logAdminAction(userId, 'update_feature_flag', 'feature_flag', data.id, { key: row?.key, ...changes(row, { enabled: data.enabled }) })
    return { ok: true }
  })
