/**
 * The language to start in (docs/DESIGN.md §10): the saved choice if it's still available, then the
 * first browser language we have (`de-AT` counts as `de`), then the fallback.
 */
export function pickLocale<T extends string>(
  saved: unknown,
  browserLanguages: readonly string[],
  available: readonly T[],
  fallback: T,
): T {
  const isAvailable = (code: unknown): code is T => available.includes(code as T)

  if (isAvailable(saved)) return saved

  for (const language of browserLanguages) {
    const base = language.split('-')[0]
    if (isAvailable(language)) return language
    if (isAvailable(base)) return base
  }

  return fallback
}
