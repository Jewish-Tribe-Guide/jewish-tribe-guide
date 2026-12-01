import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// ─────────────────────────────────────────────────────────────────────────────
// Nothing new decides by a category's kind (tracker 111, Dec 1).
//
// The user: "a category isn't real. So food is food because of the fields
// it has." A behaviour (a watch, a box, a source) hangs on a field type;
// what a place is comes from the place (Google, a source like Keystone).
// The hidden kind in placeKinds.ts is being phased out, and it is cheap to
// phase out only while its readers don't grow. So every use of it that's
// left is counted here, per file, and a new one fails until it's built on
// a field instead (or someone decides it's storage, not a decision).
//
// A file that loses a use fails too, so the list shrinks as 111 is built.
// Counted: the names a file imports from placeKinds (not a local function
// that happens to share one, like askAnswer's kindOf), and any direct
// `placeKind ===` / `place_kind ===` comparison.
// ─────────────────────────────────────────────────────────────────────────────

const SRC = join(process.cwd(), 'src')

const STORAGE = 'storage: reads or saves the column, decides nothing'
const PHASE_OUT = 'decides by kind: move to a field or the place (111)'
const LOOK = 'look and search words: from the place and the admin’s icon (111)'

/** file → how many uses it may have, and why. */
const ALLOWED: Record<string, [number, string]> = {
  'src/app/api/admin/categories/[id]/route.ts': [3, STORAGE],
  'src/app/api/admin/categories/route.ts': [1, STORAGE],
  'src/components/admin/categoryEditorLogic.ts': [1, STORAGE],
  'src/components/admin/useCategorySaveWorkflow.ts': [2, STORAGE],
  'src/lib/categoryStore.ts': [5, STORAGE],
  'src/components/MobileTabBar.tsx': [1, LOOK],
  'src/components/admin/MobileTabsEditor.tsx': [1, LOOK],
  'src/components/map/ResourceMap.tsx': [1, LOOK],
  'src/lib/categoryIcons.tsx': [1, LOOK],
  'src/lib/cardSearch.ts': [2, LOOK],
  'src/lib/structuredData.ts': [1, LOOK],
  'src/components/TellUsSheet.tsx': [2, '“+ Add” starts a Google place in a page of its kind: '.concat(PHASE_OUT)],
  'src/lib/ask.ts': [1, 'a question’s “restaurants” finds Food pages: '.concat(PHASE_OUT)],
  'src/lib/questionReader.ts': [1, PHASE_OUT],
  'src/lib/kosherJob.ts': [1, 'the kosher watch covers Food: a Hechsher field (111)'],
  'src/components/admin/PlaceListing.tsx': [1, 'shul week emails: the Minyanim field (111)'],
  'src/app/api/admin/watches/hospitals/route.ts': [1, 'Refuah: a Bikur cholim field (111)'],
  'src/components/admin/addSources.ts': [1, 'Refuah: a Bikur cholim field (111)'],
  'src/components/admin/listingSource.ts': [1, 'Refuah: a Bikur cholim field (111)'],
  'src/lib/fieldCoverage.ts': [1, 'Refuah: a Bikur cholim field (111)'],
  'src/lib/hospitalChoices.ts': [2, 'Refuah: a Bikur cholim field (111)'],
  'src/lib/hoursJob.ts': [1, 'skips hospitals, Refuah’s: a Bikur cholim field (111)'],
  'src/lib/refuahMatchRun.ts': [2, 'Refuah: a Bikur cholim field (111)'],
  'src/lib/watchJobList.ts': [1, 'Refuah: a Bikur cholim field (111)'],
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [path] : []
  })
}

const IMPORT = /import\s+(type\s+)?\{([^}]*)\}\s+from\s+['"][^'"]*placeKinds['"];?/g

/** How many times a file uses what it imports from placeKinds, plus any
 *  direct comparison of a kind. Type-only imports are not uses. */
export function usesIn(source: string): number {
  const names = [...source.matchAll(IMPORT)].flatMap(([, typeOnly, list]) =>
    typeOnly
      ? []
      : list
          .split(',')
          .map((n) => n.trim())
          .filter((n) => n && !n.startsWith('type '))
          .map((n) => n.split(/\s+as\s+/).pop()!),
  )
  const rest = source.replace(IMPORT, '')
  const used = names.reduce((sum, n) => sum + (rest.match(new RegExp(`\\b${n}\\b`, 'g'))?.length ?? 0), 0)
  return used + (rest.match(/\bplace_?[kK]ind\s*[!=]==/g)?.length ?? 0)
}

function found(): Record<string, number> {
  const out: Record<string, number> = {}
  for (const path of sourceFiles(SRC)) {
    if (path.endsWith(join('lib', 'placeKinds.ts'))) continue
    const n = usesIn(readFileSync(path, 'utf8'))
    if (n > 0) out[relative(process.cwd(), path)] = n
  }
  return out
}

describe('usesIn', () => {
  it('counts what a file imports from placeKinds, and direct comparisons', () => {
    const src = `import { kindOf, type PlaceKind } from '@/lib/placeKinds'\nconst a = kindOf(c) === 'food'\nconst b = c.placeKind === 'shuls'`
    expect(usesIn(src)).toBe(2)
  })
  it('skips type-only imports and a local function with the same name', () => {
    expect(usesIn(`import type { PlaceKind } from './placeKinds'\nlet k: PlaceKind`)).toBe(0)
    expect(usesIn(`function kindOf(x) { return x }\nkindOf(1)`)).toBe(0)
  })
})

describe('no new readers of a category’s kind', () => {
  const counts = found()

  it('adds none outside the list', () => {
    const extra = Object.entries(counts)
      .filter(([file, n]) => n > (ALLOWED[file]?.[0] ?? 0))
      .map(([file, n]) => `${file}: ${n} (allowed ${ALLOWED[file]?.[0] ?? 0})`)
    // Hang it on a field type instead (docs/how-we-work.md, "Fields drive
    // behaviour"), or take what a place is from the place.
    expect(extra).toEqual([])
  })

  it('keeps the list current as 111 is built', () => {
    const stale = Object.entries(ALLOWED)
      .filter(([file, [n]]) => (counts[file] ?? 0) < n)
      .map(([file, [n]]) => `${file}: ${counts[file] ?? 0} (listed ${n})`)
    expect(stale).toEqual([])
  })
})
