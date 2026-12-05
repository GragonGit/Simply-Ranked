/** Uploads above this are refused (docs/DESIGN.md §15). */
export const MAX_IMAGE_INPUT_BYTES = 20 * 1024 * 1024
/** The longest side of a stored image, in pixels. */
export const MAX_IMAGE_SIDE = 512
const QUALITY = 0.82

export class ImageError extends Error {
  constructor(readonly reason: 'too-large' | 'unreadable') {
    super(reason === 'too-large' ? 'The image is larger than 20 MB' : 'The browser can\'t read this image')
    this.name = 'ImageError'
  }
}

export interface ProcessedImage {
  readonly blob: Blob
  readonly width: number
  readonly height: number
}

/**
 * Turns an upload into what gets stored (docs/DESIGN.md §6): at most 512 px on its longest side, as
 * WebP. Browsers that can't encode WebP (Safari) get JPEG, or PNG if the image has transparency.
 * GIFs keep their first frame. Throws an ImageError for files that are too large or can't be read.
 */
export async function processImage(file: Blob): Promise<ProcessedImage> {
  if (file.size > MAX_IMAGE_INPUT_BYTES) throw new ImageError('too-large')

  let bitmap: ImageBitmap
  try {
    // Phones often save photos sideways and note the turn in the EXIF data.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  }
  catch {
    throw new ImageError('unreadable')
  }

  try {
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')!
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, width, height)

    // A browser that can't encode WebP returns a PNG instead, which is the right fallback for
    // transparent images. Opaque ones are much smaller as JPEG.
    const encoded = await canvas.convertToBlob({ type: 'image/webp', quality: QUALITY })
    const blob = encoded.type === 'image/webp' || hasTransparency(context, width, height)
      ? encoded
      : await canvas.convertToBlob({ type: 'image/jpeg', quality: QUALITY })
    return { blob, width, height }
  }
  finally {
    bitmap.close()
  }
}

function hasTransparency(context: OffscreenCanvasRenderingContext2D, width: number, height: number): boolean {
  const { data } = context.getImageData(0, 0, width, height)
  for (let alpha = 3; alpha < data.length; alpha += 4) {
    if (data[alpha]! < 255) return true
  }
  return false
}
