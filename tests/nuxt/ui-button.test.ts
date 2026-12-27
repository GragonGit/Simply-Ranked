import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import { UiButton, UiIconButton } from '#components'

describe('UiButton', () => {
  it('renders the default slot as its label', async () => {
    const wrapper = await mountSuspended(UiButton, { slots: { default: () => 'Save' } })

    expect(wrapper.text()).toBe('Save')
    expect(wrapper.element.tagName).toBe('BUTTON')
    expect(wrapper.attributes('type')).toBe('button')
  })

  it.each(['primary', 'secondary', 'ghost', 'danger'] as const)('applies the %s variant', async (variant) => {
    const wrapper = await mountSuspended(UiButton, { props: { variant } })

    expect(wrapper.classes()).toContain(`ui-button--${variant}`)
  })

  it.each(['sm', 'md', 'lg'] as const)('applies the %s size', async (size) => {
    const wrapper = await mountSuspended(UiButton, { props: { size } })

    expect(wrapper.classes()).toContain(`ui-button--${size}`)
  })

  it('defaults to the secondary variant in medium size', async () => {
    const wrapper = await mountSuspended(UiButton)

    expect(wrapper.classes()).toEqual(expect.arrayContaining(['ui-button--secondary', 'ui-button--md']))
  })

  it('can collapse to its icon on small screens and keeps the label for screen readers', async () => {
    const wrapper = await mountSuspended(UiButton, {
      props: { icon: 'lucide:info', iconOnlyBelow: 'sm' },
      slots: { default: () => 'About' },
    })

    expect(wrapper.classes()).toContain('ui-button--icon-only-below-sm')
    expect(wrapper.classes()).not.toContain('ui-button--icon-only')
    expect(wrapper.find('.ui-button__label').text()).toBe('About')
  })

  it('stays as it is with iconOnlyBelow but no icon', async () => {
    const wrapper = await mountSuspended(UiButton, {
      props: { iconOnlyBelow: 'sm' },
      slots: { default: () => 'About' },
    })

    expect(wrapper.classes().some(name => name.startsWith('ui-button--icon-only'))).toBe(false)
  })

  it('emits clicks while enabled', async () => {
    const onClick = vi.fn()
    const wrapper = await mountSuspended(UiButton, { attrs: { onClick } })

    await wrapper.trigger('click')

    expect(onClick).toHaveBeenCalledOnce()
  })

  it('blocks clicks while disabled', async () => {
    const onClick = vi.fn()
    const wrapper = await mountSuspended(UiButton, { props: { disabled: true }, attrs: { onClick } })

    await wrapper.trigger('click')

    expect(wrapper.attributes('disabled')).toBeDefined()
    expect(onClick).not.toHaveBeenCalled()
  })

  it('shows a spinner and reports busy while loading', async () => {
    const wrapper = await mountSuspended(UiButton, {
      props: { loading: true, icon: 'lucide:trophy' },
      slots: { default: () => 'Save' },
    })

    expect(wrapper.attributes('aria-busy')).toBe('true')
    expect(wrapper.attributes('aria-disabled')).toBe('true')
    expect(wrapper.find('.ui-spinner').exists()).toBe(true)
    expect(wrapper.text()).toBe('Save')
  })

  it('blocks clicks while loading but can keep the focus', async () => {
    const onClick = vi.fn()
    const wrapper = await mountSuspended(UiButton, { props: { type: 'submit' }, attrs: { onClick } })
    await wrapper.setProps({ loading: true })
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    wrapper.element.dispatchEvent(click)

    expect(onClick).not.toHaveBeenCalled()
    // So it doesn't submit a form either.
    expect(click.defaultPrevented).toBe(true)
    expect(wrapper.attributes('disabled')).toBeUndefined()

    await wrapper.setProps({ loading: false })
    await wrapper.trigger('click')
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('renders a link when given a target', async () => {
    const wrapper = await mountSuspended(UiButton, {
      props: { to: '/' },
      slots: { default: () => 'Home' },
    })

    expect(wrapper.element.tagName).toBe('A')
    expect(wrapper.attributes('href')).toBe('/')
    expect(wrapper.attributes('type')).toBeUndefined()
  })

  it('stays a disabled button when a link target is disabled', async () => {
    const wrapper = await mountSuspended(UiButton, { props: { to: '/', disabled: true } })

    expect(wrapper.element.tagName).toBe('BUTTON')
    expect(wrapper.attributes('disabled')).toBeDefined()
  })

  it('renders icons before and after the label', async () => {
    const wrapper = await mountSuspended(UiButton, {
      props: { icon: 'lucide:trophy', trailingIcon: 'lucide:arrow-right' },
      slots: { default: () => 'Go' },
    })

    const children = Array.from((wrapper.element as HTMLElement).children)
    expect(children).toHaveLength(3)
    expect(children[0]?.classList.contains('ui-icon')).toBe(true)
    expect(children[1]?.textContent).toBe('Go')
    expect(children[2]?.classList.contains('ui-icon')).toBe(true)
  })
})

describe('UiIconButton', () => {
  it('takes its accessible name from the label', async () => {
    const wrapper = await mountSuspended(UiIconButton, { props: { icon: 'lucide:x', label: 'Close' } })
    // With its tooltip, the component renders the button plus the tooltip's portal.
    const button = wrapper.find('button')

    expect(button.attributes('aria-label')).toBe('Close')
    expect(button.text()).toBe('')
  })

  it('hides its icon from screen readers', async () => {
    const wrapper = await mountSuspended(UiIconButton, { props: { icon: 'lucide:x', label: 'Close' } })

    expect(wrapper.find('.ui-icon').attributes('aria-hidden')).toBe('true')
  })
})
