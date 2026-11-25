// Checks that VERSION matches the newest entry in CHANGELOG.md and that the
// changelog still ends with its cookie line. Runs locally and in CI.
import { readFileSync } from 'node:fs'

const COOKIE_LINE = '**You reached the bottom of the changelog. Go get yourself a cookie! 🍪**'

const root = new URL('../', import.meta.url)
const read = file => readFileSync(new URL(file, root), 'utf8')

const errors = []

const version = read('VERSION').trim()
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  errors.push(`VERSION must look like X.Y.Z, but contains "${version}".`)
}

const changelog = read('CHANGELOG.md')
const newest = changelog.match(/^## (\d+\.\d+\.\d+) - \S.*$/m)
if (!newest) {
  errors.push('CHANGELOG.md has no "## X.Y.Z - Title" entry.')
}
else if (newest[1] !== version) {
  errors.push(`VERSION is ${version}, but the newest CHANGELOG.md entry is ${newest[1]}.`)
}

if (!changelog.trimEnd().endsWith(COOKIE_LINE)) {
  errors.push('CHANGELOG.md must end with the cookie line. 🍪')
}

if (errors.length > 0) {
  for (const error of errors) console.error(`✖ ${error}`)
  process.exit(1)
}

console.log(`✔ VERSION ${version} matches CHANGELOG.md`)
