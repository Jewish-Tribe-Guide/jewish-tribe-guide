import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// ─────────────────────────────────────────────────────────────────────────────
// Nothing new asks "is this the Eruv page?" (tracker 110, Nov 30).
//
// An eruv is a listing on the shared category screen. What an eruv has
// that a shul doesn't is a kind of field (Status, Map), and the shared
// screens draw it wherever a page has one: statusFieldOf / mapFieldOf in
// categories.ts. The user asked whether, after this, a change to category
// pages in general could still miss the Eruv page. It can only if code
// branches on the page's kind again, so every branch that's left is listed
// here with its reason, and a new one fails until someone decides it is
// plumbing and not a screen.
//
// Counts are per file: a second check added beside an allowed one fails
// too. A file that no longer has its checks fails as well, so the list
// shrinks as the plumbing goes (AddEruv). The category editor's went Nov
// 30, the Eruv page edited as every page is, and the home cards' counts
// with board F8: the Eruv card counts its page's listings, as any card.
// ─────────────────────────────────────────────────────────────────────────────

const SRC = join(process.cwd(), 'src')
const CHECK = /kind\s*[!=]==?\s*'eruv'/g

/** file → how many checks it may have, and why. */
/** file → how many checks it may have, and why. No page's kind is one
 *  since the eruv kind went (migration 125): what an eruv has is its Status
 *  and Map fields. What's left is Look again's own kind of item, a job's
 *  name and not a page. */
const ALLOWED: Record<string, [number, string]> = {
  'src/components/admin/todoWaiting.ts': [2, 'a look-again item’s own kind, not a page'],
  'src/lib/lookAgain.ts': [1, 'a look-again item’s own kind, not a page'],
  'src/lib/lookAgainRun.ts': [1, 'a look-again item’s own kind, not a page'],
  'src/lib/searchScreen.ts': [1, 'a search line’s own kind (an eruv’s status asked), as searchLines makes it, not a page'],
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [path] : []
  })
}

function found(): Record<string, number> {
  const out: Record<string, number> = {}
  for (const path of sourceFiles(SRC)) {
    const n = readFileSync(path, 'utf8').match(CHECK)?.length ?? 0
    if (n > 0) out[relative(process.cwd(), path)] = n
  }
  return out
}

describe('no new “is this the Eruv page?” checks', () => {
  const counts = found()

  it('adds none outside the list', () => {
    const extra = Object.entries(counts)
      .filter(([file, n]) => n > (ALLOWED[file]?.[0] ?? 0))
      .map(([file, n]) => `${file}: ${n} (allowed ${ALLOWED[file]?.[0] ?? 0})`)
    // Draw it from the page's fields instead (statusFieldOf, mapFieldOf,
    // holdsListings), so every page with that field gets it.
    expect(extra).toEqual([])
  })

  it('keeps the list current as the plumbing goes', () => {
    const stale = Object.entries(ALLOWED)
      .filter(([file, [n]]) => (counts[file] ?? 0) < n)
      .map(([file, [n]]) => `${file}: ${counts[file] ?? 0} (listed ${n})`)
    expect(stale).toEqual([])
  })
})
