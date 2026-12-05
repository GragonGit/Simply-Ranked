import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ImageError, MAX_IMAGE_INPUT_BYTES, processImage } from '../../app/utils/images'

// Node has no canvas, so these stand in for the browser's: an OffscreenCanvas that encodes like
// Chromium (WebP) or like Safari (PNG whenever WebP is asked for), and a decoder for given sizes.

let encodesWebp = true
let transparent = false
let canvases: FakeCanvas[] = []

class FakeCanvas {
  readonly context = {
    imageSmoothingQuality: 'low',
    drawImage: vi.fn(),
    getImageData: (_x: number, _y: number, width: number, height: number) => {
      const data = new Uint8ClampedArray(width * height * 4).fill(255)
      if (transparent) data[data.length - 1] = 0
      return { data }
    },
  }

  readonly convertToBlob = vi.fn(async ({ type = 'image/png' }: { type?: string, quality?: number } = {}) =>
    new Blob(['pixels'], { type: type === 'image/webp' && !encodesWebp ? 'image/png' : type }))

  constructor(readonly width: number, readonly height: number) {
    canvases.push(this)
  }

  getContext() {
    return this.context
  }
}

const bitmap = (width: number, height: number) => ({ width, height, close: vi.fn() })
const decode = vi.fn()
const upload = new Blob(['photo'], { type: 'image/jpeg' })

beforeEach(() => {
  encodesWebp = true
  transparent = false
  canvases = []
  decode.mockReset()
  vi.stubGlobal('OffscreenCanvas', FakeCanvas)
  vi.stubGlobal('createImageBitmap', decode)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('processImage', () => {
  it('shrinks the longest side to 512 px and keeps the proportions', async () => {
    const photo = bitmap(4000, 3000)
    decode.mockResolvedValue(photo)

    expect(await processImage(upload)).toMatchObject({ width: 512, height: 384 })
    expect(canvases[0]!.context.drawImage).toHaveBeenCalledWith(photo, 0, 0, 512, 384)
    expect(canvases[0]!.context.imageSmoothingQuality).toBe('high')

    decode.mockResolvedValue(bitmap(1000, 4000))
    expect(await processImage(upload)).toMatchObject({ width: 128, height: 512 })
    decode.mockResolvedValue(bitmap(10_000, 10))
    expect(await processImage(upload)).toMatchObject({ width: 512, height: 1 })
  })

  it('keeps small images at their size', async () => {
    decode.mockResolvedValue(bitmap(300, 200))

    expect(await processImage(upload)).toMatchObject({ width: 300, height: 200 })
  })

  it('stores WebP at quality 0.82', async () => {
    decode.mockResolvedValue(bitmap(800, 600))

    const { blob } = await processImage(upload)

    expect(blob.type).toBe('image/webp')
    expect(canvases[0]!.convertToBlob.mock.calls).toEqual([[{ type: 'image/webp', quality: 0.82 }]])
  })

  it('falls back to JPEG at quality 0.82 where WebP can\'t be encoded (Safari)', async () => {
    encodesWebp = false
    decode.mockResolvedValue(bitmap(800, 600))

    const { blob } = await processImage(upload)

    expect(blob.type).toBe('image/jpeg')
    expect(canvases[0]!.convertToBlob).toHaveBeenLastCalledWith({ type: 'image/jpeg', quality: 0.82 })
  })

  it('falls back to PNG instead when the image has transparency', async () => {
    encodesWebp = false
    transparent = true
    decode.mockResolvedValue(bitmap(800, 600))

    const { blob } = await processImage(upload)

    expect(blob.type).toBe('image/png')
    expect(canvases[0]!.convertToBlob).toHaveBeenCalledTimes(1)
  })

  it('keeps WebP for transparent images where it can be encoded', async () => {
    transparent = true
    decode.mockResolvedValue(bitmap(800, 600))

    expect((await processImage(upload)).blob.type).toBe('image/webp')
  })

  it('turns photos the way their EXIF data says, and frees the decoded image', async () => {
    const photo = bitmap(800, 600)
    decode.mockResolvedValue(photo)

    await processImage(upload)

    expect(decode).toHaveBeenCalledWith(upload, { imageOrientation: 'from-image' })
    expect(photo.close).toHaveBeenCalled()
  })

  it('refuses files over 20 MB without opening them', async () => {
    decode.mockResolvedValue(bitmap(800, 600))
    const huge = { size: MAX_IMAGE_INPUT_BYTES + 1 } as Blob

    await expect(processImage(huge)).rejects.toEqual(new ImageError('too-large'))
    await expect(processImage(huge)).rejects.toMatchObject({ reason: 'too-large' })
    expect(decode).not.toHaveBeenCalled()
    await expect(processImage({ size: MAX_IMAGE_INPUT_BYTES } as Blob)).resolves.toBeDefined()
  })

  it('refuses files the browser can\'t read', async () => {
    decode.mockRejectedValue(new DOMException('Unsupported', 'InvalidStateError'))

    await expect(processImage(upload)).rejects.toMatchObject({ name: 'ImageError', reason: 'unreadable' })
  })
})
