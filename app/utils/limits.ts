/** Field and size limits (docs/DESIGN.md §15). */
export const LIMITS = {
  titleLength: 80,
  listDescriptionLength: 500,
  itemNameLength: 100,
  itemDescriptionLength: 200,
  /** Ranking starts at this many items. */
  itemsToRank: 2,
  /** Above this many items, creating a list warns about the number of duels. */
  largeList: 50,
  maxItems: 500,
  imageInputBytes: 20 * 1024 * 1024,
  /** Stored images fit into this many pixels on their longest side. */
  imageSize: 512,
} as const
