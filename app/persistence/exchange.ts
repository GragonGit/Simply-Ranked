import { SCHEMA_VERSION, type RankingList } from './schema'

// The JSON file for exporting lists and full backups (docs/DESIGN.md §7.1). Imports stay relative, so its
// tests can run in plain Node.

export const EXCHANGE_APP = 'simply-ranked'

export type ExchangeKind = 'list' | 'backup'

export interface ExchangeFile {
  readonly app: typeof EXCHANGE_APP
  readonly kind: ExchangeKind
  readonly schemaVersion: number
  readonly appVersion: string
  readonly exportedAt: number
  readonly lists: readonly RankingList[]
  /** Uploaded images by key, as data URLs. */
  readonly images: Readonly<Record<string, string>>
}

/** The keys of every uploaded image the lists use, each once. */
export function storedImageKeys(lists: readonly RankingList[]): string[] {
  const keys = lists.flatMap(list => list.items.flatMap(item => (item.image?.kind === 'stored' ? [item.image.key] : [])))
  return [...new Set(keys)]
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  // In chunks: spreading a whole image into one call would exceed the argument limit.
  const chunk = 0x8000
  for (let start = 0; start < bytes.length; start += chunk) binary += String.fromCharCode(...bytes.subarray(start, start + chunk))
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`
}

/** The image in a data URL from an exported file, or null if it isn't a base64 image. */
export function dataUrlToBlob(url: string): Blob | null {
  const match = /^data:(image\/[\w.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/.exec(url)
  if (!match) return null
  try {
    const binary = atob(match[2]!)
    return new Blob([Uint8Array.from(binary, char => char.charCodeAt(0))], { type: match[1] })
  }
  catch {
    return null
  }
}

/** Builds the file. An image `loadImage` can't find is left out; the item then shows its monogram. */
export async function buildExchangeFile(
  kind: ExchangeKind,
  lists: readonly RankingList[],
  loadImage: (key: string) => Promise<Blob | undefined>,
  { appVersion, now }: { appVersion: string, now: number },
): Promise<ExchangeFile> {
  const images: Record<string, string> = {}
  for (const key of storedImageKeys(lists)) {
    const blob = await loadImage(key)
    if (blob) images[key] = await blobToDataUrl(blob)
  }
  return { app: EXCHANGE_APP, kind, schemaVersion: SCHEMA_VERSION, appVersion, exportedAt: now, lists, images }
}

/** A file-name-safe version of a title, e.g. "Beste Käsesorten!" becomes "beste-kasesorten". */
export function slugify(text: string, fallback: string): string {
  const slug = text
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '')
  return slug || fallback
}

/** `simply-ranked-<name>-<yyyy-mm-dd>.<extension>`, dated in local time. */
export function exportFileName(name: string, extension: string, date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return `simply-ranked-${name}-${day}.${extension}`
}
