/** Field and list limits (docs/DESIGN.md §15). */
export const LIMITS = {
  listTitle: 80,
  listDescription: 500,
  itemName: 100,
  itemDescription: 200,
  /** Ranking needs at least this many items. */
  minItems: 2,
  /** Above this, creating a list warns about the number of duels. */
  itemsWarning: 50,
  maxItems: 500,
} as const
