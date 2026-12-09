import { describe, expect, it } from 'vitest'
import { parseCsv } from '../../app/utils/csv'

describe('parseCsv', () => {
  it('splits rows and columns', () => {
    expect(parseCsv('Pizza,Round\nPasta,Long\n')).toEqual([['Pizza', 'Round'], ['Pasta', 'Long']])
  })

  it('reads Windows and old Mac line breaks', () => {
    expect(parseCsv('a,1\r\nb,2\rc,3')).toEqual([['a', '1'], ['b', '2'], ['c', '3']])
  })

  it('keeps delimiters, quotes and line breaks inside quoted fields', () => {
    expect(parseCsv('"Salt, pepper","Say ""hi""\nthen leave"\nx,y')).toEqual([
      ['Salt, pepper', 'Say "hi"\nthen leave'],
      ['x', 'y'],
    ])
  })

  it('keeps empty fields', () => {
    expect(parseCsv('a,,c\n,b')).toEqual([['a', '', 'c'], ['', 'b']])
  })

  it('treats a quote inside an unquoted field as text', () => {
    expect(parseCsv('12" pizza,big')).toEqual([['12" pizza', 'big']])
  })

  it('uses the delimiter the most lines use', () => {
    expect(parseCsv('Apple\nPear,green\nPlum,blue')).toEqual([['Apple'], ['Pear', 'green'], ['Plum', 'blue']])
    expect(parseCsv('Apfel;rot, süß\nBirne;grün\nPflaume;blau, rund')).toEqual([['Apfel', 'rot, süß'], ['Birne', 'grün'], ['Pflaume', 'blau, rund']])
    expect(parseCsv('"Salt; pepper",spicy\nRice,plain')).toEqual([['Salt; pepper', 'spicy'], ['Rice', 'plain']])
  })

  it('prefers semicolon, then tab, over comma when as many lines use them', () => {
    expect(parseCsv('Name;Beschreibung, kurz\nApfel;rot')).toEqual([['Name', 'Beschreibung, kurz'], ['Apfel', 'rot']])
    expect(parseCsv('Name\tNote\nApple\tred, sweet')).toEqual([['Name', 'Note'], ['Apple', 'red, sweet']])
    expect(parseCsv('"a;b",c\nd,e')).toEqual([['a;b', 'c'], ['d', 'e']])
  })

  it('skips a byte order mark and reads an empty file as no rows', () => {
    expect(parseCsv('\uFEFFApple,red')).toEqual([['Apple', 'red']])
    expect(parseCsv('')).toEqual([])
  })
})
