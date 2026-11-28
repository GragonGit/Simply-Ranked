import { describe, expect, it } from 'vitest'
import { pickLocale } from '../../app/utils/locale'

const available = ['en', 'de'] as const

describe('pickLocale', () => {
  it('prefers the saved choice over the browser', () => {
    expect(pickLocale('de', ['en-US', 'en'], available, 'en')).toBe('de')
  })

  it('ignores a saved choice that is not available', () => {
    expect(pickLocale('fr', ['de-DE'], available, 'en')).toBe('de')
    expect(pickLocale(42, ['de-DE'], available, 'en')).toBe('de')
  })

  it('takes the first browser language it has, with or without a region', () => {
    expect(pickLocale(undefined, ['fr-FR', 'de-AT', 'en'], available, 'en')).toBe('de')
    expect(pickLocale(undefined, ['de'], available, 'en')).toBe('de')
  })

  it('matches a regional language exactly when that is what is available', () => {
    expect(pickLocale(undefined, ['pt-BR'], ['en', 'pt-BR'], 'en')).toBe('pt-BR')
  })

  it('falls back when nothing matches', () => {
    expect(pickLocale(undefined, ['fr', 'it-IT'], available, 'en')).toBe('en')
    expect(pickLocale(undefined, [], available, 'en')).toBe('en')
  })
})
