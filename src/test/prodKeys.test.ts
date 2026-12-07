import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The owner's computer keeps only the read-only key for the live database
// (PROD_SUPABASE_READ_KEY, migration 134). The write key is given by hand
// for one approved --apply run. So a script that reads live must ask for
// the read key, and only a script that writes behind --apply may ask for
// the write key: otherwise the write key creeps back into .env.local
// because some report needed it.

function scriptFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return scriptFiles(path)
    return /\.(mjs|mts|ts|js)$/.test(name) && !/\.test\.ts$/.test(name) ? [path] : []
  })
}

// liveWriteKey.mjs is where the write key is fetched (the command line, or
// the owner's Keychain, which asks them each time); a script that calls it
// asks for the write key as surely as one that names it.
const HELPER = join('scripts', 'liveWriteKey.mjs')
const scripts = scriptFiles('scripts')
  .filter((path) => path !== HELPER)
  .map((path) => ({ path, source: readFileSync(path, 'utf8') }))
const asksForWriteKey = (source: string) => source.includes('PROD_SUPABASE_SERVICE_ROLE_KEY') || source.includes('liveWriteKey(')

describe('production keys in scripts', () => {
  it('asks for the write key only behind --apply', () => {
    const unguarded = scripts
      .filter((s) => asksForWriteKey(s.source) && !s.source.includes("'--apply'"))
      .map((s) => s.path)
    expect(unguarded).toEqual([])
  })

  it('reads live with the read key', () => {
    for (const path of ['scripts/sync-dev-from-prod.mjs', 'scripts/backup.mjs', 'scripts/migration-report.mjs']) {
      const source = readFileSync(path, 'utf8')
      expect(source, path).toContain('PROD_SUPABASE_READ_KEY')
      expect(source, path).not.toContain('PROD_SUPABASE_SERVICE_ROLE_KEY')
      expect(source, path).not.toContain('liveWriteKey')
    }
  })

  it('gives a write script its read key for the dry run', () => {
    const writers = scripts.filter((s) => asksForWriteKey(s.source))
    expect(writers.length).toBeGreaterThan(0)
    for (const s of writers) expect(s.source, s.path).toContain('PROD_SUPABASE_READ_KEY')
  })
})
