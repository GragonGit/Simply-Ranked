import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import App from '~/app.vue'

describe('app', () => {
  it('shows the app name and version', async () => {
    const wrapper = await mountSuspended(App)

    expect(wrapper.text()).toContain('Simply Ranked')
    expect(wrapper.text()).toContain(`v${useRuntimeConfig().public.version}`)
  })
})
