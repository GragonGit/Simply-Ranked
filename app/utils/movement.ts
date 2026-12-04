import type { ItemId } from '../../engine'

export type Movement = { readonly kind: 'up' | 'down', readonly by: number } | { readonly kind: 'same' | 'new' }

/** How each item moved since the previous ranking: up or down by some places, the same, or new. */
export function movements(previous: readonly ItemId[], current: readonly ItemId[]): Map<ItemId, Movement> {
  const before = new Map(previous.map((id, index) => [id, index]))
  return new Map(current.map((id, index): [ItemId, Movement] => {
    const old = before.get(id)
    if (old === undefined) return [id, { kind: 'new' }]
    if (old === index) return [id, { kind: 'same' }]
    return [id, old > index ? { kind: 'up', by: old - index } : { kind: 'down', by: index - old }]
  }))
}
