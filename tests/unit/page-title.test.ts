import { describe, expect, it } from 'vitest'
import { pageTitle } from '../../app/utils/pageTitle'

describe('pageTitle', () => {
  it('adds the app name to a page title', () => {
    expect(pageTitle('Settings')).toBe('Settings · Simply Ranked')
  })

  it('shows just the app name without a page title', () => {
    expect(pageTitle()).toBe('Simply Ranked')
    expect(pageTitle(null)).toBe('Simply Ranked')
    expect(pageTitle('')).toBe('Simply Ranked')
  })

  it('does not repeat the app name, the default title from nuxt.config.ts', () => {
    expect(pageTitle('Simply Ranked')).toBe('Simply Ranked')
  })
})
