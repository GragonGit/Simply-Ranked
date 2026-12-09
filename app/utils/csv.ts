// On a tie the earlier one wins: a description with a comma is likelier than a stray semicolon.
const DELIMITERS = [';', '\t', ',']

/**
 * The rows of a CSV file (RFC 4180): quoted fields may hold delimiters, line breaks and "" for a quote.
 * The delimiter is whichever of comma, semicolon or tab the most lines use, because spreadsheet apps in many
 * languages (German among them) save CSV with semicolons.
 */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '')
  const delimiter = detectDelimiter(source)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let index = 0; index < source.length; index++) {
    const char = source[index]
    if (quoted) {
      if (char !== '"') field += char
      else if (source[index + 1] === '"') {
        field += '"'
        index++
      }
      else quoted = false
    }
    else if (char === '"' && field === '') quoted = true
    else if (char === delimiter) {
      row.push(field)
      field = ''
    }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    }
    else field += char
  }
  if (field !== '' || row.length > 0) rows.push([...row, field])
  return rows
}

function detectDelimiter(source: string): string {
  const lines = new Map(DELIMITERS.map(delimiter => [delimiter, 0]))
  let inLine = new Set<string>()
  const endLine = () => {
    inLine.forEach(delimiter => lines.set(delimiter, lines.get(delimiter)! + 1))
    inLine = new Set()
  }
  let quoted = false
  let fieldStart = true
  for (let index = 0; index < source.length; index++) {
    const char = source[index]!
    const lineBreak = char === '\n' || char === '\r'
    if (quoted) {
      if (char !== '"') continue
      if (source[index + 1] === '"') index++
      else quoted = false
    }
    else if (lineBreak) endLine()
    else if (char === '"' && fieldStart) quoted = true
    else if (lines.has(char)) inLine.add(char)
    fieldStart = lineBreak || lines.has(char)
  }
  endLine()
  return DELIMITERS.reduce((best, delimiter) => (lines.get(delimiter)! > lines.get(best)! ? delimiter : best))
}
