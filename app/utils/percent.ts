/**
 * A share from 0 to 1 in whole percent, rounded down, so a ranking strength reads 100 % only once every
 * nearby pair was compared.
 */
export function wholePercent(share: number): number {
  // Floating-point noise, as in 0.29 × 100 = 28.999…, mustn't cost a whole percent.
  return Math.floor(share * 100 + 1e-7)
}

/** "84%", or "84 %" in German. */
export function formatPercent(share: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'percent' }).format(wholePercent(share) / 100)
}
