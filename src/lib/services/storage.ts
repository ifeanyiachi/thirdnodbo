import { PutObjectCommand } from '@aws-sdk/client-s3'
import { getR2Client, getR2Bucket, getR2PublicUrl } from '../r2'

export async function storeInR2(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<string> {
  await getR2Client().send(
    new PutObjectCommand({
      Bucket: getR2Bucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
      ContentDisposition: 'inline',
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  )
  return `${getR2PublicUrl()}/${key}`
}

export async function resizeSquare(
  buffer: Buffer,
  size: number,
): Promise<Buffer> {
  const { default: sharp } = await import('sharp')
  return sharp(buffer)
    .resize({ width: size, height: size, fit: 'cover' })
    .webp({ quality: 90, effort: 4 })
    .toBuffer()
}

export async function optimizeImage(
  buffer: Buffer,
  contentType: string,
): Promise<{ data: Buffer; contentType: string; ext: string }> {
  const { default: sharp } = await import('sharp')
  if (contentType === 'image/gif') {
    // Rebuilt from its frames, which drops anything hidden in the file. Stays animated.
    const data = await sharp(buffer, { animated: true }).resize({ width: 1920, withoutEnlargement: true }).gif().toBuffer()
    return { data, contentType, ext: '.gif' }
  }

  const image = sharp(buffer)
  const metadata = await image.metadata()

  const maxDimension = 3840
  if (metadata.width && metadata.width > maxDimension) {
    image.resize({ width: maxDimension, withoutEnlargement: true })
  }

  const optimized = await image.webp({ quality: 92, effort: 4 }).toBuffer()

  return { data: optimized, contentType: 'image/webp', ext: '.webp' }
}

export function sanitizeFilename(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9.\-_]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 100)
}

export function replaceExtension(filename: string, ext: string): string {
  return filename.replace(/\.[^.]+$/, ext)
}

const MAGIC_BYTES: Record<string, { offset: number; bytes: number[] }[]> = {
  'image/jpeg': [{ offset: 0, bytes: [0xff, 0xd8, 0xff] }],
  'image/png': [{ offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47] }],
  'image/webp': [{ offset: 0, bytes: [0x52, 0x49, 0x46, 0x46] }],
  'image/gif': [
    { offset: 0, bytes: [0x47, 0x49, 0x46, 0x38, 0x37] },
    { offset: 0, bytes: [0x47, 0x49, 0x46, 0x38, 0x39] },
  ],
}

function matchesMagicBytes(header: Uint8Array, mime: string): boolean {
  const signatures = MAGIC_BYTES[mime]
  if (!signatures) return true
  return signatures.some((sig) =>
    sig.bytes.every((b, i) => header[sig.offset + i] === b),
  )
}

export async function validateFile(
  file: File | null,
  allowedTypes: string[],
  maxSizeMB: number,
  typeLabel = 'File',
): Promise<File> {
  if (!file) throw new Error('Missing file')
  if (!allowedTypes.includes(file.type)) {
    throw new Error(`${typeLabel} type not allowed: ${file.type}`)
  }
  if (file.size > maxSizeMB * 1024 * 1024) {
    throw new Error(`File too large (max ${maxSizeMB}MB)`)
  }
  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  if (!matchesMagicBytes(header, file.type)) {
    throw new Error(`${typeLabel} content does not match declared type`)
  }
  return file
}
