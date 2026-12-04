import { mountSuspended } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import App from '~/app.vue'

// Helpers for tests that run the whole app: pages inside the layout, with its dialogs and toasts.

/** Reka dialogs and menus open, move focus and close across a few ticks. */
export async function settle(rounds = 6) {
  for (let round = 0; round < rounds; round++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

let mounted: { unmount: () => void } | null = null

export async function openApp(route: string) {
  closeApp()
  const wrapper = await mountSuspended(App, { route, attachTo: document.body })
  mounted = wrapper
  await settle()
  return wrapper
}

export function closeApp() {
  mounted?.unmount()
  mounted = null
  document.body.innerHTML = ''
}

/** The button, link or menu item with exactly this text. */
export const clickable = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('button, a, [role="menuitem"]')].find(element => element.textContent?.trim() === text)

export async function click(text: string) {
  const element = clickable(text)
  if (!element) throw new Error(`Nothing to click: "${text}"`)
  element.click()
  await settle()
}

/** Opens the menu behind a trigger the way a keyboard user would. */
export async function openMenu(trigger: HTMLElement) {
  trigger.focus()
  trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  await settle()
}

export function resetLists() {
  const lists = useListsStore()
  lists.allLists.forEach(list => lists.deleteList(list.id))
}

/** Answers every duel of a list so that names sort as the ranking: "a" beats "b". */
export function rankByName(listId: string) {
  const lists = useListsStore()
  const name = (id: string) => lists.lists[listId]!.items.find(item => item.id === id)!.name
  for (let duel = lists.nextDuelOf(listId); duel; duel = lists.nextDuelOf(listId)) {
    if (name(duel.a) < name(duel.b)) lists.answer(listId, duel.a, duel.b)
    else lists.answer(listId, duel.b, duel.a)
  }
}

export const itemId = (listId: string, name: string) => useListsStore().lists[listId]!.items.find(item => item.name === name)!.id
