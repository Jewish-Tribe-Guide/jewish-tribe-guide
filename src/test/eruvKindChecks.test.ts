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
// shrinks as the plumbing goes (the eruv watch's own save path, the home
// cards, AddEruv and EruvEditor).
// ─────────────────────────────────────────────────────────────────────────────

const SRC = join(process.cwd(), 'src')
const CHECK = /kind\s*[!=]==?\s*'eruv'/g

/** file → how many checks it may have, and why. */
const ALLOWED: Record<string, [number, string]> = {
  // The kind itself: holdsListings counts the Eruv page as a page of listings.
  'src/lib/categories.ts': [1, 'holdsListings'],
  // Finding the one Eruv page in a community, for plumbing that is still its
  // own: the live status service, its maps, the watch and its store.
  'src/app/api/submissions/route.ts': [1, 'a new eruv sent through the queue goes to the eruv store'],
  'src/lib/eruvStore.ts': [2, 'the eruv store reads the page’s fields'],
  'src/lib/eruvFields.ts': [2, 'the page’s fields when it has never saved its own, until migration 123'],
  'src/lib/categoryStore.ts': [1, 'deleting the page takes the eruvim in their own tables'],
  'src/components/map/useMapEruvim.tsx': [1, 'the full map’s eruv lines'],
  'src/lib/watchPlaces.ts': [1, 'the eruv watch'],
  'src/lib/watchJobList.ts': [1, 'the eruv watch'],
  'src/lib/lookAgain.ts': [1, 'the look-again job’s eruv status pages'],
  'src/lib/lookAgainRun.ts': [1, 'the look-again job’s eruv status pages'],
  'src/lib/todoPlaces.ts': [1, 'the eruv watch’s findings in To do'],
  'src/components/admin/todoWaiting.ts': [2, 'a look-again row’s own kind, not a page'],
  'src/components/admin/PlacesList.tsx': [1, 'the eruv watch’s findings in Places'],
  'src/components/admin/OpenedPlace.tsx': [1, 'the eruv watch’s finding opens EruvEditor'],
  'src/components/admin/CategoryManager.tsx': [2, 'EruvEditor’s own screen, until it goes'],
  'src/components/admin/FieldPicker.tsx': [1, 'the Eruv page’s own ready-made fields, until migration 123'],
  'src/components/admin/CategoryEditor.tsx': [1, 'none of a page of places’ extras (Within a walk, Questions)'],
  'src/components/admin/categoryEditorLogic.ts': [1, 'an eruv has no photo field'],
  'src/components/admin/useCategorySaveWorkflow.ts': [1, 'the page’s listing parts are always saved'],
  'src/components/admin/DeletePage.tsx': [1, 'deleting the page says which eruvim and watches go with it'],
  'src/lib/readyMade.ts': [1, 'the ready-made Eruv page'],
  // The home page's cards and answers: "is the eruv up?" asked of the whole
  // community, not a category screen.
  'src/components/Landing.tsx': [1, 'home: the Eruv card’s count'],
  'src/components/home/BrowseAll.tsx': [1, 'home: the Eruv card’s count'],
  'src/components/home/sections.tsx': [1, 'home: the Eruv card’s count'],
  'src/components/home/ShabbatTimesCard.tsx': [1, 'home: the eruv line on the Shabbos card'],
  'src/components/home/PinnedPlaces.tsx': [4, 'a saved eruv, by the status service’s id'],
  'src/app/[community]/you/YouScreen.tsx': [3, 'a saved eruv, by the status service’s id'],
  'src/components/admin/useCardOptions.ts': [1, 'home: the Eruv card in the admin’s card list'],
  'src/lib/phoneHome.ts': [1, 'home: Right now’s “is the eruv up?”'],
  'src/lib/categoryColor.ts': [1, 'home: the Eruv card’s colour'],
  'src/lib/useHomeSearch.ts': [1, 'search: “eruv” lands on the page'],
  'src/lib/cardSearch.ts': [1, 'search: “eruv” lands on the page'],
  'src/lib/missedSearches.ts': [1, 'search: an eruv question isn’t a miss'],
  'src/lib/shareAnswer.ts': [1, 'search: an eruv answer’s share line'],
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
