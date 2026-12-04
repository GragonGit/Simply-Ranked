const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz'

/** 252 = 7 × 36. Bytes from 252 up are dropped, or the first 4 characters would come up more often. */
const FAIR_LIMIT = 252

type RandomBytes = (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>

/** A random 10-character base-36 ID for lists, items, log entries and images (docs/DESIGN.md §5.1). */
export function newId(random: RandomBytes = bytes => crypto.getRandomValues(bytes)): string {
  let id = ''
  while (id.length < 10) {
    for (const byte of random(new Uint8Array(10))) {
      if (byte < FAIR_LIMIT && id.length < 10) id += ALPHABET[byte % 36]
    }
  }
  return id
}
