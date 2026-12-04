/** How many avatar colors the tokens define (`avatar-1` to `avatar-6`). */
export const AVATAR_COLORS = 6

/** The letters shown instead of an image: the first letter, or the first and last word's first letters. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const picked = words.length > 1 ? [words[0]!, words.at(-1)!] : words
  // Array.from splits by code point, so an emoji stays whole.
  return picked.map(word => Array.from(word)[0]).join('').toLocaleUpperCase()
}

/** One of the avatar colors, 1 to AVATAR_COLORS, always the same for the same name. */
export function avatarColor(name: string): number {
  let hash = 0
  for (const char of name.trim().toLocaleLowerCase()) hash = (hash * 31 + char.codePointAt(0)!) | 0
  return (Math.abs(hash) % AVATAR_COLORS) + 1
}
