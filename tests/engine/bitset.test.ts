import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { BitMatrix } from '../../engine/bitset'

const row = (bits: BitMatrix, index: number) =>
  Array.from({ length: bits.size }, (_, column) => column).filter(column => bits.has(index, column))

describe('BitMatrix', () => {
  it('uses one 32-bit word per 32 columns', () => {
    expect(new BitMatrix(0).words).toBe(0)
    expect(new BitMatrix(32).words).toBe(1)
    expect(new BitMatrix(33).words).toBe(2)
    expect(new BitMatrix(500).words).toBe(16)
  })

  it('sets bits across word boundaries without touching other rows', () => {
    const bits = new BitMatrix(70)
    for (const column of [0, 31, 32, 33, 63, 64, 69]) bits.set(5, column)

    expect(row(bits, 5)).toEqual([0, 31, 32, 33, 63, 64, 69])
    expect(row(bits, 4)).toEqual([])
    expect(row(bits, 6)).toEqual([])
  })

  it('merges one row into another', () => {
    const bits = new BitMatrix(40)
    bits.set(0, 1)
    bits.set(1, 2)
    bits.set(1, 35)

    bits.orRow(0, 1)

    expect(row(bits, 0)).toEqual([1, 2, 35])
    expect(row(bits, 1)).toEqual([2, 35])
  })

  it('behaves like a set of (row, column) pairs', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 80 }).chain(size => fc.tuple(
        fc.constant(size),
        fc.array(fc.tuple(fc.nat(size - 1), fc.nat(size - 1)), { maxLength: 200 }),
      )),
      ([size, cells]) => {
        const bits = new BitMatrix(size)
        for (const [r, c] of cells) bits.set(r, c)

        const expected = new Set(cells.map(([r, c]) => `${r},${c}`))
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) expect(bits.has(r, c)).toBe(expected.has(`${r},${c}`))
        }
      },
    ))
  })
})
