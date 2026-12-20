export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export type PreparedImage = { blob: Blob; extension: 'webp' | 'jpg' }

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

/**
 * Scales an image down so its longest side is at most `maxEdge`, then encodes it as WebP
 * (JPEG when the browser cannot write WebP) and keeps lowering quality and size until the
 * result fits in `maxBytes`. The thumbnails bucket accepts images up to 1 MB.
 */
export async function prepareImage(
  file: File,
  { maxEdge, maxBytes = 900 * 1024 }: { maxEdge: number; maxBytes?: number },
): Promise<PreparedImage> {
  if (!IMAGE_TYPES.includes(file.type)) {
    throw new Error('Choose a JPEG, PNG or WebP image.')
  }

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
