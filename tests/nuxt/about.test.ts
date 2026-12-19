import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { de, en } from './messages'
import AboutPage from '~/pages/about.vue'

afterEach(async () => {
  await useNuxtApp().$i18n.setLocale('en')
})

const advice = (messages: typeof en) => messages.about.backup.advice.replace('{settings}', messages.about.backup.settings)

describe('about page', () => {
  it('covers how it works, privacy, backups, the installed app and the source code', async () => {
    const wrapper = await mountSuspended(AboutPage)

    expect(wrapper.find('h1').text()).toBe(en.pages.about)
    expect(wrapper.findAll('h2').map(heading => heading.text())).toEqual([
      en.about.how.title,
      en.about.data.title,
      en.about.backup.title,
      en.about.app.title,
      en.about.source.title,
    ])
  })

  it('says that the app on iPhone and iPad keeps its own lists, apart from Safari', async () => {
    const wrapper = await mountSuspended(AboutPage)
    expect(wrapper.text()).toContain(en.about.app.iphone)

    await useNuxtApp().$i18n.setLocale('de')
    await vi.waitFor(() => expect(wrapper.text()).toContain(de.about.app.iphone))
  })

  it('links to the algorithm, the settings and the repository', async () => {
    const wrapper = await mountSuspended(AboutPage)

    expect(wrapper.find(`a[href="${externalLinks.algorithm}"]`).text()).toBe(en.about.how.details)
    expect(wrapper.find('a[href="/settings"]').text()).toBe(en.about.backup.settings)
    expect(wrapper.find(`a[href="${externalLinks.repo}"]`).text()).toBe(en.about.source.link)
  })

  it('puts the settings link into the backup advice, in both languages', async () => {
    const wrapper = await mountSuspended(AboutPage)
    expect(wrapper.text()).toContain(advice(en))

    await useNuxtApp().$i18n.setLocale('de')
    await vi.waitFor(() => expect(wrapper.text()).toContain(advice(de)))
  })
})
