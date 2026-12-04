import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { en } from './messages'
import { UiFileDrop } from '#components'
import App from '~/app.vue'

async function settle() {
  for (let i = 0; i < 6; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

let wrapper: Awaited<ReturnType<typeof mountSuspended>>

async function openCreatePage() {
  wrapper = await mountSuspended(App, { route: '/lists/new', attachTo: document.body })
  await settle()
}

const lists = () => useListsStore()
const fill = async (selector: string, value: string) => {
  await wrapper.find(selector).setValue(value)
  await settle()
}
const submit = async () => {
  await wrapper.find('form.create').trigger('submit')
  await settle()
}

beforeEach(() => {
  lists().allLists.forEach(list => lists().deleteList(list.id))
})

afterEach(() => {
  wrapper.unmount()
  document.body.innerHTML = ''
})

describe('create list page', () => {
  it('saves nothing without a title or items and says why', async () => {
    await openCreatePage()
    await submit()

    expect(wrapper.text()).toContain(en.create.titleRequired)
    expect(wrapper.text()).toContain(en.create.itemsRequired)
    expect(lists().allLists).toEqual([])
  })

  it('counts the items, estimates the duels and warns about large lists', async () => {
    await openCreatePage()
    await fill('textarea:not([maxlength])', 'Penne\nFusilli | The spiral one\n\nFarfalle')
    expect(wrapper.text()).toContain('3 items · about 3 duels')

    await fill('textarea:not([maxlength])', Array.from({ length: 51 }, (_, index) => `Item ${index}`).join('\n'))
    expect(wrapper.text()).toContain('Large list: about')
  })

  it('blocks duplicates until they are removed', async () => {
    await openCreatePage()
    await fill('input', 'Pasta')
    await fill('textarea:not([maxlength])', 'Penne\npenne\nFusilli')
    await submit()
    expect(wrapper.text()).toContain('Each name can only appear once: Penne.')
    expect(lists().allLists).toEqual([])

    ;[...document.querySelectorAll('button')].find(button => button.textContent?.trim() === en.bulk.removeDuplicates)!.click()
    await settle()
    expect((wrapper.find('textarea:not([maxlength])').element as HTMLTextAreaElement).value).toBe('Penne\nFusilli')
  })

  it('fills the items from a dropped CSV file', async () => {
    await openCreatePage()
    const file = new File(['name,description\nPenne,Tubes\nFusilli,'], 'pasta.csv', { type: 'text/csv' })
    wrapper.findComponent(UiFileDrop).vm.$emit('select', [file])
    await settle()

    expect((wrapper.find('textarea:not([maxlength])').element as HTMLTextAreaElement).value).toBe('Penne | Tubes\nFusilli')
  })

  it('creates the list and opens it', async () => {
    await openCreatePage()
    await fill('input', '  Pasta  ')
    await fill('textarea[maxlength]', 'Shapes I like')
    await fill('textarea:not([maxlength])', 'Penne\nFusilli | The spiral one')
    await submit()

    const [list] = lists().allLists
    expect(list).toMatchObject({ title: 'Pasta', description: 'Shapes I like' })
    expect(list!.items.map(item => [item.name, item.description])).toEqual([['Penne', undefined], ['Fusilli', 'The spiral one']])
    await vi.waitFor(() => expect(useRouter().currentRoute.value.path).toBe(`/lists/${list!.id}`))
  })
})
