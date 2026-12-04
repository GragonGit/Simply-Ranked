import { LIMITS } from './limits'

// Turning typed, pasted or dropped text into items (docs/DESIGN.md §3.3 and §7.2). Imports stay
// relative, so the tests can run in plain Node.

export interface ParsedItem {
  readonly name: string
  readonly description?: string
  /** 1-based line in the text, for messages. */
  readonly line: number
}

/** One item per line, `Name` or `Name | Description`. Empty lines are ignored and whitespace is trimmed. */
export function parseItemLines(text: string): ParsedItem[] {
  return text.split(/\r?\n/).flatMap((raw, index) => {
    const [name = '', ...rest] = raw.split('|')
    const description = rest.join('|').trim()
    return name.trim() ? [{ name: name.trim(), line: index + 1, ...(description && { description }) }] : []
  })
}

/** CSV as in RFC 4180: commas, quoted fields with "" for a quote, line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let index = 0; index < text.length; index++) {
    const char = text[index]!
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"'
        index++
      }
      else if (char === '"') {
        quoted = false
      }
      else {
        field += char
      }
    }
    else if (char === '"') {
      quoted = true
    }
    else if (char === ',') {
      row.push(field)
      field = ''
    }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index++
      rows.push([...row, field])
      row = []
      field = ''
    }
    else {
      field += char
    }
  }
  if (field || row.length > 0) rows.push([...row, field])
  return rows
}

/**
 * A dropped CSV file as item lines: the first column is the name, the second the description. A header
 * row naming a `name` column (like the app's own ranking export) picks the columns by name instead.
 */
export function csvToItemLines(text: string): string {
  const rows = parseCsv(text.replace(/^\uFEFF/, ''))
  const header = rows[0]?.map(cell => cell.trim().toLowerCase()) ?? []
  const named = header.includes('name')
  const nameColumn = named ? header.indexOf('name') : 0
  const descriptionColumn = named ? header.indexOf('description') : 1

  return rows.slice(named ? 1 : 0)
    .map((row) => {
      const name = (row[nameColumn] ?? '').trim()
      const description = descriptionColumn >= 0 ? (row[descriptionColumn] ?? '').trim() : ''
      return description ? `${name} | ${description}` : name
    })
    .filter(Boolean)
    .join('\n')
}

export interface ItemProblems {
  /** Names entered more than once, or already in the list, as typed the first time. */
  readonly duplicates: readonly string[]
  /** Lines whose name or description is too long. */
  readonly tooLong: readonly number[]
  /** More items than a list may have, counting the ones it already has. */
  readonly tooMany: boolean
}

export function findProblems(items: readonly ParsedItem[], existingNames: readonly string[] = []): ItemProblems {
  const seen = new Map(existingNames.map(name => [name.toLocaleLowerCase(), name]))
  const duplicates = new Set<string>()
  for (const { name } of items) {
    const key = name.toLocaleLowerCase()
    if (seen.has(key)) duplicates.add(seen.get(key)!)
    else seen.set(key, name)
  }

  return {
    duplicates: [...duplicates],
    tooLong: items
      .filter(item => item.name.length > LIMITS.itemNameLength || (item.description?.length ?? 0) > LIMITS.itemDescriptionLength)
      .map(item => item.line),
    tooMany: existingNames.length + items.length > LIMITS.maxItems,
  }
}

/** The text without the lines that repeat an earlier name (or one already in the list). */
export function removeDuplicateLines(text: string, existingNames: readonly string[] = []): string {
  const seen = new Set(existingNames.map(name => name.toLocaleLowerCase()))
  const repeated = new Set<number>()
  for (const item of parseItemLines(text)) {
    const key = item.name.toLocaleLowerCase()
    if (seen.has(key)) repeated.add(item.line)
    seen.add(key)
  }
  return text.split(/\r?\n/).filter((_, index) => !repeated.has(index + 1)).join('\n')
}
