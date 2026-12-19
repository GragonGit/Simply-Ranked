import { describe, expect, it } from 'vitest'
import { APPLE_TOUCH_ICON, iconSvg, MANIFEST_ICONS, renderPng, webManifest, type AppIcon } from '../../modules/pwa'
import { readThemeColors } from '../../modules/shared/brand'

const colors = { background: '#7c3aed', foreground: '#ffffff' }

/** Width and height from a PNG's header chunk. */
function pngSize(png: Uint8Array) {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
  return { signature: [...png.subarray(1, 4)].map(byte => String.fromCharCode(byte)).join(''), width: view.getUint32(16), height: view.getUint32(20) }
}

/** The color of one pixel, by rendering the SVG to raw RGBA. */
async function pixel(svg: string, x: number, y: number) {
  const { Resvg } = await import('@resvg/resvg-js')
  const image = new Resvg(svg).render()
  const at = (y * image.width + x) * 4
  return [...image.pixels.subarray(at, at + 4)]
}

describe('web app manifest', () => {
  const manifest = webManifest({ base: '/Simply-Ranked/', name: 'Simply Ranked', description: 'Rank anything.', background: '#0f0d15' })

  it('opens the app on its own, at its start page, within its base path', () => {
    expect(manifest).toMatchObject({
      id: '/Simply-Ranked/',
      name: 'Simply Ranked',
      short_name: 'Simply Ranked',
      description: 'Rank anything.',
      start_url: '/Simply-Ranked/',
      scope: '/Simply-Ranked/',
      display: 'standalone',
      background_color: '#0f0d15',
      theme_color: '#0f0d15',
    })
  })

  it('lists the icons Chrome needs to install it, a maskable one included', () => {
    expect(manifest.icons).toEqual([
      { src: '/Simply-Ranked/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/Simply-Ranked/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/Simply-Ranked/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ])
  })

  it('works at the root too', () => {
    expect(webManifest({ base: '/', name: 'n', description: 'd', background: '#000' })).toMatchObject({ start_url: '/', scope: '/', icons: expect.arrayContaining([expect.objectContaining({ src: '/icons/icon-192.png' })]) })
  })
})

describe('app icons', () => {
  it.each([...MANIFEST_ICONS, APPLE_TOUCH_ICON].map(icon => [icon.file, icon] as const))('renders %s as a PNG of its size', (_, icon) => {
    expect(pngSize(renderPng(iconSvg(colors, icon)))).toEqual({ signature: 'PNG', width: icon.size, height: icon.size })
  })

  it('draws the white trophy on the accent color', async () => {
    const square: AppIcon = { file: 'x.png', size: 240, shape: 'square' }
    const svg = iconSvg(colors, square)

    expect(svg).toContain('<path d="M6 9a6 6 0 0 0 12 0')
    expect(await pixel(svg, 0, 0)).toEqual([0x7c, 0x3a, 0xed, 255])
    // The middle of the trophy's base line.
    expect(await pixel(svg, 120, 180)).toEqual([255, 255, 255, 255])
  })

  it('keeps the trophy inside the maskable safe zone, a centered circle of 80%', async () => {
    const svg = iconSvg({ background: '#000000', foreground: '#ffffff' }, { file: 'x.png', size: 100, shape: 'square' })
    const { Resvg } = await import('@resvg/resvg-js')
    const image = new Resvg(svg).render()
    for (let y = 0; y < 100; y++) {
      for (let x = 0; x < 100; x++) {
        if (image.pixels[(y * 100 + x) * 4]! > 0) expect(Math.hypot(x + 0.5 - 50, y + 0.5 - 50)).toBeLessThan(40)
      }
    }
  })

  it('rounds the corners only where the icon is shown as it is', async () => {
    const rounded = iconSvg(colors, { file: 'x.png', size: 100, shape: 'rounded' })
    const square = iconSvg(colors, { file: 'x.png', size: 100, shape: 'square' })

    expect((await pixel(rounded, 0, 0))[3]).toBe(0)
    expect((await pixel(square, 0, 0))[3]).toBe(255)
    expect(MANIFEST_ICONS.filter(icon => icon.purpose === 'maskable').map(icon => icon.shape)).toEqual(['square'])
    expect(APPLE_TOUCH_ICON.shape).toBe('square')
  })
})

describe('brand colors', () => {
  it('reads both themes from the tokens', async () => {
    const { light, dark } = await readThemeColors(['bg', 'accent', 'on-accent'])

    for (const value of [...Object.values(light), ...Object.values(dark)]) expect(value).toMatch(/^#[0-9a-f]{3,8}$/i)
    expect(light.bg).not.toBe(dark.bg)
  })
})
