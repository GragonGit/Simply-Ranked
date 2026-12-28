import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { de, en } from './messages'
import { estimateDuels } from '#engine'
import NewListPage from '~/pages/lists/new.vue'

const { navigate, showToast } = vi.hoisted(() => ({ navigate: vi.fn(), showToast: vi.fn() }))
mockNuxtImport('navigateTo', () => navigate)
mockNuxtImport('useToast', () => () => ({ show: showToast, dismiss: vi.fn() }))

type Page = Awaited<ReturnType<typeof mountSuspended>>
const mounted: Page[] = []

async function mountPage() {
  const wrapper = await mountSuspended(NewListPage, { attachTo: document.body })
  mounted.push(wrapper)
  return wrapper
}

afterEach(async () => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  const lists = useListsStore()
  for (const { id } of lists.lists) lists.deleteList(id)
  await useNuxtApp().$i18n.setLocale('en')
  navigate.mockClear()
  showToast.mockClear()
})

/** The control a field's label points to. */
const control = (page: Page, label: string) => {
  const element = [...page.element.querySelectorAll('label')].find(candidate => candidate.textContent!.replace(/\*\s*$/, '').trim() === label)!
  return page.find(`#${element.htmlFor}`)
}
const titleInput = (page: Page) => control(page, en.createList.title)
const itemsInput = (page: Page) => control(page, en.itemInput.items)
const fieldOf = (page: Page, label: string) => control(page, label).element.closest('.ui-field')!
const errorOf = (page: Page, label: string) => fieldOf(page, label).querySelector('.ui-field__error')!.textContent!.trim()
const summary = (page: Page) => page.find('.item-text__summary').text()
const lines = (count: number) => Array.from({ length: count }, (_, index) => `Item ${index + 1}`).join('\n')

async function submit(page: Page) {
  await page.find('form').trigger('submit')
  await nextTick()
  await nextTick()
}

async function drop(page: Page, file: File) {
  await page.find('.ui-file-drop').trigger('drop', { dataTransfer: { types: ['Files'], files: [file], dropEffect: 'none' } })
}

describe('new list page: live feedback', () => {
  it('counts the items and estimates the duels', async () => {
    const page = await mountPage()
    expect(page.find('.item-text__summary').exists()).toBe(false)

    await itemsInput(page).setValue('Spring\n\n  Summer | Warm \nAutumn\nWinter\n')
    expect(summary(page)).toBe('4 items · ~5 duels')

    await itemsInput(page).setValue('Spring')
    expect(summary(page)).toBe(`1 item · ${en.itemInput.needMore}`)
  })

  it('warns about the number of duels above 50 items', async () => {
    const page = await mountPage()

    await itemsInput(page).setValue(lines(50))
    expect(summary(page)).toBe(`50 items · ~${estimateDuels(50)} duels`)
    expect(page.find('.item-text__summary--large').exists()).toBe(false)

    await itemsInput(page).setValue(lines(51))
    expect(summary(page)).toBe(`51 items · Large list: about ${estimateDuels(51)} duels`)
    expect(page.find('.item-text__summary--large').exists()).toBe(true)
  })

  it('points out duplicate names and removes them on request', async () => {
    const page = await mountPage()

    await itemsInput(page).setValue('Pizza\nPasta\npizza | again\nRisotto\nPASTA')
    expect(errorOf(page, en.itemInput.items)).toBe('2 names appear more than once')
    expect(itemsInput(page).attributes('aria-invalid')).toBe('true')
    expect(page.findAll('.item-text__names li').map(item => item.text())).toEqual(['Pizza', 'Pasta'])

    await page.findAll('button').find(button => button.text() === en.itemInput.removeDuplicates)!.trigger('click')

    expect((itemsInput(page).element as HTMLTextAreaElement).value).toBe('Pizza\nPasta\nRisotto')
    expect(errorOf(page, en.itemInput.items)).toBe('')
    expect(page.find('.item-text__duplicates').exists()).toBe(false)
    expect(document.activeElement).toBe(page.find('.item-text__summary').element)
  })

  it('points out lines without a name, names that are too long and too many items', async () => {
    const page = await mountPage()

    await itemsInput(page).setValue('Pizza\n | Just a note')
    expect(errorOf(page, en.itemInput.items)).toBe('Line 2 has no name')

    await itemsInput(page).setValue(`Pizza\n${'x'.repeat(101)}`)
    expect(errorOf(page, en.itemInput.items)).toBe('The name in line 2 is longer than 100 characters')

    await itemsInput(page).setValue(`Pizza | ${'x'.repeat(201)}`)
    expect(errorOf(page, en.itemInput.items)).toBe('The description in line 1 is longer than 200 characters')

    await itemsInput(page).setValue('Pizza\nPasta | Long | pasta.jpg')
    expect(errorOf(page, en.itemInput.items)).toBe('The image link in line 2 isn\'t a web address')

    await itemsInput(page).setValue(lines(501))
    expect(errorOf(page, en.itemInput.items)).toBe('Too many items. A list holds up to 500.')
  })

  it('limits the title and description to their lengths', async () => {
    const page = await mountPage()

    expect(titleInput(page).attributes('maxlength')).toBe('80')
    expect(control(page, en.createList.description).attributes('maxlength')).toBe('500')
  })

  it('speaks German', async () => {
    await useNuxtApp().$i18n.setLocale('de')
    const page = await mountPage()

    await control(page, de.itemInput.items).setValue('Apfel\nBirne\napfel')

    expect(page.text()).toContain(de.itemInput.hint.replaceAll('{\'|\'}', '|'))
    expect(page.find('.item-text__summary').text()).toBe('3 Einträge · ~3 Duelle')
    expect(page.text()).toContain('1 Name kommt mehrfach vor')
  })
})

