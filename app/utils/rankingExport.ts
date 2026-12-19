// The ranking as text, Markdown or CSV, to copy or download (docs/DESIGN.md §7.3).

export interface ExportedItem {
  name: string
  description?: string
}

export interface RankingSummary {
  /** The list's title, marked provisional while the list is in progress. */
  title: string
  /** Best first. */
  placed: readonly ExportedItem[]
  /** Not placed yet, as the list page orders them. None once the list is ranked. */
  unplaced: readonly ExportedItem[]
  /** "Not yet placed", in the language of the app. */
  unplacedHeading: string
}

/** "1. Margherita — Tomato and basil", the items not placed yet below with "- ". */
export function rankingText(ranking: RankingSummary): string {
  return lines(ranking, {
    title: flat,
    unplacedHeading: heading => `${heading}:`,
    item: line(flat),
  })
}

/** A numbered list below the title as a heading, with Markdown's special characters escaped. */
export function rankingMarkdown(ranking: RankingSummary): string {
  return lines(ranking, {
    title: title => `# ${markdown(title)}`,
    unplacedHeading: heading => `## ${markdown(heading)}\n`,
    item: line(markdown),
  })
}

/** `rank,name,description` (RFC 4180), the items not placed yet last with no rank. */
export function rankingCsv({ placed, unplaced }: RankingSummary): string {
  const rows = [
    ['rank', 'name', 'description'],
    ...placed.map((item, index) => [String(index + 1), item.name, item.description ?? '']),
    ...unplaced.map(item => ['', item.name, item.description ?? '']),
  ]
  // The byte order mark tells Excel the file is UTF-8.
  return `\uFEFF${rows.map(row => row.map(csvField).join(',')).join('\r\n')}\r\n`
}

interface Style {
  title: (title: string) => string
  unplacedHeading: (heading: string) => string
  item: (item: ExportedItem) => string
}

function lines({ title, placed, unplaced, unplacedHeading }: RankingSummary, style: Style): string {
  const parts = [style.title(title), placed.map((item, index) => `${index + 1}. ${style.item(item)}`).join('\n')]
  if (unplaced.length > 0) parts.push(`${style.unplacedHeading(unplacedHeading)}\n${unplaced.map(item => `- ${style.item(item)}`).join('\n')}`)
  return `${parts.join('\n\n')}\n`
}

const line = (escape: (text: string) => string) => ({ name, description }: ExportedItem) =>
  (description ? `${escape(name)} — ${escape(description)}` : escape(name))

/** One line, however the text was written. */
const flat = (text: string) => text.replace(/\s+/g, ' ').trim()

/** Literal text, also where Markdown would see emphasis, links, HTML or a heading's closing #. */
const markdown = (text: string) => flat(text).replace(/[\\`*_[\]<>#~&|]/g, '\\$&')

const csvField = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value)
