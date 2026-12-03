/**
 * A square matrix of bits, stored row by row in one Uint32Array: `has(row, column)` is one bit.
 * For 500 items that is 500 rows of 16 words, about 31 KB.
 */
export class BitMatrix {
  /** 32-bit words per row. */
  readonly words: number
  private readonly bits: Uint32Array

  constructor(readonly size: number) {
    this.words = Math.ceil(size / 32)
    this.bits = new Uint32Array(size * this.words)
  }

  has(row: number, column: number): boolean {
    return (this.bits[row * this.words + (column >>> 5)]! & (1 << (column & 31))) !== 0
  }

  set(row: number, column: number): void {
    const word = row * this.words + (column >>> 5)
    this.bits[word] = this.bits[word]! | (1 << (column & 31))
  }

  /** Adds every bit of row `source` to row `target`. */
  orRow(target: number, source: number): void {
    const to = target * this.words
    const from = source * this.words
    for (let word = 0; word < this.words; word++) {
      this.bits[to + word] = this.bits[to + word]! | this.bits[from + word]!
    }
  }
}
