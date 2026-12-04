import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it } from 'vitest'
import { de, en } from './messages'
import DefaultLayout from '~/layouts/default.vue'

afterEach(async () => {
  await useNuxtApp().$i18n.setLocale('en')
})

describe('app shell', () => {
  it('links the brand to the start page and offers About and Settings', async () => {
    const wrapper = await mountSuspended(DefaultLayout, { slots: { default: () => 'Page content' } })

    expect(wrapper.find('header a[href="/"]').text()).toBe('Simply Ranked')
    expect(wrapper.find('nav a[href="/about"]').text()).toBe(en.pages.about)
    expect(wrapper.find('nav a[href="/settings"]').text()).toBe(en.pages.settings)
    expect(wrapper.find('main').text()).toBe('Page content')
  })

  it('links the version to the changelog, plus GitHub and the legal notice', async () => {
    const footer = (await mountSuspended(DefaultLayout)).find('footer')

    expect(footer.find(`a[href="${externalLinks.changelog}"]`).text()).toBe(`v${useRuntimeConfig().public.version}`)
    expect(footer.find(`a[href="${externalLinks.repo}"]`).text()).toBe('GitHub')
    expect(footer.find(`a[href="${externalLinks.legal}"]`).text()).toBe(en.footer.legal)
    expect(footer.find(`a[href="${externalLinks.repo}"]`).attributes('rel')).toBe('noopener noreferrer')
  })

  it('starts with a link that skips to the page content', async () => {
    const wrapper = await mountSuspended(DefaultLayout, { attachTo: document.body, slots: { default: () => 'Page content' } })
    const skip = wrapper.find('a')

    expect(skip.text()).toBe(en.app.skipToContent)
    await skip.trigger('click')
    expect(document.activeElement).toBe(wrapper.find('main').element)
    wrapper.unmount()
  })

  it('is translated', async () => {
    await useNuxtApp().$i18n.setLocale('de')
    const wrapper = await mountSuspended(DefaultLayout)

    expect(wrapper.find('nav').text()).toContain(de.pages.settings)
    expect(wrapper.find('footer').text()).toContain(de.footer.legal)
  })
})
