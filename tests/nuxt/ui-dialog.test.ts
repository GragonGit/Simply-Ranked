import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { UiButton, UiConfirmDialog, UiDialog } from '#components'

// Reka moves focus and unmounts across a few ticks.
async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

function pressEscape() {
  const target = document.activeElement ?? document.body
  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
}

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]')

// Components mounted by a test, unmounted after it so they stop reacting to shared state.
const mounted: { unmount: () => void }[] = []

async function mount(...args: Parameters<typeof mountSuspended>) {
  const wrapper = await mountSuspended(...args)
  mounted.push(wrapper)
  return wrapper
}

afterEach(async () => {
  // The confirm queue is shared app state, so questions a test left open would leak into the next test.
  const { queue, answer } = useConfirmQueue()
  while (queue.value.length > 0) answer(false)
  await settle()
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe('UiDialog', () => {
  function mountWithTrigger(props: Record<string, unknown> = {}) {
    return mount(defineComponent({
      setup: () => () => h(UiDialog, { title: 'Edit list', description: 'Change the title', closeLabel: 'Close', ...props }, {
        trigger: () => h(UiButton, { class: 'trigger' }, () => 'Edit'),
        default: () => h('input', { class: 'field' }),
      }),
    }), { attachTo: document.body })
  }

  it('opens from its trigger as a named, described dialog', async () => {
    await mountWithTrigger()
    document.querySelector<HTMLElement>('.trigger')!.click()
    await settle()

    const element = dialog()!
    const titleId = element.getAttribute('aria-labelledby')!
    const descriptionId = element.getAttribute('aria-describedby')!

    expect(element).not.toBeNull()
    expect(document.getElementById(titleId)?.textContent?.trim()).toBe('Edit list')
    expect(document.getElementById(descriptionId)?.textContent?.trim()).toBe('Change the title')
  })

  it('points to no description without one', async () => {
    await mountWithTrigger({ description: undefined })
    document.querySelector<HTMLElement>('.trigger')!.click()
    await settle()

    expect(dialog()!.hasAttribute('aria-describedby')).toBe(false)
  })

  it('moves focus into the dialog', async () => {
    await mountWithTrigger()
    document.querySelector<HTMLElement>('.trigger')!.click()
    await settle()

    expect(dialog()!.contains(document.activeElement)).toBe(true)
  })

  it('closes on Esc and returns focus to the trigger', async () => {
    await mountWithTrigger()
    const trigger = document.querySelector<HTMLElement>('.trigger')!
    trigger.focus()
    trigger.click()
    await settle()

    pressEscape()
    await settle()

    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('closes with its close button', async () => {
    await mountWithTrigger()
    document.querySelector<HTMLElement>('.trigger')!.click()
    await settle()

    document.querySelector<HTMLElement>('[aria-label="Close"]')!.click()
    await settle()

    expect(dialog()).toBeNull()
  })

  it('returns focus to where it was when opened from code', async () => {
    const open = ref(false)
    await mount(defineComponent({
      setup: () => () => [
        h('button', { class: 'opener', onClick: () => (open.value = true) }, 'Open'),
        h(UiDialog, { 'title': 'From code', 'open': open.value, 'onUpdate:open': (value: boolean) => (open.value = value) }, {
          default: () => h('button', 'Inside'),
        }),
      ],
    }), { attachTo: document.body })

    const opener = document.querySelector<HTMLElement>('.opener')!
    opener.focus()
    opener.click()
    await settle()
    expect(dialog()?.contains(document.activeElement)).toBe(true)

    pressEscape()
    await settle()

    expect(open.value).toBe(false)
    expect(document.activeElement).toBe(opener)
  })

  it('closes on a click outside by default', async () => {
    await mountWithTrigger()
    document.querySelector<HTMLElement>('.trigger')!.click()
    await settle()

    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await settle()

    expect(dialog()).toBeNull()
  })

  it('can ignore clicks on the backdrop', async () => {
    await mountWithTrigger({ closeOnOutsideClick: false })
    document.querySelector<HTMLElement>('.trigger')!.click()
    await settle()

    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await settle()

    expect(dialog()).not.toBeNull()
  })
})

describe('UiConfirmDialog', () => {
  async function ask(options: Partial<ConfirmOptions> = {}) {
    let confirm!: ReturnType<typeof useConfirm>
    await mount(defineComponent({
      setup() {
        confirm = useConfirm()
        return () => h(UiConfirmDialog)
      },
    }), { attachTo: document.body })

    const answer = confirm({ title: 'Delete list?', confirmLabel: 'Delete', cancelLabel: 'Keep', tone: 'danger', ...options })
    await settle()
    return { answer, confirm }
  }

  const button = (text: string) => [...document.querySelectorAll<HTMLElement>('button')].find(b => b.textContent?.trim() === text)!

  it('shows the question as an alert dialog with the cancel button focused', async () => {
    await ask()

    expect(dialog()?.getAttribute('role')).toBe('alertdialog')
    expect(dialog()?.textContent).toContain('Delete list?')
    expect(document.activeElement).toBe(button('Keep'))
  })

  it('shows above other dialogs, since it can be asked from inside one', async () => {
    await ask()

    expect(dialog()?.classList).toContain('ui-dialog--stacked')
    expect(document.querySelector('.ui-dialog-overlay')?.classList).toContain('ui-dialog-overlay--stacked')
  })

  it('resolves true when confirmed', async () => {
    const { answer } = await ask()

    button('Delete').click()

    await expect(answer).resolves.toBe(true)
  })

  it('resolves false when cancelled', async () => {
    const { answer } = await ask()

    button('Keep').click()

    await expect(answer).resolves.toBe(false)
  })

  it('resolves false on Esc', async () => {
    const { answer } = await ask()

    pressEscape()

    await expect(answer).resolves.toBe(false)
  })

  it('returns focus where the question says, for when the button that asked is gone', async () => {
    await mount(defineComponent({ setup: () => () => h('button', { class: 'elsewhere' }, 'Elsewhere') }), { attachTo: document.body })
    const elsewhere = document.querySelector<HTMLElement>('.elsewhere')!
    await ask({ returnFocus: () => elsewhere })

    button('Delete').click()
    await settle()

    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(elsewhere)
  })

  it('asks queued questions one after another', async () => {
    const { answer: first, confirm } = await ask({ title: 'First?' })
    const second = confirm({ title: 'Second?', confirmLabel: 'Yes', cancelLabel: 'No' })

    button('Delete').click()
    await settle()

    await expect(first).resolves.toBe(true)
    expect(dialog()?.textContent).toContain('Second?')

    button('No').click()

    await expect(second).resolves.toBe(false)
  })
})