describe('new list page: saving', () => {
  it('creates the list and opens it', async () => {
    const page = await mountPage()

    await titleInput(page).setValue('  Seasons ')
    await control(page, en.createList.description).setValue(' Which one is best? ')
    await itemsInput(page).setValue('Spring\nSummer | Warm\n\nAutumn')
    await submit(page)

    const [list] = useListsStore().lists
    expect(list).toMatchObject({
      title: 'Seasons',
      description: 'Which one is best?',
      items: [{ name: 'Spring' }, { name: 'Summer', description: 'Warm' }, { name: 'Autumn' }],
    })
    expect(list!.items[0]).not.toHaveProperty('description')
    expect(navigate).toHaveBeenCalledWith(`/lists/${list!.id}`)
  })

  it('gives items the images their links point to', async () => {
    const page = await mountPage()

    await titleInput(page).setValue('Pizza')
    await itemsInput(page).setValue('Margherita | Classic | https://example.com/margherita.webp\nFunghi | | HTTPS://example.com/funghi.png\nMarinara')
    await submit(page)

    const [list] = useListsStore().lists
    expect(list!.items).toEqual([
      expect.objectContaining({ name: 'Margherita', description: 'Classic', image: { kind: 'url', url: 'https://example.com/margherita.webp', position: CENTERED } }),
      expect.objectContaining({ name: 'Funghi', image: { kind: 'url', url: 'https://example.com/funghi.png', position: CENTERED } }),
      expect.not.objectContaining({ image: expect.anything() }),
    ])
    expect(list!.items[1]).not.toHaveProperty('description')
  })

  it('saves nothing while an image link isn\'t a web address', async () => {
    const page = await mountPage()
    await titleInput(page).setValue('Pizza')
    await itemsInput(page).setValue('Margherita | | example.com/margherita.webp\nFunghi')

    await submit(page)

    expect(document.activeElement).toBe(itemsInput(page).element)
    expect(useListsStore().lists).toEqual([])
  })

  it('creates the list only once when saved twice in a row', async () => {
    const page = await mountPage()
    await titleInput(page).setValue('Seasons')

    await submit(page)
    await submit(page)

    expect(useListsStore().lists).toHaveLength(1)
    expect(navigate).toHaveBeenCalledTimes(1)
  })

  it('creates a list without a description or items', async () => {
    const page = await mountPage()

    await titleInput(page).setValue('Later')
    await submit(page)

    const [list] = useListsStore().lists
    expect(list).toMatchObject({ title: 'Later', items: [] })
    expect(list).not.toHaveProperty('description')
  })

  it('asks for a title first, and focuses the title', async () => {
    const page = await mountPage()
    await itemsInput(page).setValue('Spring\nSummer')
    expect(errorOf(page, en.createList.title)).toBe('')

    await titleInput(page).setValue('   ')
    await submit(page)

    expect(errorOf(page, en.createList.title)).toBe(en.createList.errors.titleRequired)
    expect(document.activeElement).toBe(titleInput(page).element)
    expect(useListsStore().lists).toEqual([])
    expect(navigate).not.toHaveBeenCalled()
  })

  it('saves nothing while the items have a problem, and focuses them', async () => {
    const page = await mountPage()
    await titleInput(page).setValue('Food')
    await itemsInput(page).setValue('Pizza\npizza')

    await submit(page)

    expect(document.activeElement).toBe(itemsInput(page).element)
    expect(useListsStore().lists).toEqual([])
    expect(navigate).not.toHaveBeenCalled()
  })
})

