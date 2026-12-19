import { parseCsv } from './csv'
import { imageUrl } from './images'
import { LIMITS } from './limits'

/** One item of the "one per line" input (docs/DESIGN.md §3.3), with its line number counted from 1. */
export interface ParsedItem {
  name: string
  description?: string
  /** The image link as written. `checkItems` says whether it's a web address. */
  image?: string
  line: number
}

export type ItemProblem
  = | { kind: 'no-name', line: number }
    | { kind: 'name-too-long', line: number }
    | { kind: 'description-too-long', line: number }
    | { kind: 'bad-image', line: number }

export interface ItemCheck {
  problems: ItemProblem[]
  /** Names used more than once, among the items or with an existing name, as first written. */
  duplicates: string[]
  /** More items than a list may hold, counting the existing ones. */
  tooMany: boolean
}

/** Names are unique per list regardless of case (docs/DESIGN.md §15). */
export const nameKey = (name: string) => name.trim().normalize('NFC').toLowerCase()

const lines = (text: string) => text.split(/\r\n|\r|\n/)

/** The second part is always the description, so a link alone goes after an empty one: "Name | | https://…". */
function parseLine(line: string): { name: string, description: string, image: string } {
  const [name = '', description = '', ...image] = line.split('|')
  return { name: name.trim(), description: description.trim(), image: image.join('|').trim() }
}

/** One item per line, with an optional "Name | Description | Image link". Blank lines are skipped. */
export function parseItemText(text: string): ParsedItem[] {
  return lines(text).flatMap((line, index) => {
    const { name, description, image } = parseLine(line)
    if (!name && !description && !image) return []
    return [{ name, ...(description ? { description } : {}), ...(image ? { image } : {}), line: index + 1 }]
  })
}

export function checkItems(items: readonly ParsedItem[], existingNames: readonly string[] = []): ItemCheck {
  const problems: ItemProblem[] = []
  for (const { name, description, image, line } of items) {
    if (!name) problems.push({ kind: 'no-name', line })
    else if (name.length > LIMITS.itemName) problems.push({ kind: 'name-too-long', line })
    if (description && description.length > LIMITS.itemDescription) problems.push({ kind: 'description-too-long', line })
    // As in the item dialog. Whether the image loads shows later, as initials in its place.
    if (image && !imageUrl(image)) problems.push({ kind: 'bad-image', line })
  }

  const seen = new Map(existingNames.map(name => [nameKey(name), name]))
  const duplicates = new Map<string, string>()
  for (const { name } of items) {
    if (!name) continue
    const key = nameKey(name)
    if (seen.has(key)) duplicates.set(key, seen.get(key)!)
    else seen.set(key, name)
  }

  return { problems, duplicates: [...duplicates.values()], tooMany: existingNames.length + items.length > LIMITS.maxItems }
}

/** Drops every line whose name came up before (or already exists), and leaves the other lines as written. */
export function removeDuplicateLines(text: string, existingNames: readonly string[] = []): string {
  const seen = new Set(existingNames.map(nameKey))
  return lines(text).filter((line) => {
    const { name } = parseLine(line)
    if (!name) return true
    const key = nameKey(name)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).join('\n')
}

/** CSV rows as input lines: the first column is the name, the optional second and third the description and image link. */
export function itemTextFromCsv(csv: string): string {
  const flat = (value = '') => value.replace(/\s+/g, ' ').trim()
  return parseCsv(csv)
    .map(([name, description, image]) => [flat(name), flat(description), flat(image)] as const)
    .filter(parts => parts.some(Boolean))
    .map(([name, description, image]) => {
      if (image) return description ? `${name} | ${description} | ${image}` : `${name} | | ${image}`
      return description ? `${name} | ${description}` : name
    })
    .join('\n')
}

/** Plenty for 500 items with descriptions, even in a CSV file with more columns. The message says "1 MB". */
export const MAX_ITEM_FILE_BYTES = 1_000_000

/** The text of a file. Excel on Windows saves CSV in Windows-1252 by default, so that's the fallback for anything that isn't UTF-8. */
export function decodeText(bytes: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  }
  catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}
