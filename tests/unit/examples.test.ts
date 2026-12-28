import { describe, expect, it } from 'vitest'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import { EXAMPLE_IMAGES } from '../../app/utils/examples'
import { imageUrl } from '../../app/utils/images'

describe.each([['en', en], ['de', de]])('example lists in %s', (_, messages) => {
  it('have an image for every item', () => {
    expect(Object.keys(EXAMPLE_IMAGES)).toEqual(Object.keys(messages.examples))
    for (const [example, images] of Object.entries(EXAMPLE_IMAGES)) {
      const { items } = messages.examples[example as keyof typeof EXAMPLE_IMAGES]
      expect(images).toHaveLength(items.split('\n').length)
    }
  })
})

it('uses addresses the app accepts as image URLs', () => {
  for (const url of Object.values(EXAMPLE_IMAGES).flat()) expect(imageUrl(url)).toBe(url)
})
