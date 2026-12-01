import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PLACE_KINDS } from '@/lib/placeKinds'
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
  it('place kinds', () => {
    expect(latestCheck('category_place_kind_check', 'place_kind').sort()).toEqual([...PLACE_KINDS].sort())
  })

  it('category kinds', () => {
    expect(latestCheck('category_kind_check', 'kind').sort()).toEqual(Object.keys(CATEGORY_KINDS).sort())
  })
})
