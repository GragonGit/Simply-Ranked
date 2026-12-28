import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import { UiFileDrop, UiSegmentedControl } from '#components'

const text = new File(['Penne\nFusilli'], 'pasta.txt', { type: 'text/plain' })
const csv = new File(['Penne,Tube'], 'pasta.csv', { type: 'text/csv' })
const image = new File(['…'], 'cat.png', { type: 'image/png' })

function dropEvent(files: File[]) {
  return { dataTransfer: { types: ['Files'], files, dropEffect: 'none' } }
}

function mountDrop(props: Record<string, unknown> = {}) {
  return mountSuspended(UiFileDrop, { props: { label: 'Drop a file', accept: '.txt,.csv', ...props } })
}

describe('UiFileDrop', () => {
  it('names the file input with its label and hint', async () => {
    const wrapper = await mountDrop({ hint: 'One item per line' })
    const input = wrapper.find('input[type="file"]')

    expect(wrapper.element.tagName).toBe('LABEL')
    expect(wrapper.text()).toContain('Drop a file')
    expect(wrapper.text()).toContain('One item per line')
    expect(input.attributes('accept')).toBe('.txt,.csv')
  })

  it('emits a dropped file that matches accept', async () => {
    const wrapper = await mountDrop()

    await wrapper.trigger('drop', dropEvent([text]))

    expect(wrapper.emitted('select')).toEqual([[[text]]])
    expect(wrapper.emitted('reject')).toBeUndefined()
  })

  it('rejects dropped files that do not match accept', async () => {
    const wrapper = await mountDrop()

    await wrapper.trigger('drop', dropEvent([image]))

    expect(wrapper.emitted('select')).toBeUndefined()
    expect(wrapper.emitted('reject')).toEqual([[[image]]])
  })

  it('keeps only the first accepted file unless multiple is set', async () => {
    const single = await mountDrop()
    await single.trigger('drop', dropEvent([text, csv, image]))

    expect(single.emitted('select')).toEqual([[[text]]])
    expect(single.emitted('reject')).toEqual([[[image]]])

    const multiple = await mountDrop({ multiple: true })
    await multiple.trigger('drop', dropEvent([text, csv]))

    expect(multiple.emitted('select')).toEqual([[[text, csv]]])
  })

  it('emits files picked through the file dialog and resets the input', async () => {
    const wrapper = await mountDrop()
    const input = wrapper.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [csv], configurable: true })

    await input.trigger('change')

    expect(wrapper.emitted('select')).toEqual([[[csv]]])
    expect((input.element as HTMLInputElement).value).toBe('')
  })

  it('highlights while a file is dragged over it, including over its children', async () => {
    const wrapper = await mountDrop()

    await wrapper.trigger('dragenter', dropEvent([]))
    await wrapper.find('.ui-file-drop__label').trigger('dragenter', dropEvent([]))
    await wrapper.find('.ui-file-drop__label').trigger('dragleave', dropEvent([]))
    expect(wrapper.classes()).toContain('ui-file-drop--dragging')

    await wrapper.trigger('dragleave', dropEvent([]))
    expect(wrapper.classes()).not.toContain('ui-file-drop--dragging')
  })

  it('ignores drops while disabled', async () => {
    const wrapper = await mountDrop({ disabled: true })

    await wrapper.trigger('dragenter', dropEvent([]))
    await wrapper.trigger('drop', dropEvent([text]))

    expect(wrapper.classes()).not.toContain('ui-file-drop--dragging')
    expect(wrapper.emitted('select')).toBeUndefined()
    expect(wrapper.find('input').attributes('disabled')).toBeDefined()
  })
})

describe('UiSegmentedControl', () => {
  const options = [{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]

  it('groups native radios under a legend and reflects the model', async () => {
    const wrapper = await mountSuspended(UiSegmentedControl, { props: { label: 'Theme', options, modelValue: 'light' } })
    const radios = wrapper.findAll('input[type="radio"]')

    expect(wrapper.find('legend').text()).toBe('Theme')
    expect(radios).toHaveLength(2)
    expect(radios[0]?.attributes('name')).toBe(radios[1]?.attributes('name'))
    expect((radios[1]?.element as HTMLInputElement).checked).toBe(true)
  })

  it('shows a decorative pill only while an option is checked', async () => {
    const checked = await mountSuspended(UiSegmentedControl, { props: { label: 'Theme', options, modelValue: 'light' } })
    expect(checked.find('.ui-segmented__pill').exists()).toBe(true)
    expect(checked.find('.ui-segmented__pill').attributes('aria-hidden')).toBe('true')

    const unchecked = await mountSuspended(UiSegmentedControl, { props: { label: 'Theme', options, modelValue: 'other' as 'dark' } })

    expect(unchecked.find('.ui-segmented__pill').exists()).toBe(false)
  })

  it.each([
    { value: 'dark', edge: true },
    { value: 'light', edge: false },
    { value: 'auto', edge: true },
  ])('uses the soft bounce only toward the first and last option ($value)', async ({ value, edge }) => {
    const three = [...options, { value: 'auto', label: 'System' }]
    const wrapper = await mountSuspended(UiSegmentedControl, { props: { label: 'Theme', options: three, modelValue: value } })

    expect(wrapper.find('.ui-segmented__pill').classes().includes('ui-segmented__pill--edge')).toBe(edge)
  })

  it('updates the model when an option is chosen', async () => {
    const wrapper = await mountSuspended(UiSegmentedControl, { props: { label: 'Theme', options, modelValue: 'light' } })

    await wrapper.findAll('input[type="radio"]')[0]?.setValue(true)

    expect(wrapper.emitted('update:modelValue')).toEqual([['dark']])
  })
})
