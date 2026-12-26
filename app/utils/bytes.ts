const KILOBYTE = 1000
const MEGABYTE = 1000 * KILOBYTE

/** "0.4 kB", "84 kB" or "2.3 MB", in the given language. */
export function formatBytes(bytes: number, locale: string): string {
  const [unit, size] = bytes < MEGABYTE ? ['kilobyte', KILOBYTE] : ['megabyte', MEGABYTE]
  const value = bytes / size
  return new Intl.NumberFormat(locale, { style: 'unit', unit, maximumFractionDigits: value < 10 ? 1 : 0 }).format(value)
}
