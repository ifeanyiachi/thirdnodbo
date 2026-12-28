import { customType } from 'drizzle-orm/pg-core'
import type { SecretPurpose } from '@/lib/crypto'

export const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector'
  },
})

let _cryptoModule: typeof import('@/lib/crypto') | null = null

if (import.meta.env.SSR) {
  const m = await import('@/lib/crypto')
  _cryptoModule = m
}

function getCryptoModule() {
  if (!_cryptoModule) {
    throw new Error('crypto module not loaded — this should only run server-side')
  }
  return _cryptoModule
}

export const encryptedText = customType<{ data: string | null; driverData: string | null }>({
  dataType() {
    return 'text'
  },
  toDriver(value) {
    return value ? getCryptoModule().encrypt(value) : null
  },
  fromDriver(value) {
    if (typeof value !== 'string') return null
    const parts = value.split(':')
    if (parts.length === 3) {
      try { return getCryptoModule().decrypt(value) } catch { return value }
    }
    return value
  },
})

/** A secret that only decrypts for its own purpose. Reads as null if it can't be decrypted. */
export const encryptedSecret = (purpose: SecretPurpose) =>
  customType<{ data: string | null; driverData: string | null }>({
    dataType() {
      return 'text'
    },
    toDriver(value) {
      return value ? getCryptoModule().encryptFor(purpose, value) : null
    },
    fromDriver(value) {
      if (typeof value !== 'string') return null
      try {
        return getCryptoModule().decryptFor(purpose, value)
      } catch (error) {
        console.error(`[encryptedSecret] Could not decrypt ${purpose}:`, error instanceof Error ? error.message : error)
        return null
      }
    },
  })
