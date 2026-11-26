import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import IndexPage from '~/pages/index.vue'

describe('start page', () => {
  it('shows the app name and version', async () => {
    const wrapper = await mountSuspended(IndexPage)

    expect(wrapper.text()).toContain('Simply Ranked')
    expect(wrapper.text()).toContain(`v${useRuntimeConfig().public.version}`)
  })
})
