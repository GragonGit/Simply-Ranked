import { describe, expect, it } from 'vitest'
import { rankingCsv, rankingMarkdown, rankingText, type RankingSummary } from '../../app/utils/rankingExport'

const pizza: RankingSummary = {
  title: 'Pizza',
  placed: [{ name: 'Margherita', description: 'Tomato and basil' }, { name: 'Funghi' }, { name: 'Marinara' }],
  unplaced: [],
  unplacedHeading: 'Not yet placed',
}

const provisional: RankingSummary = {
  ...pizza,
  title: 'Pizza (provisional)',
  placed: pizza.placed.slice(0, 2),
  unplaced: [{ name: 'Marinara', description: 'Garlic' }, { name: 'Diavola' }],
}

describe('rankingText', () => {
  it('numbers the ranking below the title', () => {
    expect(rankingText(pizza)).toBe([
      'Pizza',
      '',
      '1. Margherita — Tomato and basil',
      '2. Funghi',
      '3. Marinara',
      '',
    ].join('\n'))
  })

  it('lists the items not placed yet after the ranking', () => {
    expect(rankingText(provisional)).toBe([
      'Pizza (provisional)',
      '',
      '1. Margherita — Tomato and basil',
      '2. Funghi',
      '',
      'Not yet placed:',
      '- Marinara — Garlic',
      '- Diavola',
      '',
    ].join('\n'))
  })

  it('keeps each item on one line', () => {
    const ranking = { ...pizza, title: ' Pizza\n night ', placed: [{ name: 'Quattro\tformaggi', description: 'Four cheeses,\r\nno sauce' }] }
    expect(rankingText(ranking)).toBe('Pizza night\n\n1. Quattro formaggi — Four cheeses, no sauce\n')
  })
})

describe('rankingMarkdown', () => {
  it('makes the title a heading and the ranking a numbered list', () => {
    expect(rankingMarkdown(provisional)).toBe([
      '# Pizza (provisional)',
      '',
      '1. Margherita — Tomato and basil',
      '2. Funghi',
      '',
      '## Not yet placed',
      '',
      '- Marinara — Garlic',
      '- Diavola',
      '',
    ].join('\n'))
  })

  it('shows names as written, not as Markdown', () => {
    const ranking = { ...pizza, title: 'C# & <b>', placed: [{ name: '*Hot* [deal](x) `a|b`', description: 'snake_case ~ \\' }] }
    expect(rankingMarkdown(ranking)).toBe([
      '# C\\# \\& \\<b\\>',
      '',
      '1. \\*Hot\\* \\[deal\\](x) \\`a\\|b\\` — snake\\_case \\~ \\\\',
      '',
    ].join('\n'))
  })
})

describe('rankingCsv', () => {
  const rows = (csv: string) => csv.slice(1).split('\r\n')

  it('starts with a byte order mark and a header', () => {
    const csv = rankingCsv(pizza)
    expect(csv.startsWith('\uFEFFrank,name,description\r\n')).toBe(true)
    expect(rows(csv)).toEqual(['rank,name,description', '1,Margherita,Tomato and basil', '2,Funghi,', '3,Marinara,', ''])
  })

  it('puts the items not placed yet last, without a rank', () => {
    expect(rows(rankingCsv(provisional))).toEqual(['rank,name,description', '1,Margherita,Tomato and basil', '2,Funghi,', ',Marinara,Garlic', ',Diavola,', ''])
  })

  it('quotes fields with commas, quotes or line breaks', () => {
    const ranking = { ...pizza, placed: [{ name: 'Salt, pepper', description: 'The "best"' }, { name: 'Two\nlines', description: 'Back\r\nhere' }] }
    expect(rankingCsv(ranking).slice(1)).toBe('rank,name,description\r\n1,"Salt, pepper","The ""best"""\r\n2,"Two\nlines","Back\r\nhere"\r\n')
  })

  it('ignores the title', () => {
    expect(rankingCsv({ ...pizza, title: 'Other' })).toBe(rankingCsv(pizza))
  })
})
