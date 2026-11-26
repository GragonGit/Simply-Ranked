/**
 * Whether a file fits an `accept` list such as `.txt,.csv,text/plain` or `image/*`,
 * following the same rules as `<input type="file" accept>`. An empty list accepts everything.
 */
export function matchesAccept(file: Pick<File, 'name' | 'type'>, accept: string | undefined): boolean {
  const tokens = (accept ?? '').split(',').map(token => token.trim().toLowerCase()).filter(Boolean)
  if (tokens.length === 0) return true

  const name = file.name.toLowerCase()
  const type = file.type.toLowerCase()
  return tokens.some((token) => {
    if (token.startsWith('.')) return name.endsWith(token)
    if (token.endsWith('/*')) return type.startsWith(token.slice(0, -1))
    return type === token
  })
}
