import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import { UiProgress } from '#components'

describe('UiProgress', () => {
  it('exposes a named progressbar with its range and value', async () => {
    const wrapper = await mountSuspended(UiProgress, { props: { value: 12, max: 25, label: 'Ranking progress' } })

    expect(wrapper.attributes('role')).toBe('progressbar')
    expect(wrapper.attributes('aria-label')).toBe('Ranking progress')
    expect(wrapper.attributes('aria-valuemin')).toBe('0')
    expect(wrapper.attributes('aria-valuemax')).toBe('25')
    expect(wrapper.attributes('aria-valuenow')).toBe('12')
  })

  it('can be a meter', async () => {
    const wrapper = await mountSuspended(UiProgress, { props: { value: 84, label: 'Ranking strength', role: 'meter' } })

    expect(wrapper.attributes('role')).toBe('meter')
    expect(wrapper.attributes('aria-valuenow')).toBe('84')
  })

  it('uses a value text when given', async () => {
    const wrapper = await mountSuspended(UiProgress, {
      props: { value: 12, max: 25, label: 'Ranking progress', valueText: '12 of about 25 duels' },
    })

    expect(wrapper.attributes('aria-valuetext')).toBe('12 of about 25 duels')
  })

  it('has no value text by default', async () => {
    const wrapper = await mountSuspended(UiProgress, { props: { value: 50, label: 'Progress' } })

    expect(wrapper.attributes('aria-valuetext')).toBeUndefined()
    expect(wrapper.attributes('aria-valuemax')).toBe('100')
  })

  it.each([
    { value: -5, now: '0', width: '0%' },
    { value: 10, now: '10', width: '40%' },
    { value: 40, now: '25', width: '100%' },
  ])('clamps $value into the range', async ({ value, now, width }) => {
    const wrapper = await mountSuspended(UiProgress, { props: { value, max: 25, label: 'Progress' } })

    expect(wrapper.attributes('aria-valuenow')).toBe(now)
    expect(wrapper.find('.ui-progress__fill').attributes('style')).toContain(`width: ${width}`)
  })

  it('shows an empty bar when the maximum is zero', async () => {
    const wrapper = await mountSuspended(UiProgress, { props: { value: 3, max: 0, label: 'Progress' } })

    expect(wrapper.attributes('aria-valuenow')).toBe('0')
    expect(wrapper.find('.ui-progress__fill').attributes('style')).toContain('width: 0%')
  })
})
