const UNITS = [['gigabyte', 1e9], ['megabyte', 1e6], ['kilobyte', 1e3]] as const

/** "12 kB", "1.3 MB": the largest unit that fits, with at most one decimal. Less than a kB is still in kB. */
export function formatBytes(bytes: number, locale: string) {
  const [unit, size] = UNITS.find(([, size]) => bytes >= size) ?? UNITS[2]
  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'short', maximumFractionDigits: 1 }).format(bytes / size)
}
