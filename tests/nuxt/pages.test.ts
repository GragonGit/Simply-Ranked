import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { en } from './messages'
import App from '~/app.vue'

let unmount = () => {}

afterEach(() => unmount())

async function open(route: string) {
  const wrapper = await mountSuspended(App, { route })
  unmount = () => wrapper.unmount()
  return wrapper
}

// Every route from docs/DESIGN.md §3.1, plus addresses that match none.
const pages: [route: string, title: string][] = [
  ['/lists/new', en.pages.newList],
  // No list has this id.
  ['/lists/abc123', en.listPage.notFound.title],
  ['/lists/abc123/duel', en.listPage.notFound.title],
  ['/lists/abc123/history', en.listPage.notFound.title],
  ['/lists/abc123/images', en.listPage.notFound.title],
  ['/settings', en.pages.settings],
  ['/about', en.pages.about],
  ['/lists', en.notFound.title],
  ['/no/such/page', en.notFound.title],
]

describe('pages', () => {
  it.each(pages)('%s shows "%s" inside the shell and as the tab title', async (route, title) => {
    const wrapper = await open(route)

    expect(wrapper.find('header').exists()).toBe(true)
    expect(wrapper.find('main h1').text()).toBe(title)
    await vi.waitFor(() => expect(document.title).toBe(`${title} · Simply Ranked`))
  })

  it('focuses the heading of each new page, but not of the first', async () => {
    const wrapper = await mountSuspended(App, { route: '/about', attachTo: document.body })
    unmount = () => wrapper.unmount()
    expect(document.activeElement).toBe(document.body)

    for (const [route, title] of [['/settings', en.pages.settings], ['/', en.home.empty.title]] as const) {
      await useRouter().push(route)
      await vi.waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe(title))
      expect(document.activeElement?.tagName).toBe('H1')
    }
  })

  it('titles the start page with just the app name', async () => {
    const wrapper = await open('/')

    expect(wrapper.find('main h1').text()).toBe(en.home.empty.title)
    await vi.waitFor(() => expect(document.title).toBe('Simply Ranked'))
  })

  it('offers a way home from the not found page', async () => {
    const wrapper = await open('/no/such/page')

    expect(wrapper.find('main a[href="/"]').text()).toBe(en.notFound.home)
  })
})
