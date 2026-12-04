import { describe, expect, it } from 'vitest'
import { csvToItemLines, findProblems, parseCsv, parseItemLines, removeDuplicateLines } from '../../app/utils/itemText'
import { LIMITS } from '../../app/utils/limits'

describe('parseItemLines', () => {
  it('reads one item per line, with an optional description after a bar', () => {
    expect(parseItemLines('Penne\n  Fusilli | The spiral one  \n\nFarfalle|Bow ties|small')).toEqual([
      { name: 'Penne', line: 1 },
      { name: 'Fusilli', description: 'The spiral one', line: 2 },
      { name: 'Farfalle', description: 'Bow ties|small', line: 4 },
    ])
  })

  it('ignores empty lines, lines without a name and Windows line breaks', () => {
    expect(parseItemLines('\r\n   \r\n| only a description\r\nRavioli\r\n')).toEqual([{ name: 'Ravioli', line: 4 }])
  })
})

describe('parseCsv', () => {
  it('splits rows and fields', () => {
    expect(parseCsv('a,b\nc,d')).toEqual([['a', 'b'], ['c', 'd']])
  })

  it('handles quotes, commas and line breaks inside quoted fields', () => {
    expect(parseCsv('"Penne, rigate","Says ""hi""\nto you"\r\nx,')).toEqual([['Penne, rigate', 'Says "hi"\nto you'], ['x', '']])
  })

  it('reads a last row without a line break, and nothing from an empty file', () => {
    expect(parseCsv('a,b\nc')).toEqual([['a', 'b'], ['c']])
    expect(parseCsv('')).toEqual([])
  })
})

describe('csvToItemLines', () => {
  it('takes the first column as the name and the second as the description', () => {
    expect(csvToItemLines('Penne,Tubes\nFusilli\n,\nRavioli,')).toBe('Penne | Tubes\nFusilli\nRavioli')
  })

  it('picks the columns from a header row, like the app\'s own ranking export', () => {
    expect(csvToItemLines('﻿rank,name,description\n1,Ravioli,Filled\n2,Penne,')).toBe('Ravioli | Filled\nPenne')
    expect(csvToItemLines('Name\nPenne')).toBe('Penne')
  })
})

describe('findProblems', () => {
  const items = (text: string) => parseItemLines(text)

  it('finds names entered twice or already in the list, ignoring case', () => {
    expect(findProblems(items('Penne\npenne\nFusilli\nRavioli'), ['RAVIOLI']).duplicates).toEqual(['Penne', 'RAVIOLI'])
  })

  it('finds lines that are too long', () => {
    const long = 'x'.repeat(LIMITS.itemNameLength + 1)
    const longDescription = 'y'.repeat(LIMITS.itemDescriptionLength + 1)

    expect(findProblems(items(`ok\n${long}\nfine | ${longDescription}`)).tooLong).toEqual([2, 3])
  })

  it('counts the items a list already has towards the limit', () => {
    const many = Array.from({ length: LIMITS.maxItems }, (_, index) => `item ${index}`).join('\n')

    expect(findProblems(items(many)).tooMany).toBe(false)
    expect(findProblems(items(many), ['one more']).tooMany).toBe(true)
  })

  it('finds nothing in good input', () => {
    expect(findProblems(items('a\nb'))).toEqual({ duplicates: [], tooLong: [], tooMany: false })
  })
})

describe('removeDuplicateLines', () => {
  it('keeps the first of each name and drops names already in the list', () => {
    expect(removeDuplicateLines('Penne\nFusilli\npenne | again\n\nRavioli', ['ravioli'])).toBe('Penne\nFusilli\n')
  })
})
