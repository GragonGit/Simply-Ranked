import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it } from 'vitest'
import { de, en } from './messages'
import DefaultLayout from '~/layouts/default.vue'

afterEach(async () => {
  await useNuxtApp().$i18n.setLocale('en')
})

describe('app shell', () => {
  it('links the brand to the start page and offers Home, About and Settings', async () => {
    const wrapper = await mountSuspended(DefaultLayout, { slots: { default: () => 'Page content' } })

    expect(wrapper.find('header a[href="/"]').text()).toBe('Simply Ranked')
    expect(wrapper.find('nav a[href="/"]').text()).toBe(en.pages.home)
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

  it('shows toasts, with the hotkey that jumps to them', async () => {
    const wrapper = await mountSuspended(DefaultLayout, { attachTo: document.body })
    useToast().show({ title: 'Saved' })
    for (let i = 0; i < 5; i++) await new Promise(resolve => setTimeout(resolve, 0))

    expect(document.querySelector('[role="region"]')?.getAttribute('aria-label')).toBe(en.toasts.label.replace('{hotkey}', 'F8'))
    expect(document.querySelector('.ui-toast')?.textContent).toContain('Saved')
    useToast().dismiss()
    wrapper.unmount()
  })

  it('starts with a link that skips to the content', async () => {
    const wrapper = await mountSuspended(DefaultLayout, { attachTo: document.body })
    const first = wrapper.find('a')

    expect(first.text()).toBe(en.app.skip)
    await first.trigger('click')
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
