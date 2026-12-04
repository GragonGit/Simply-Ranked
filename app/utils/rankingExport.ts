// A ranking as text, Markdown or CSV (docs/DESIGN.md §7.3). Unplaced items follow the ranked ones
// without a rank.

export interface RankingRow {
  /** Null for items that aren't placed yet. */
  readonly rank: number | null
  readonly name: string
  readonly description?: string
}

export interface RankingExport {
  readonly title: string
  readonly rows: readonly RankingRow[]
  readonly provisional: boolean
}

/** Words that appear in the exports, in the user's language. */
export interface RankingExportLabels {
  readonly provisional: string
  readonly notPlaced: string
}

export type RankingFormat = 'text' | 'markdown' | 'csv'

const placed = (rows: readonly RankingRow[]) => rows.filter(row => row.rank !== null)
const unplaced = (rows: readonly RankingRow[]) => rows.filter(row => row.rank === null)
const withDescription = (name: string, description?: string) => (description ? `${name}: ${description}` : name)

export function rankingAsText({ title, rows, provisional }: RankingExport, labels: RankingExportLabels): string {
  const lines = [provisional ? `${title} (${labels.provisional})` : title, '']
  lines.push(...placed(rows).map(row => `${row.rank}. ${withDescription(row.name, row.description)}`))
  if (unplaced(rows).length) lines.push('', labels.notPlaced, ...unplaced(rows).map(row => `- ${withDescription(row.name, row.description)}`))
  return `${lines.join('\n')}\n`
}

/** Characters that would otherwise format the text. */
const escapeMarkdown = (text: string) => text.replace(/[\\`*_[\]<>#|~]/g, '\\$&')

export function rankingAsMarkdown({ title, rows, provisional }: RankingExport, labels: RankingExportLabels): string {
  const item = (row: RankingRow) => `**${escapeMarkdown(row.name)}**${row.description ? `: ${escapeMarkdown(row.description)}` : ''}`
  const lines = [`# ${escapeMarkdown(title)}`, '']
  if (provisional) lines.push(`_${escapeMarkdown(labels.provisional)}_`, '')
  lines.push(...placed(rows).map(row => `${row.rank}. ${item(row)}`))
  if (unplaced(rows).length) lines.push('', `## ${escapeMarkdown(labels.notPlaced)}`, '', ...unplaced(rows).map(row => `- ${item(row)}`))
  return `${lines.join('\n')}\n`
}

/** RFC 4180: quoted when it holds a comma, quote or line break, with quotes doubled. */
export function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

export function rankingAsCsv({ rows }: RankingExport): string {
  const lines = [['rank', 'name', 'description'], ...rows.map(row => [row.rank === null ? '' : String(row.rank), row.name, row.description ?? ''])]
  return `${lines.map(fields => fields.map(csvField).join(',')).join('\r\n')}\r\n`
}

export function formatRanking(format: RankingFormat, ranking: RankingExport, labels: RankingExportLabels): string {
  if (format === 'csv') return rankingAsCsv(ranking)
  return format === 'markdown' ? rankingAsMarkdown(ranking, labels) : rankingAsText(ranking, labels)
}

export const RANKING_FILE_TYPES: Record<RankingFormat, { extension: string, type: string }> = {
  text: { extension: 'txt', type: 'text/plain;charset=utf-8' },
  markdown: { extension: 'md', type: 'text/markdown;charset=utf-8' },
  csv: { extension: 'csv', type: 'text/csv;charset=utf-8' },
}
