import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'

// The seed's fixture rows get new ids each time it loads. A build keeps
// the site's saved reads of the database (.next/cache/fetch-cache), so
// after a second seed an event the API listed had no page: events.spec
// failed on the second full run of a night and passed with the folder
// set aside (Dec 23). Loading the seed forgets them.
describe('loading the test seed', () => {
  const source = readFileSync('scripts/test-db.mjs', 'utf8')
  const seed = source.slice(source.indexOf('function seed()'), source.indexOf('\n}\n', source.indexOf('function seed()')))

  it('forgets the site’s saved reads, after the last of the seed is in', () => {
    expect(seed).toContain('forgetSavedReads()')
    expect(seed.indexOf('forgetSavedReads()')).toBeGreaterThan(seed.indexOf('seed-test-fixtures.sql'))
    expect(source).toMatch(/function forgetSavedReads\(dir = '\.next\/cache\/fetch-cache'\)[\s\S]{0,80}rmSync\(dir, \{ recursive: true, force: true \}\)/)
  })
})
