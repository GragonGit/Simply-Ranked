import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import { en } from './messages'
import IndexPage from '~/pages/index.vue'

describe('start page', () => {
  it('shows the app name and what it does', async () => {
    const wrapper = await mountSuspended(IndexPage)

    expect(wrapper.find('h1').text()).toBe('Simply Ranked')
    expect(wrapper.text()).toContain(en.placeholder.text)
  })
})
