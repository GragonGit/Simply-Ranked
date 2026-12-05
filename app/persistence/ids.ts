const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz'
const LENGTH = 10

/** A random 10-character base36 ID for lists, items and log entries, unlike any that `taken` reports. */
export function createId(taken: (id: string) => boolean = () => false): string {
  for (;;) {
    const id = randomId()
    if (!taken(id)) return id
  }
}

function randomId(): string {
  let id = ''
  while (id.length < LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(LENGTH))) {
      // 252 is 7 × 36. Dropping the 4 bytes above it keeps every character equally likely.
      if (byte < 252 && id.length < LENGTH) id += ALPHABET[byte % 36]
    }
  }
  return id
}
