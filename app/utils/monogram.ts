/** How many monogram colors the tokens define: monogram-1 to monogram-8 in _tokens.sass. */
export const MONOGRAM_COLORS = 8

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** The first characters of the first two words, e.g. "PT" for "Pizza toppings". Emoji stay whole. */
export function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2)
    .map(word => graphemes.segment(word)[Symbol.iterator]().next().value?.segment ?? '')
    .join('')
    .toLocaleUpperCase()
}

/** 1 to MONOGRAM_COLORS, always the same for the same name, whatever its case (FNV-1a). */
export function monogramColor(name: string): number {
  let hash = 2166136261
  for (const character of name.trim().toLocaleLowerCase()) {
    hash ^= character.codePointAt(0)!
    hash = Math.imul(hash, 16777619)
  }
  return ((hash >>> 0) % MONOGRAM_COLORS) + 1
}
