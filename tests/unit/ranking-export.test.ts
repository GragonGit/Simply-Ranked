import { describe, expect, it } from 'vitest'
import { csvField, rankingAsCsv, rankingAsMarkdown, rankingAsText, type RankingExport } from '../../app/utils/rankingExport'

const labels = { provisional: 'provisional', notPlaced: 'Not yet placed' }

const ranked: RankingExport = {
  title: 'Pizza',
  provisional: false,
  rows: [
    { rank: 1, name: 'Margherita', description: 'Tomato, mozzarella, basil' },
    { rank: 2, name: 'Diavola' },
  ],
}

const inProgress: RankingExport = {
  title: 'Pizza',
  provisional: true,
  rows: [...ranked.rows, { rank: null, name: 'Hawaii', description: 'Yes, with pineapple' }],
}

describe('ranking as text', () => {
  it('numbers the items, with descriptions after a colon', () => {
    expect(rankingAsText(ranked, labels)).toBe('Pizza\n\n1. Margherita: Tomato, mozzarella, basil\n2. Diavola\n')
  })

  it('marks an unfinished ranking and lists unplaced items apart', () => {
    expect(rankingAsText(inProgress, labels)).toBe(
      'Pizza (provisional)\n\n1. Margherita: Tomato, mozzarella, basil\n2. Diavola\n\nNot yet placed\n- Hawaii: Yes, with pineapple\n',
    )
  })
})

describe('ranking as Markdown', () => {
  it('writes a heading and a numbered list', () => {
    expect(rankingAsMarkdown(inProgress, labels)).toBe([
      '# Pizza',
      '',
      '_provisional_',
      '',
      '1. **Margherita**: Tomato, mozzarella, basil',
      '2. **Diavola**',
      '',
      '## Not yet placed',
      '',
      '- **Hawaii**: Yes, with pineapple',
      '',
    ].join('\n'))
  })

  it('escapes characters that would format the text', () => {
    expect(rankingAsMarkdown({ title: '#1 *best*', provisional: false, rows: [{ rank: 1, name: 'a_b [c]' }] }, labels))
      .toBe('# \\#1 \\*best\\*\n\n1. **a\\_b \\[c\\]**\n')
  })
})

describe('ranking as CSV (RFC 4180)', () => {
  it('quotes fields with commas, quotes and line breaks only', () => {
    expect(csvField('plain')).toBe('plain')
    expect(csvField('a, b')).toBe('"a, b"')
    expect(csvField('say "cheese"')).toBe('"say ""cheese"""')
    expect(csvField('two\nlines')).toBe('"two\nlines"')
    expect(csvField('carriage\rreturn')).toBe('"carriage\rreturn"')
  })

  it('writes a header, CRLF line ends and an empty rank for unplaced items', () => {
    expect(rankingAsCsv(inProgress)).toBe(
      'rank,name,description\r\n1,Margherita,"Tomato, mozzarella, basil"\r\n2,Diavola,\r\n,Hawaii,"Yes, with pineapple"\r\n',
    )
  })
})
