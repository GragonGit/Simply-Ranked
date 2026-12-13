import { describe, expect, it } from 'vitest'
import { imageUrl } from '../../app/utils/images'

describe('imageUrl', () => {
  it('accepts web addresses, trimmed and normalized', () => {
    expect(imageUrl('  https://example.com/pizza.webp ')).toBe('https://example.com/pizza.webp')
    expect(imageUrl('http://example.com/a b.png')).toBe('http://example.com/a%20b.png')
    expect(imageUrl('HTTPS://Example.com')).toBe('https://example.com/')
  })

  it('refuses everything else', () => {
    for (const text of ['', 'example.com/pizza.webp', 'ftp://example.com/a.png', 'javascript:alert(1)', 'data:image/png;base64,AAAA', 'blob:https://example.com/1']) {
      expect(imageUrl(text), text).toBeNull()
    }
  })
})
