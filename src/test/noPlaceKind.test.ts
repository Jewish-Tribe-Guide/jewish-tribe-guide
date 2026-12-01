import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// ─────────────────────────────────────────────────────────────────────────────
// A category has no kind (tracker 111 step 7, Dec 1).
//
// The user: "a category isn't real. So food is food because of the fields
// it has." A behaviour (a watch, a box, a source) hangs on a field type;
// what a place is comes from the place (Google, a source like Keystone);
// a page's icon is its admin's pick. placeKinds.ts and the `place_kind`
// column are gone, and this fails if either comes back in the site's code.
// ─────────────────────────────────────────────────────────────────────────────

const ROOTS = ['src', 'scripts'].map((d) => join(process.cwd(), d))
const KIND = /\bplace_?[kK]inds?\b|\bPlaceKind\b|\bPLACE_KIND/

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isDirectory()) return sourceFiles(path)
    return /\.(tsx?|mjs)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [path] : []
  })
}

describe('nothing decides by a category’s kind', () => {
  it('names no kind of place anywhere in the code', () => {
    const found = ROOTS.flatMap(sourceFiles)
      .filter((path) => KIND.test(readFileSync(path, 'utf8')))
      .map((path) => relative(process.cwd(), path))
    // Hang it on a field type instead (docs/how-we-work.md, "Fields drive
    // behaviour"), or take what a place is from the place.
    expect(found).toEqual([])
  })

  it('catches a kind if one comes back', () => {
    expect(KIND.test(`const k = c.placeKind`)).toBe(true)
    expect(KIND.test(`row.place_kind = 'shuls'`)).toBe(true)
    expect(KIND.test(`import { kindOf } from './placeKinds'`)).toBe(true)
    expect(KIND.test(`function kindOf(hits) {}`)).toBe(false)
  })
})
