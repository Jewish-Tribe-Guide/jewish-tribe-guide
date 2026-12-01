import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PAGE_ICONS } from '@/lib/pageIcon'
import type { CategoryKind } from '@/lib/categories'

// The code's lists of kinds and the database's checks on them must agree.
// Tracker 110 (Nov 30) added the Eruvs place kind in code, and migration
// 088's check would have refused every save of it: nothing in the unit
// suite reads the migrations, and the write suites ran on a seed with no
// such page yet.

const DIR = join(process.cwd(), 'supabase', 'migrations')
const files = readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort()

/** The values the latest migration to set `constraint` allows. */
function latestCheck(constraint: string, column: string): string[] {
  let found: string[] | null = null
  for (const f of files) {
    const sql = readFileSync(join(DIR, f), 'utf8')
    const at = sql.lastIndexOf(`constraint ${constraint}`)
    if (at < 0) continue
    const list = sql.slice(at).match(new RegExp(`${column}\\s+in\\s*\\(([^)]*)\\)`))
    if (list) found = [...list[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
  }
  if (!found) throw new Error(`no migration sets ${constraint}`)
  return found
}

// Every CategoryKind, listed so adding one is a compile error until it's here.
const CATEGORY_KINDS: Record<CategoryKind, true> = { listing: true, zmanim: true }

describe('the database allows exactly the kinds the code has', () => {
  it('category kinds', () => {
    expect(latestCheck('category_kind_check', 'kind').sort()).toEqual(Object.keys(CATEGORY_KINDS).sort())
  })
})

describe('a page has no kind of place (tracker 111 step 7)', () => {
  it('a migration drops the column', () => {
    const last = files.filter((f) => /place_kind/.test(readFileSync(join(DIR, f), 'utf8'))).at(-1)!
    expect(readFileSync(join(DIR, last), 'utf8')).toMatch(/drop column if exists place_kind/)
  })

  it('the icons migration 129 knows are the site’s', () => {
    const sql = readFileSync(join(DIR, files.find((f) => f.includes('_page_icons'))!), 'utf8')
    const lists = [...sql.matchAll(/in \(([^)]*)\)/g)].map(([, l]) => [...l.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort())
    const keys = PAGE_ICONS.map((i) => i.key).sort()
    expect(lists).toEqual([keys, keys])
  })
})
