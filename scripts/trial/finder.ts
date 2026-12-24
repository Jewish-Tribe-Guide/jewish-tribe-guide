// The trials' finder: the live one (src/lib/pageFinder.ts, moved there Dec
// 21), with the place's name kept beside what it found for the trial's
// files. Shared by find.mts, fresh.mts, mikvah.mts, holidays.mts and
// dryrun.mts.

import { findPages as find, type Found as LiveFound } from '../../src/lib/pageFinder'
import type { Render } from '../../src/lib/menuReader'
import { SHUL_LINK_WORDS, type LinkWords } from '../../src/lib/schedulePages'

export { DEEPER, load } from '../../src/lib/pageFinder'

export type Found = LiveFound & { shul: string; website: string }

export async function findPages(shul: string, website: string, render: Render | null, words: LinkWords = SHUL_LINK_WORDS): Promise<Found> {
  return { shul, website, ...(await find(website, render, words)) }
}
