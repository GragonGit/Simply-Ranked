import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Every language has exactly the messages English has, with the same {placeholders}.
interface Messages { [key: string]: string | Messages }

const dir = new URL('../../i18n/locales/', import.meta.url)
const files = readdirSync(dir).filter(file => file.endsWith('.json'))
const load = (file: string): Messages => JSON.parse(readFileSync(new URL(file, dir), 'utf8'))

function flatten(messages: Messages, prefix = ''): Record<string, string> {
  return Object.fromEntries(Object.entries(messages).flatMap(([key, value]) =>
    typeof value === 'string' ? [[prefix + key, value]] : Object.entries(flatten(value, `${prefix}${key}.`)),
  ))
}

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort()

const english = flatten(load('en.json'))

describe('locale files', () => {
  it('include English and German', () => {
    expect(files).toEqual(expect.arrayContaining(['en.json', 'de.json']))
  })

  describe.each(files)('%s', (file) => {
    const messages = flatten(load(file))

    it('has the same messages as en.json', () => {
      expect(Object.keys(messages).sort()).toEqual(Object.keys(english).sort())
    })

    it('has no empty messages', () => {
      expect(Object.entries(messages).filter(([, text]) => !text.trim())).toEqual([])
    })

    it('keeps the placeholders of en.json', () => {
      for (const [key, text] of Object.entries(messages)) {
        expect(placeholders(text), key).toEqual(placeholders(english[key] ?? ''))
      }
    })
  })
})