describe('new list page: files', () => {
  it('adds the lines of a text file below what is there', async () => {
    const page = await mountPage()
    await itemsInput(page).setValue('Pizza\n\n')

    await drop(page, new File(['\nPasta | Long\nRisotto\n'], 'food.txt', { type: 'text/plain' }))

    await vi.waitFor(() => expect((itemsInput(page).element as HTMLTextAreaElement).value).toBe('Pizza\nPasta | Long\nRisotto'))
  })

  it('reads the name and description columns of a CSV file', async () => {
    const page = await mountPage()

    await drop(page, new File(['Apfel;rot, süß\n"Birne";grün\n'], 'obst.csv', { type: 'text/csv' }))

    await vi.waitFor(() => expect((itemsInput(page).element as HTMLTextAreaElement).value).toBe('Apfel | rot, süß\nBirne | grün'))
  })

  it('reads an image link from a CSV file\'s third column', async () => {
    const page = await mountPage()

    await drop(page, new File(['Apfel;;https://example.com/apfel.jpg\nBirne;grün;https://example.com/birne.jpg\n'], 'obst.csv', { type: 'text/csv' }))

    await vi.waitFor(() => expect((itemsInput(page).element as HTMLTextAreaElement).value).toBe('Apfel | | https://example.com/apfel.jpg\nBirne | grün | https://example.com/birne.jpg'))
  })

  it('reads a CSV file that Excel saved in Windows-1252', async () => {
    const page = await mountPage()

    // "Äpfel;süß" in Windows-1252
    await drop(page, new File([new Uint8Array([0xC4, 0x70, 0x66, 0x65, 0x6C, 0x3B, 0x73, 0xFC, 0xDF])], 'obst.csv', { type: 'text/csv' }))

    await vi.waitFor(() => expect((itemsInput(page).element as HTMLTextAreaElement).value).toBe('Äpfel | süß'))
  })

  it('explains why a file was not used', async () => {
    const page = await mountPage()

    await drop(page, new File(['…'], 'cat.png', { type: 'image/png' }))
    expect(showToast).toHaveBeenLastCalledWith({ title: en.itemInput.fileWrongType, tone: 'danger' })

    await drop(page, new File(['x'.repeat(1_000_001)], 'huge.txt', { type: 'text/plain' }))
    expect(showToast).toHaveBeenLastCalledWith({ title: en.itemInput.fileTooLarge, tone: 'danger' })
    expect((itemsInput(page).element as HTMLTextAreaElement).value).toBe('')
  })
})
