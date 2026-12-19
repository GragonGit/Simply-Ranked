import { describe, expect, it } from 'vitest'
import { checkItems, decodeText, itemTextFromCsv, nameKey, parseItemText, removeDuplicateLines } from '../../app/utils/itemText'
import { LIMITS } from '../../app/utils/limits'

describe('parseItemText', () => {
  it('reads one item per line, trimmed, and skips blank lines', () => {
    expect(parseItemText('  Pizza \n\n   \nPasta\r\nRisotto')).toEqual([
      { name: 'Pizza', line: 1 },
      { name: 'Pasta', line: 4 },
      { name: 'Risotto', line: 5 },
    ])
  })

  it('takes a description after the first | and an image link after the second', () => {
    expect(parseItemText('Margherita | Tomato | https://example.com/m.jpg\nFunghi |\nDiavola|Hot\nBianca | Cheese |')).toEqual([
      { name: 'Margherita', description: 'Tomato', image: 'https://example.com/m.jpg', line: 1 },
      { name: 'Funghi', line: 2 },
      { name: 'Diavola', description: 'Hot', line: 3 },
      { name: 'Bianca', description: 'Cheese', line: 4 },
    ])
  })

  it('reads the second part as the description even if it is a link, so a link alone needs an empty one', () => {
    expect(parseItemText('Marinara | | https://example.com/m.jpg\nQuattro | https://example.com/q.jpg')).toEqual([
      { name: 'Marinara', image: 'https://example.com/m.jpg', line: 1 },
      { name: 'Quattro', description: 'https://example.com/q.jpg', line: 2 },
    ])
  })

  it('keeps everything after the second | in the image link', () => {
    expect(parseItemText('Pizza | | https://example.com/a|b')).toEqual([{ name: 'Pizza', image: 'https://example.com/a|b', line: 1 }])
  })

  it('keeps a line with a description or link but no name, so it can be pointed out', () => {
    expect(parseItemText(' | Just a note\n|\n| | https://example.com/x.jpg\n| |')).toEqual([
      { name: '', description: 'Just a note', line: 1 },
      { name: '', image: 'https://example.com/x.jpg', line: 3 },
    ])
  })
})

describe('checkItems', () => {
  const check = (text: string, existing?: string[]) => checkItems(parseItemText(text), existing)

  it('finds nothing wrong with good items', () => {
    expect(check('Pizza\nPasta | Long')).toEqual({ problems: [], duplicates: [], tooMany: false })
  })

  it('points out lines without a name and names or descriptions that are too long', () => {
    const longName = 'n'.repeat(LIMITS.itemName + 1)
    const longDescription = 'd'.repeat(LIMITS.itemDescription + 1)

    expect(check(`| note\n${'n'.repeat(LIMITS.itemName)} | ${'d'.repeat(LIMITS.itemDescription)}\n${longName}\nOk | ${longDescription}`).problems).toEqual([
      { kind: 'no-name', line: 1 },
      { kind: 'name-too-long', line: 3 },
      { kind: 'description-too-long', line: 4 },
    ])
  })

  it('points out image links that aren\'t web addresses, as the item dialog does', () => {
    expect(check([
      'Ok | | https://example.com/a.jpg',
      'Plain | | http://example.com/b.png',
      'Words | Cheese | tomato',
      'No scheme | | www.example.com/c.jpg',
      'Script | | javascript:alert(1)',
      'Data | | data:image/png;base64,AAAA',
    ].join('\n')).problems).toEqual([3, 4, 5, 6].map(line => ({ kind: 'bad-image', line })))
  })

  it('finds names used twice regardless of case and spacing, as first written', () => {
    expect(check('Pizza\npasta\nPIZZA\n  pizza \nPasta | again\nRisotto').duplicates).toEqual(['Pizza', 'pasta'])
  })

  it('treats composed and decomposed accents as the same name', () => {
    expect(nameKey('Café')).toBe(nameKey('Café'))
    expect(check('Café\nCafé').duplicates).toEqual(['Café'])
  })

  it('counts names that already exist in the list', () => {
    expect(check('Apple\nPear', ['pear', 'Plum']).duplicates).toEqual(['pear'])
  })

  it('allows at most the item limit, counting existing items', () => {
    const lines = (count: number) => Array.from({ length: count }, (_, index) => `Item ${index}`).join('\n')

    expect(check(lines(LIMITS.maxItems)).tooMany).toBe(false)
    expect(check(lines(LIMITS.maxItems + 1)).tooMany).toBe(true)
    expect(check(lines(LIMITS.maxItems - 1), ['Other']).tooMany).toBe(false)
    expect(check(lines(LIMITS.maxItems), ['Other']).tooMany).toBe(true)
  })
})

describe('removeDuplicateLines', () => {
  it('keeps the first line of each name and every other line as written', () => {
    expect(removeDuplicateLines('Pizza | Round\n\npasta\nPIZZA | Square\n| note\n Pasta ')).toBe('Pizza | Round\n\npasta\n| note')
  })

  it('also drops names that already exist', () => {
    expect(removeDuplicateLines('Apple\nPear', ['PEAR'])).toBe('Apple')
  })
})

describe('decodeText', () => {
  it('reads UTF-8 and drops its byte order mark', () => {
    const bytes = new TextEncoder().encode('\uFEFFÄpfel 🍎')

    expect(decodeText(bytes)).toBe('Äpfel 🍎')
  })

  it('reads anything else as Windows-1252, as Excel saves CSV on Windows', () => {
    // "Äpfel;süß" in Windows-1252
    const bytes = new Uint8Array([0xC4, 0x70, 0x66, 0x65, 0x6C, 0x3B, 0x73, 0xFC, 0xDF])

    expect(decodeText(bytes)).toBe('Äpfel;süß')
    expect(decodeText(bytes.buffer)).toBe('Äpfel;süß')
  })
})

describe('itemTextFromCsv', () => {
  it('uses the first column as the name and the second as the description', () => {
    expect(itemTextFromCsv('Apple,Red and sweet\nPear\n,\n"Plum",""\n')).toBe('Apple | Red and sweet\nPear\nPlum')
  })

  it('uses the third column as the image link, and ignores any more', () => {
    expect(itemTextFromCsv('Apple,Red,https://example.com/a.jpg,ignored\nPear,,https://example.com/p.jpg\n,,https://example.com/x.jpg\nPlum,,,ignored')).toBe([
      'Apple | Red | https://example.com/a.jpg',
      'Pear | | https://example.com/p.jpg',
      ' | | https://example.com/x.jpg',
      'Plum',
    ].join('\n'))
    expect(parseItemText(itemTextFromCsv('Pear,,https://example.com/p.jpg'))).toEqual([{ name: 'Pear', image: 'https://example.com/p.jpg', line: 1 }])
  })

  it('puts a multi-line field on one line', () => {
    expect(itemTextFromCsv('"Big\n  apple","Very\nred"')).toBe('Big apple | Very red')
  })

  it('reads semicolon files as German spreadsheet apps save them', () => {
    expect(parseItemText(itemTextFromCsv('Apfel;rot, süß\nBirne;grün'))).toEqual([
      { name: 'Apfel', description: 'rot, süß', line: 1 },
      { name: 'Birne', description: 'grün', line: 2 },
    ])
  })
})
