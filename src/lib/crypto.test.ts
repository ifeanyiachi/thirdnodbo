import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { upsertAdminProvider } from './admin-gift-cards.functions'
import { decryptFor, encrypt, encryptFor } from './crypto'
import { giftCardProviders, platformSettings } from './db/schema'
import { encryptedSecret } from './db/schema/custom-types'
import { getSmtpConfig } from './email'

beforeEach(() => {
  vi.stubEnv('ENCRYPTION_KEY', '0'.repeat(64))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('secrets', () => {
  it('decrypt for their own purpose only', () => {
    const stored = encryptFor('smtp.password', 'hunter2')
    expect(stored).not.toContain('hunter2')
    expect(decryptFor('smtp.password', stored)).toBe('hunter2')
    expect(() => decryptFor('ai.openrouter-key', stored)).toThrow()
    expect(encryptFor('smtp.password', 'hunter2')).not.toBe(stored)
  })

  it('cannot be passed off as the old format, which has no purpose', () => {
    const oldShape = encryptFor('smtp.password', 'hunter2').slice('v2:'.length)
    expect(() => decryptFor('smtp.password', oldShape)).toThrow()
  })

  it('still read when saved in the old format', () => {
    expect(decryptFor('smtp.password', encrypt('old'))).toBe('old')
  })

  // The same value is in the main app's tests. The two apps must agree on the format.
  it('read a value written by the other app', () => {
    expect(decryptFor('smtp.password', 'v2:BwcHBwcHBwcHBwcH:oijuq/0Diqqgh8f8pZoldQ==:EKnMrkhDbFGCwBMzArA=')).toBe('made elsewhere')
  })

  it.each(['v2:', 'v2:a:b', 'v2:::', 'plain text', ''])('refuse %j', (value) => {
    expect(() => decryptFor('smtp.password', value)).toThrow()
  })
})

describe('secret columns', () => {
  const column = encryptedSecret('ai.openrouter-key')('key') as unknown as {
    config: { customTypeParams: { toDriver: (v: string | null) => string | null; fromDriver: (v: unknown) => string | null } }
  }
  const { toDriver, fromDriver } = column.config.customTypeParams

  it('round-trip, and read as null rather than as ciphertext when they cannot be decrypted', () => {
    const report = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(fromDriver(toDriver('sk-1'))).toBe('sk-1')
    expect(toDriver(null)).toBeNull()
    expect(fromDriver(null)).toBeNull()
    expect(fromDriver(encryptFor('smtp.password', 'x'))).toBeNull()
    expect(report).toHaveBeenCalledOnce()
  })
})

describe('saved secrets', () => {
  it('are useless when copied into another setting', async () => {
    await createTables()
    const smtp = { host: 'smtp.example.com', port: 587, username: 'u', fromEmail: 'a@example.com', fromName: '', encryption: 'tls' }
    const save = async (passwordEncrypted: string) => {
      await testDb.delete(platformSettings)
      await testDb.insert(platformSettings).values({ key: 'smtp_config', value: { ...smtp, passwordEncrypted } })
    }
    await save(encryptFor('smtp.password', 'right'))
    expect((await getSmtpConfig())?.password).toBe('right')
    await save(encryptFor('cron.secret', 'stolen'))
    await expect(getSmtpConfig()).rejects.toThrow()
  })

  it('are encrypted once, so a gift card key reads back as it was typed', async () => {
    await signInAs((await createUser({ adminRole: 'super_admin' })).email)
    await upsertAdminProvider({ data: { name: 'Provider', apiKey: 'gift-key' } })
    expect((await testDb.select().from(giftCardProviders))[0].apiKeyEncrypted).toBe('gift-key')
    const raw = await testDb.execute('select api_key_encrypted from gift_card_providers')
    expect(String(raw.rows[0].api_key_encrypted)).toMatch(/^v2:/)
  })
})
