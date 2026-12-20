import { MAX_THUMBNAIL_BYTES } from './storage'

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

async function verifyImageSignature(file: File): Promise<void> {
  if (file.size <= 0) throw new Error('The selected image is empty.')
  if (file.size > MAX_THUMBNAIL_BYTES) throw new Error('Images must be 5 MB or smaller.')

  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const startsWith = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte)
  const isJpeg = startsWith(0xff, 0xd8, 0xff)
  const isPng = startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
  const isWebp = startsWith(0x52, 0x49, 0x46, 0x46) &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  const detectedType = isJpeg ? 'image/jpeg' : isPng ? 'image/png' : isWebp ? 'image/webp' : null

  if (!detectedType || (file.type && file.type !== detectedType)) {
    throw new Error('The image content does not match a supported JPEG, PNG or WebP file.')
  }
}

export type PreparedImage = { blob: Blob; extension: 'webp' | 'jpg' }

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

/**
 * Scales an image down so its longest side is at most `maxEdge`, then encodes it as WebP
 * (JPEG when the browser cannot write WebP) and keeps lowering quality and size until the
 * result fits in `maxBytes`. The thumbnails bucket accepts images up to 5 MB.
 */
export async function prepareImage(
  file: File,
  { maxEdge, maxBytes = 4.5 * 1024 * 1024 }: { maxEdge: number; maxBytes?: number },
): Promise<PreparedImage> {
  await verifyImageSignature(file)

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('This image could not be read. Try a different file.')
  }

  try {
    let edge = Math.min(maxEdge, Math.max(bitmap.width, bitmap.height))
    let quality = 0.85

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const scale = edge / Math.max(bitmap.width, bitmap.height)
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))

      const context = canvas.getContext('2d')
      if (!context) throw new Error('Your browser could not process this image.')
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

      let blob = await encode(canvas, 'image/webp', quality)
      let extension: PreparedImage['extension'] = 'webp'
      if (!blob || blob.type !== 'image/webp') {
        blob = await encode(canvas, 'image/jpeg', quality)
        extension = 'jpg'
      }

      if (blob && blob.size <= maxBytes) return { blob, extension }

      quality = Math.max(0.5, quality - 0.1)
      edge = Math.round(edge * 0.85)
    }
  } finally {
    bitmap.close()
  }

  throw new Error('This image is too large even after shrinking it. Choose a smaller one.')
}
