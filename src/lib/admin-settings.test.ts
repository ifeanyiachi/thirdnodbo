import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import {
  deleteSmtpConfig,
  getAdminSettingsData,
  getPlatformSettings,
  sendTestTemplateEmail,
  saveSmtpConfig,
  testSmtpConnection,
  updatePlatformSetting,
} from './admin-settings.functions'
import { decryptFor, encryptFor } from './crypto'
import { emailTemplates, platformSettings, rateLimitBuckets } from './db/schema'

const sendEmail = vi.hoisted(() => vi.fn(async (_: { to: string }) => ({ ok: true })))
vi.mock('./email', async (original) => ({ ...(await original<object>()), sendEmail }))

const MASK = '••••••••'
const server = {
  host: 'smtp.example.com',
  port: 587,
  username: 'mailer',
  encryption: 'tls' as const,
}
const from = { fromEmail: 'hello@example.com', fromName: 'Thirdnod' }
const emails = {} as Record<'super_admin' | 'admin' | 'support_agent', string>

const setting = async (key: string) =>
  (await testDb.select().from(platformSettings).where(eq(platformSettings.key, key)))[0]
const storedSmtp = async () => (await setting('smtp_config'))?.value as Record<string, string>

beforeAll(async () => {
  await createTables()
  for (const adminRole of ['super_admin', 'admin', 'support_agent'] as const) {
    emails[adminRole] = (await createUser({ adminRole })).email
  }
})

beforeEach(async () => {
  sendEmail.mockClear()
  await testDb.delete(rateLimitBuckets)
  await testDb.delete(platformSettings)
  await testDb.insert(platformSettings).values([
    { key: 'smtp_config', value: { ...server, ...from, passwordEncrypted: encryptFor('smtp.password', 'smtp-secret') } },
    { key: 'cron_general', value: { appUrl: 'https://example.com', cronSecretEncrypted: encryptFor('cron.secret', 'cron-secret') } },
    { key: 'gift_link_expiry_days', value: { days: 30 } },
    { key: 'physical_copy_prices', value: { printed: 5000 } },
  ])
})

describe.each(['support_agent', 'admin'] as const)('%s', (role) => {
  it('cannot use the super admin settings functions', async () => {
    await signInAs(emails[role])
    const { id } = await setting('gift_link_expiry_days')
    const denied = 'Insufficient permissions'

    await expect(saveSmtpConfig({ data: { ...server, ...from, password: 'x' } })).rejects.toThrow(denied)
    await expect(deleteSmtpConfig()).rejects.toThrow(denied)
    await expect(testSmtpConnection()).rejects.toThrow(denied)
    await expect(updatePlatformSetting({ data: { id, value: { days: 1 } } })).rejects.toThrow(denied)

    expect(decryptFor('smtp.password', (await storedSmtp()).passwordEncrypted)).toBe('smtp-secret')
    expect((await setting('gift_link_expiry_days')).value).toEqual({ days: 30 })
    expect(sendEmail).not.toHaveBeenCalled()
  })
})

describe('encrypted settings', () => {
  it('are never returned', async () => {
    await signInAs(emails.super_admin)
    const { passwordEncrypted } = await storedSmtp()
    const { cronSecretEncrypted } = (await setting('cron_general')).value as Record<string, string>
    const settings = await getPlatformSettings()
    const response = JSON.stringify([settings, await getAdminSettingsData()])

    expect(settings.map((s) => [s.key, s.editable])).toEqual([
      ['gift_link_expiry_days', true],
      ['physical_copy_prices', false],
    ])
    expect(response).not.toContain(passwordEncrypted)
    expect(response).not.toContain(cronSecretEncrypted)
  })

  it.each(['smtp_config', 'cron_general', 'physical_copy_prices'])('%s cannot be changed as a platform setting', async (key) => {
    await signInAs(emails.super_admin)
    const before = await setting(key)
    await expect(updatePlatformSetting({ data: { id: before.id, value: {} } })).rejects.toThrow('cannot be changed here')
    expect((await setting(key)).value).toEqual(before.value)
  })
})

describe('super admin', () => {
  beforeEach(async () => {
    await signInAs(emails.super_admin)
  })

  it('can change an ordinary setting', async () => {
    const { id } = await setting('gift_link_expiry_days')
    await updatePlatformSetting({ data: { id, value: { days: 14 } } })
    expect((await setting('gift_link_expiry_days')).value).toEqual({ days: 14 })
  })

  it.each([14, { days: 0 }, { days: '14' }, { days: 14, extra: true }, null])(
    'cannot save %j as the gift link expiry',
    async (value) => {
      const { id } = await setting('gift_link_expiry_days')
      await expect(updatePlatformSetting({ data: { id, value } })).rejects.toThrow('Invalid value')
      expect((await setting('gift_link_expiry_days')).value).toEqual({ days: 30 })
    },
  )

  it('can send test emails only to themselves', async () => {
    const [template] = await testDb
      .insert(emailTemplates)
      .values({ slug: 'test', name: 'Test', subject: 'Hi', htmlBody: '<p>Hi</p>' })
      .returning()
    const recipientEmail = 'victim@example.com'
    await testSmtpConnection({ data: { recipientEmail } } as never)
    await sendTestTemplateEmail({ data: { templateId: template.id, recipientEmail } as never })
    expect(sendEmail.mock.calls).toEqual([
      [expect.objectContaining({ to: emails.super_admin })],
      [expect.objectContaining({ to: emails.super_admin })],
    ])
  })

  it.each([
    ['host', { host: 'smtp.evil.example' }],
    ['port', { port: 2525 }],
    ['username', { username: 'other' }],
    ['encryption', { encryption: 'ssl' as const }],
  ])('must enter the password again to change the %s', async (_label, change) => {
    const data = { ...server, ...from, ...change }
    await expect(saveSmtpConfig({ data: { ...data, password: MASK } })).rejects.toThrow('password again')
    expect(await storedSmtp()).toMatchObject(server)

    await saveSmtpConfig({ data: { ...data, password: 'new-secret' } })
    expect(await storedSmtp()).toMatchObject(change)
    expect(decryptFor('smtp.password', (await storedSmtp()).passwordEncrypted)).toBe('new-secret')
  })

  it('can change the sender without the password', async () => {
    await saveSmtpConfig({ data: { ...server, ...from, fromName: 'New name', password: MASK } })
    expect((await storedSmtp()).fromName).toBe('New name')
    expect(decryptFor('smtp.password', (await storedSmtp()).passwordEncrypted)).toBe('smtp-secret')
  })

  it('cannot turn encryption off', async () => {
    const data = { ...server, ...from, password: 'x', encryption: 'none' }
    await expect(saveSmtpConfig({ data: data as never })).rejects.toThrow()
  })
})
