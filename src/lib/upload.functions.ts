import { createServerFn } from '@tanstack/react-start'
import { requireAdmin } from './admin-session'
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE_MB } from './constants'
import {
  storeInR2,
  optimizeImage,
  sanitizeFilename,
  replaceExtension,
  validateFile,
} from './services/storage'

export { storeInR2, resizeSquare, optimizeImage, sanitizeFilename, replaceExtension } from './services/storage'

const MAX_CONCURRENT_UPLOADS = 3
let activeUploads = 0
const uploadQueue: Array<() => void> = []

function acquireUploadSlot(): Promise<void> {
  if (activeUploads < MAX_CONCURRENT_UPLOADS) {
    activeUploads++
    return Promise.resolve()
  }
  return new Promise((resolve) => uploadQueue.push(resolve))
}

function releaseUploadSlot() {
  const next = uploadQueue.shift()
  if (next) {
    next()
  } else {
    activeUploads--
  }
}

const ALLOWED_FOLDERS = ['products', 'categories', 'swatches', 'fonts', 'textures', 'backgrounds'] as const

export const uploadImage = createServerFn({ method: 'POST' })
  .validator((formData: FormData) => {
    if (!(formData instanceof FormData)) throw new Error('Choose a file to upload')
    return formData
  })
  .handler(async ({ data: formData }) => {
    await requireAdmin('admin')

    const rawFile = formData.get('file') as File | null
    const folder = formData.get('folder') as string | null

    if (!folder || !(ALLOWED_FOLDERS as readonly string[]).includes(folder)) {
      throw new Error('Invalid upload folder')
    }
    const file = await validateFile(rawFile, ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE_MB)

    await acquireUploadSlot()
    try {
      const rawBuffer = Buffer.from(await file.arrayBuffer())
      const { data, contentType, ext } = await optimizeImage(rawBuffer, file.type)

      const baseName = sanitizeFilename(replaceExtension(file.name, ext))
      const key = `${folder}/${crypto.randomUUID()}-${baseName}`
      const publicUrl = await storeInR2(key, data, contentType)

      return { publicUrl }
    } finally {
      releaseUploadSlot()
    }
  })
