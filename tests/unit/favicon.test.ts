import { describe, expect, it } from 'vitest'
import { faviconDataUri, readFaviconColors } from '../../modules/favicon'

const svgOf = (uri: string) => decodeURIComponent(uri.replace(/^data:image\/svg\+xml,/, ''))

describe('favicon', () => {
  it('takes a color per theme from the tokens', async () => {
    const { light, dark } = await readFaviconColors()

    expect(light).toMatch(/^#[0-9a-f]{3,8}$/i)
    expect(dark).toMatch(/^#[0-9a-f]{3,8}$/i)
  })

  it('is the trophy as an SVG that follows the system theme', () => {
    const uri = faviconDataUri({ light: '#111111', dark: '#eeeeee' })
    const svg = svgOf(uri)

    expect(uri).toMatch(/^data:image\/svg\+xml,/)
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 24 24">/)
    expect(svg).toContain('g{stroke:#111111}')
    expect(svg).toContain('@media(prefers-color-scheme:dark){g{stroke:#eeeeee}}')
    expect(svg).toContain('<path d="M6 9a6 6 0 0 0 12 0')
  })
})
