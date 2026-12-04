import { LIMITS } from './limits'

// Turns an uploaded image into a small stored one (docs/DESIGN.md §6). Imports stay relative, so its
// tests can run in plain Node with a stand-in for the browser.

/** WebP and JPEG quality: small files that still look sharp at the sizes the app shows. */
export const IMAGE_QUALITY = 0.82

export interface ProcessedImage {
  readonly blob: Blob
  readonly type: string
  readonly width: number
  readonly height: number
}

export class ImageProcessingError extends Error {
  override readonly name = 'ImageProcessingError'

  constructor(readonly problem: 'too-large' | 'unreadable' | 'encoding-failed') {
    super(`Image processing failed: ${problem}`)
  }
}

export interface DecodedImage {
  readonly width: number
  readonly height: number
  close: () => void
}

export interface RenderedImage {
  hasTransparency: () => boolean
  /** The browser may hand back another type than asked for, e.g. PNG when it can't write WebP. */
  encode: (type: string, quality?: number) => Promise<Blob | null>
}

/** What processing needs from the browser, so tests can stand in for it. */
export interface ImageEnvironment {
  decode: (file: Blob) => Promise<DecodedImage>
  render: (image: DecodedImage, width: number, height: number) => RenderedImage
}

export const browserImageEnvironment: ImageEnvironment = {
  decode: file => createImageBitmap(file),
  render(image, width, height) {
    const canvas = Object.assign(document.createElement('canvas'), { width, height })
    const context = canvas.getContext('2d')!
    context.drawImage(image as ImageBitmap, 0, 0, width, height)
    return {
      hasTransparency() {
        const { data } = context.getImageData(0, 0, width, height)
        for (let alpha = 3; alpha < data.length; alpha += 4) {
          if (data[alpha]! < 255) return true
        }
        return false
      },
      encode: (type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality)),
    }
  },
}

/** The size that fits within `limit` pixels on the longest side, never enlarged. */
export function fitWithin(width: number, height: number, limit: number) {
  const scale = Math.min(1, limit / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/**
 * Decodes an image (a GIF keeps its first frame), scales it to at most 512 px and encodes it as WebP.
 * Browsers that can't write WebP (Safari) get PNG if the image is transparent, JPEG otherwise.
 */
export async function processImage(file: Blob, environment: ImageEnvironment = browserImageEnvironment): Promise<ProcessedImage> {
  if (file.size > LIMITS.imageInputBytes) throw new ImageProcessingError('too-large')

  let decoded: DecodedImage
  try {
    decoded = await environment.decode(file)
  }
  catch {
    throw new ImageProcessingError('unreadable')
  }

  try {
    const { width, height } = fitWithin(decoded.width, decoded.height, LIMITS.imageSize)
    const rendered = environment.render(decoded, width, height)

    let blob = await rendered.encode('image/webp', IMAGE_QUALITY)
    if (blob?.type !== 'image/webp') {
      blob = rendered.hasTransparency()
        ? await rendered.encode('image/png')
        : await rendered.encode('image/jpeg', IMAGE_QUALITY)
    }
    if (!blob) throw new ImageProcessingError('encoding-failed')
    return { blob, type: blob.type, width, height }
  }
  finally {
    decoded.close()
  }
}
