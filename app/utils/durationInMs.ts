/** A CSS duration in milliseconds. The build minifies them, e.g. 2400ms to 2.4s. */
export function durationInMs(duration: string) {
  const value = Number.parseFloat(duration)
  return duration.trim().endsWith('ms') ? value : value * 1000
}
