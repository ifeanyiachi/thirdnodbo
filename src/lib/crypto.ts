import { randomBytes, createCipheriv, createDecipheriv, createHash } from 'node:crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12
const AUTH_TAG_LENGTH = 16

function getKey(): Buffer {
  const hex = process.env.ENCRYPTION_KEY
  if (!hex || hex.length !== 64) {
    throw new Error('ENCRYPTION_KEY must be a 64-character hex string')
  }
  return Buffer.from(hex, 'hex')
}

export function encrypt(plaintext: string): string {
  const key = getKey()
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH })
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`
}

export function hashIp(ip: string): string {
  return createHash('sha256').update(ip + getKey().toString('hex').slice(0, 16)).digest('hex').slice(0, 32)
}

export function decrypt(ciphertext: string): string {
  const key = getKey()
  const [ivB64, tagB64, dataB64] = ciphertext.split(':')
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error('Invalid ciphertext format')
  }
  const iv = Buffer.from(ivB64, 'base64')
  const authTag = Buffer.from(tagB64, 'base64')
  const data = Buffer.from(dataB64, 'base64')
  const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH })
  decipher.setAuthTag(authTag)
  return decipher.update(data) + decipher.final('utf8')
}

/** What each stored secret is for. Shared by the app and the admin panel: keep both lists the same. */
export type SecretPurpose =
  | 'smtp.password'
  | 'ai.openrouter-key'
  | 'gift-card.provider-key'
  | 'delivery.partner-key'
  | 'cron.cloudflare-token'
  | 'cron.qstash-token'
  | 'cron.secret'
  | 'admin.authenticator'
  | 'gift.claim-password'

const V2 = 'v2:'

/**
 * Encrypts a secret so that it only decrypts for the same purpose. Without this, someone who can
 * write one setting could paste another's ciphertext into it and have the server decrypt it.
 */
export function encryptFor(purpose: SecretPurpose, plaintext: string): string {
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(ALGORITHM, getKey(), iv, { authTagLength: AUTH_TAG_LENGTH })
  cipher.setAAD(Buffer.from(purpose, 'utf8'))
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  return V2 + [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64')).join(':')
}

export function decryptFor(purpose: SecretPurpose, ciphertext: string): string {
  // Secrets saved before purposes existed. Remove once every environment is converted.
  if (!ciphertext.startsWith(V2)) return decrypt(ciphertext)
  const [iv, authTag, data] = ciphertext.slice(V2.length).split(':').map((part) => Buffer.from(part, 'base64'))
  if (!iv?.length || !authTag?.length || !data) throw new Error('Invalid ciphertext format')
  const decipher = createDecipheriv(ALGORITHM, getKey(), iv, { authTagLength: AUTH_TAG_LENGTH })
  decipher.setAAD(Buffer.from(purpose, 'utf8'))
  decipher.setAuthTag(authTag)
  return decipher.update(data) + decipher.final('utf8')
}
