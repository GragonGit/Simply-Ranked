import { describe, expect, it, vi } from 'vitest'
import { fitWithin, IMAGE_QUALITY, ImageProcessingError, processImage, type ImageEnvironment } from '../../app/utils/imageProcessing'
import { LIMITS } from '../../app/utils/limits'

/**
 * A browser stand-in. `writes` lists the types it can encode; anything else comes back as PNG, the way
 * Safari answers a request for WebP.
 */
function browser({ width = 2000, height = 1000, transparent = false, writes = ['image/webp', 'image/png', 'image/jpeg'] } = {}) {
  const close = vi.fn()
  const encode = vi.fn(async (type: string, _quality?: number) => new Blob(['pixels'], { type: writes.includes(type) ? type : 'image/png' }))
  const render = vi.fn(() => ({ hasTransparency: () => transparent, encode }))
  const environment: ImageEnvironment = { decode: async () => ({ width, height, close }), render }
  return { environment, close, encode, render }
}

const upload = new Blob(['photo'])

describe('fitWithin', () => {
  it('shrinks the longest side to the limit and keeps the proportions', () => {
    expect(fitWithin(2000, 1000, 512)).toEqual({ width: 512, height: 256 })
    expect(fitWithin(300, 1200, 512)).toEqual({ width: 128, height: 512 })
  })

  it('never enlarges, and keeps at least one pixel', () => {
    expect(fitWithin(100, 50, 512)).toEqual({ width: 100, height: 50 })
    expect(fitWithin(10000, 1, 512)).toEqual({ width: 512, height: 1 })
  })
})

describe('processImage', () => {
  it('stores a WebP of at most 512 px', async () => {
    const { environment, close, render, encode } = browser()
    const image = await processImage(upload, environment)

    expect(image).toMatchObject({ type: 'image/webp', width: 512, height: 256 })
    expect(render).toHaveBeenCalledWith(expect.anything(), 512, 256)
    expect(encode).toHaveBeenCalledWith('image/webp', IMAGE_QUALITY)
    expect(close).toHaveBeenCalled()
  })

  it('falls back to JPEG where WebP can\'t be written (Safari)', async () => {
    const { environment, encode } = browser({ writes: ['image/png', 'image/jpeg'] })

    expect((await processImage(upload, environment)).type).toBe('image/jpeg')
    expect(encode).toHaveBeenLastCalledWith('image/jpeg', IMAGE_QUALITY)
  })

  it('keeps PNG for transparent images where WebP can\'t be written', async () => {
    const { environment } = browser({ writes: ['image/png', 'image/jpeg'], transparent: true })

    expect((await processImage(upload, environment)).type).toBe('image/png')
  })

  it('rejects files over 20 MB without decoding them', async () => {
    const { environment, render } = browser()
    const huge = { size: LIMITS.imageInputBytes + 1 } as Blob

    await expect(processImage(huge, environment)).rejects.toMatchObject({ problem: 'too-large' })
    expect(render).not.toHaveBeenCalled()
  })

  it('rejects what the browser can\'t decode', async () => {
    const environment: ImageEnvironment = { decode: () => Promise.reject(new Error('InvalidStateError')), render: vi.fn() }

    await expect(processImage(upload, environment)).rejects.toMatchObject({ problem: 'unreadable' })
  })

  it('reports a failed encoding and still releases the decoded image', async () => {
    const { environment, close, encode } = browser()
    encode.mockResolvedValue(null as unknown as Blob)

    await expect(processImage(upload, environment)).rejects.toBeInstanceOf(ImageProcessingError)
    expect(close).toHaveBeenCalled()
  })
})
