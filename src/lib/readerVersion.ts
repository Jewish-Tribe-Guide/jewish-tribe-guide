import { createHash } from 'node:crypto'

// ─────────────────────────────────────────────────────────────────────────────
// A reader that has been fixed reads its pages again, once.
//
// A page is read when its fingerprint changes, and a fingerprint was the
// page's words (and for a shul's page, its weeks). So a reading our own
// code got wrong stood for as long as the page stayed the same, whatever
// was fixed after. Keystone-K's list was read on Dec 27 by a reader that
// took one row's certifier for every row's: 1 of its 38 places confirmed,
// nothing filed. The fix went out that day, the list's page didn't change,
// and the next night's run left it alone. It was read only after its saved
// fingerprint was cleared on live by hand.
//
// Each reader has a number here, and the number is part of its pages'
// fingerprints. Raise a reader's and every page it reads looks changed on
// the next run, is read once with the fixed code, and settles again.
//
// RAISE ONE ON PURPOSE, AND RARELY. A page read again with nothing changed
// on it is where wrong cards come from (Mekor Habracha's two, Dec 28), so
// this is for a fix that changes what a reading files or confirms, never
// for tidying. Raising `times` reads every shul's page on every community
// again; `list` reads a few lists. What a shul page's readings gave before
// is kept as the AI gave it (readingMemo.ts) and goes through the fixed
// code again, so a fix to the code needs no new answer from the AI; a fix
// to what the AI is asked changes its question, and is read afresh.
//
// Version 1 is the fingerprint as it was before there were versions, so
// adding this re-read nothing.
// ─────────────────────────────────────────────────────────────────────────────

export const READER_VERSIONS = {
  /** A list of places (placeListRun.ts). 2, Dec 30: a list's Meat or Dairy
   *  is said where the guide says another, each one a row names, and Glatt
   *  is read as Meat. 3, the same day: each list's places are kept on its
   *  watch, so every list needs one read to have them. */
  list: 3,
  /** A shul's page, for its times (listingPageRun.ts, shulPageRead.ts). */
  times: 1,
  /** A place's page, for its hours and notes (listingPageRun.ts). */
  hours: 1,
} as const

export type Reader = keyof typeof READER_VERSIONS

/** A page's fingerprint as this reader keeps it. */
export function withReaderVersion(fingerprint: string, reader: Reader, version: number = READER_VERSIONS[reader]): string {
  if (version <= 1) return fingerprint
  return createHash('sha256').update(`${fingerprint}\nRead by the ${reader} reader, version ${version}`).digest('hex')
}
