import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// ─────────────────────────────────────────────────────────────────────────────
// A ring's offset is a gap between the box and its ring, and Tailwind paints
// that gap white unless told otherwise. On a white page it can't be seen; in
// dark mode it is a bright white line. The row a map pin picks on a computer
// had one (the user, Dec 12: "Is that color good for dark mode?"). The gap
// takes the page's colour (`ring-offset-surface`), or another colour named
// beside it.
// ─────────────────────────────────────────────────────────────────────────────

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) return files(p)
    return /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : []
  })
}

/** Each `ring-offset-<width>` with no offset colour in the same string. */
export function whiteGaps(src: string): string[] {
  const found: string[] = []
  for (const m of src.matchAll(/(['"`])((?:(?!\1).)*\bring-offset-[0-9]+\b(?:(?!\1).)*)\1/g)) {
    const classes = m[2]
    if (!/\bring-offset-(?![0-9]+\b)[\w[]/.test(classes)) found.push(classes)
  }
  return found
}

describe('a ring offset never paints a white gap', () => {
  it('finds a width with no colour, and passes one with', () => {
    expect(whiteGaps("'rounded-xl ring-2 ring-offset-2'")).toHaveLength(1)
    expect(whiteGaps("'rounded-xl ring-2 ring-offset-2 ring-offset-surface'")).toEqual([])
  })

  it('every ring offset in the site names its colour', () => {
    const bad = files('src').flatMap((f) => whiteGaps(readFileSync(f, 'utf-8')).map((c) => `${f}: ${c}`))
    expect(bad).toEqual([])
  })
})
