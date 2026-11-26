import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { UiField, UiInput, UiTextarea } from '#components'

type FieldProps = { label: string, hint?: string, error?: string, required?: boolean, id?: string }

function mountField(props: FieldProps, control: 'input' | 'textarea' = 'input') {
  return mountSuspended({
    render: () => h(UiField, props, { default: () => h(control === 'input' ? UiInput : UiTextarea) }),
  })
}

describe('UiField', () => {
  it('labels the control', async () => {
    const wrapper = await mountField({ label: 'Title' })
    const label = wrapper.find('label')
    const input = wrapper.find('input')

    expect(label.text()).toBe('Title')
    expect(input.attributes('id')).toBeTruthy()
    expect(label.attributes('for')).toBe(input.attributes('id'))
  })

  it('uses a given id', async () => {
    const wrapper = await mountField({ label: 'Title', id: 'list-title' })

    expect(wrapper.find('input').attributes('id')).toBe('list-title')
    expect(wrapper.find('label').attributes('for')).toBe('list-title')
  })

  it('describes the control with its hint', async () => {
    const wrapper = await mountField({ label: 'Title', hint: 'Shown on the card' })
    const input = wrapper.find('input')
    const hint = wrapper.find('.ui-field__hint')

    expect(input.attributes('aria-describedby')).toBe(hint.attributes('id'))
    expect(input.attributes('aria-invalid')).toBeUndefined()
  })

  it('marks the control invalid and describes it with hint and error', async () => {
    const wrapper = await mountField({ label: 'Title', hint: 'Shown on the card', error: 'Required' })
    const input = wrapper.find('input')
    const hintId = wrapper.find('.ui-field__hint').attributes('id')
    const error = wrapper.find('.ui-field__error')

    expect(input.attributes('aria-invalid')).toBe('true')
    expect(input.attributes('aria-describedby')).toBe(`${hintId} ${error.attributes('id')}`)
    expect(error.text()).toBe('Required')
  })

  it('keeps an empty live region for errors that appear later', async () => {
    const wrapper = await mountField({ label: 'Title' })
    const error = wrapper.find('.ui-field__error')

    expect(error.exists()).toBe(true)
    expect(error.attributes('aria-live')).toBe('polite')
    expect(error.text()).toBe('')
    expect(wrapper.find('input').attributes('aria-describedby')).toBeUndefined()
  })

  it('marks required controls without reading the asterisk', async () => {
    const wrapper = await mountField({ label: 'Title', required: true })

    expect(wrapper.find('input').attributes('required')).toBeDefined()
    expect(wrapper.find('.ui-field__required').attributes('aria-hidden')).toBe('true')
  })

  it('wires up a textarea the same way', async () => {
    const wrapper = await mountField({ label: 'Items', hint: 'One per line', error: 'Too many' }, 'textarea')
    const textarea = wrapper.find('textarea')

    expect(wrapper.find('label').attributes('for')).toBe(textarea.attributes('id'))
    expect(textarea.attributes('aria-invalid')).toBe('true')
    expect(textarea.attributes('aria-describedby')?.split(' ')).toHaveLength(2)
  })

  it('passes the wiring to custom controls through the slot', async () => {
    const wrapper = await mountSuspended({
      render: () => h(UiField, { label: 'Custom', error: 'Nope' }, {
        default: (field: { id: string, describedBy?: string, invalid: boolean }) =>
          h('select', { 'id': field.id, 'aria-describedby': field.describedBy, 'aria-invalid': field.invalid }),
      }),
    })
    const select = wrapper.find('select')

    expect(wrapper.find('label').attributes('for')).toBe(select.attributes('id'))
    expect(select.attributes('aria-invalid')).toBe('true')
  })
})

describe('UiTextarea', () => {
  it('puts class and style on its box and every other attribute on the textarea', async () => {
    const wrapper = await mountSuspended(UiTextarea, {
      attrs: { class: 'items', style: 'margin: 0', placeholder: 'Penne', maxlength: '500' },
    })
    const textarea = wrapper.find('textarea')

    expect(wrapper.classes()).toEqual(expect.arrayContaining(['ui-textarea', 'items']))
    expect(wrapper.attributes('style')).toContain('margin: 0')
    expect(textarea.attributes('placeholder')).toBe('Penne')
    expect(textarea.attributes('maxlength')).toBe('500')
    expect(textarea.classes()).not.toContain('items')
  })
})

describe('UiInput', () => {
  it('updates its v-model', async () => {
    const wrapper = await mountSuspended(UiInput, { props: { 'modelValue': '', 'onUpdate:modelValue': (value: string) => wrapper.setProps({ modelValue: value }) } })

    await wrapper.find('input').setValue('Penne')

    expect(wrapper.props('modelValue')).toBe('Penne')
  })
})
