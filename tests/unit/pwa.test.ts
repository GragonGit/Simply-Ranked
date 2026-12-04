import { beforeAll, describe, expect, it } from 'vitest'
import { APP_ICONS, pwaOptions, readBrandColors, renderAppIcon, type BrandColors } from '../../modules/pwa'

let colors: BrandColors
beforeAll(async () => {
  colors = await readBrandColors()
})

const rgb = (hex: string) => [1, 3, 5].map(start => Number.parseInt(hex.slice(start, start + 2), 16))

/** How far the farthest trophy pixel is from the center, as a share of the icon size. */
function trophyReach(icon: (typeof APP_ICONS)[keyof typeof APP_ICONS]) {
  const { pixels, width } = renderAppIcon(icon, colors)
  const background = rgb(colors.background.dark)
  let reach = 0
  for (let index = 0; index < pixels.length; index += 4) {
    const isTrophy = pixels[index + 3] === 255 && background.some((value, channel) => Math.abs(pixels[index + channel]! - value) > 8)
    if (!isTrophy) continue
    const x = (index / 4) % width
    const y = Math.floor(index / 4 / width)
    reach = Math.max(reach, Math.hypot(x + 0.5 - width / 2, y + 0.5 - width / 2) / width)
  }
  return reach
}

describe('app icons', () => {
  it('render as PNGs at their size', () => {
    for (const icon of Object.values(APP_ICONS)) {
      const image = renderAppIcon(icon, colors)

      expect([image.width, image.height]).toEqual([icon.size, icon.size])
      expect(image.asPng().subarray(1, 4).toString()).toBe('PNG')
    }
  })

  it('round the launcher icons and fill the ones the system crops', () => {
    const cornerAlpha = (icon: (typeof APP_ICONS)[keyof typeof APP_ICONS]) => renderAppIcon(icon, colors).pixels[3]

    expect(cornerAlpha(APP_ICONS.large)).toBe(0)
    expect(cornerAlpha(APP_ICONS.maskable)).toBe(255)
    expect(cornerAlpha(APP_ICONS.apple)).toBe(255)
  })

  it('keep the maskable trophy inside the safe zone', () => {
    expect(trophyReach(APP_ICONS.maskable)).toBeGreaterThan(0.2)
    expect(trophyReach(APP_ICONS.maskable)).toBeLessThan(0.4)
  })
})

describe('manifest', () => {
  it('starts and stays under the base path', () => {
    const { manifest } = pwaOptions('/Simply-Ranked/', colors)

    expect(manifest).toMatchObject({ id: '/Simply-Ranked/', start_url: '/Simply-Ranked/', scope: '/Simply-Ranked/', display: 'standalone' })
  })

  it('lists the generated icons, a maskable one included', () => {
    const { manifest } = pwaOptions('/', colors)
    const icons = manifest ? manifest.icons ?? [] : []
    const files: string[] = Object.values(APP_ICONS).map(icon => icon.file)

    expect(icons.every(icon => files.includes(icon.src))).toBe(true)
    expect(icons.some(icon => icon.purpose === 'maskable')).toBe(true)
  })
})
