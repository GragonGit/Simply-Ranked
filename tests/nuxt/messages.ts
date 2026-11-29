import { readFileSync } from 'node:fs'

// The locale files as plain JSON, so tests compare against the real text and survive rewording.
// Read relative to the project root: importing them would give the messages precompiled by the
// i18n module.
const load = (locale: string) => JSON.parse(readFileSync(`i18n/locales/${locale}.json`, 'utf8'))

export const en = load('en')
export const de = load('de')
