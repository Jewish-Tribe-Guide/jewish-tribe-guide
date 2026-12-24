import { lineFetchUrl, missingNames, parseLineFile, sameLine, shownMap, readableLines, type EruvLineFile } from './eruvLine'
import type { EruvMapSource } from './eruvStore'
import { publicFetch } from './menuReader'

// ── Reading the eruvim's maps (Oct 12) ──────────────────────────────────────
// The guide shows each eruv's own map, read from its file and shown as the
// eruv draws it, without what an admin chose to leave out (the user: "copy
// the lines that we care about and that way we can always stay updated").
// The nightly job reads them (eruvLineRun.ts), and an admin's save or Read
// it now; /api/eruv/maps only serves the saved copy (the user, Nov 1), so a
// visitor never sets off a read and every read has a true date. The last
// good read is kept, and shown while their site can't be reached.
//
// The one thing an admin hears about (the daily check, eruvLineRun.ts): a
// part they left out that the file no longer has. The eruv renamed or
// removed it, so whatever took its place is showing.

const TIMEOUT_MS = 15_000

/** Where a My Maps link leads now, when that is another map id than the
 *  one it was written with; null when it leads nowhere new. */
async function currentMyMap(url: string, fetchImpl: typeof fetch): Promise<string | null> {
  const mid = /[?&]mid=([\w.-]+)/.exec(url)?.[1]
  if (!mid) return null
  const res = await fetchImpl(`https://www.google.com/maps/d/embed?mid=${mid}`, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store', redirect: 'follow' }).catch(() => null)
  const led = res?.url ? /[?&]mid=([\w-]+)/.exec(res.url)?.[1] : null
  return led && led !== mid ? `https://www.google.com/maps/d/embed?mid=${led}` : null
}

export async function readLineFile(url: string, fetchImpl: typeof fetch = publicFetch): Promise<{ ok: true; file: EruvLineFile } | { ok: false; error: string }> {
  try {
    let res = await fetchImpl(lineFetchUrl(url), { signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' })
    // A Google My Maps map made years ago has an old kind of id, which its
    // file no longer answers to; the map's own page sends on to the id it
    // has now (Los Angeles's eruv, Dec 23).
    if (res.status === 404 && lineFetchUrl(url) !== url) {
      const now = await currentMyMap(url, fetchImpl)
      if (now) res = await fetchImpl(lineFetchUrl(now), { signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' })
    }
    if (!res.ok) return { ok: false, error: `The map answered ${res.status}` }
    return { ok: true, file: parseLineFile(await res.text()) }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export type MapRead = {
  /** What the guide shows: the eruv's map without what was left out; null
   *  when it has never been read. */
  map: EruvLineFile | null
  /** What to save, on every read, for its date: a new copy (file) if it
   *  changed, or why the read failed. */
  save: { ok: true; file: EruvLineFile | null; at: string } | { ok: false; error: string; at: string }
  /** Left-out names the file no longer has (only from a good read). */
  missing: string[] | null
}

/** What the guide shows of a saved map. A line too pale to see is only
 *  shown darker: what's kept is their file. */
export function savedMap(source: Pick<EruvMapSource, 'lineLeaveOut' | 'lineHidePoints'> & Partial<Pick<EruvMapSource, 'lineNotes' | 'lineSince'>>, file: EruvLineFile | null): EruvLineFile | null {
  if (!file) return null
  const shown = shownMap(readableLines(file), source.lineLeaveOut, source.lineHidePoints)
  // Visitors' approved notes, as markers of their own, whether or not the
  // eruv's markers show: until an admin clears one, or the eruv's map
  // changes after it (board G3).
  const notes = (source.lineNotes ?? []).filter((n) => !source.lineSince || n.on > source.lineSince).map((n) => ({ name: 'From a visitor', at: n.at, note: n.text, said: n.on }))
  return notes.length ? { ...shown, marks: [...(shown.marks ?? []), ...notes] } : shown
}

/** One eruv's map, read now: shown from the read, or from the last good
 *  one when the read fails. */
export async function readEruvMap(
  source: Pick<EruvMapSource, 'lineUrl' | 'rawLine' | 'lineLeaveOut' | 'lineHidePoints'>,
  now: Date,
  fetchImpl: typeof fetch = publicFetch,
): Promise<MapRead> {
  const at = now.toISOString()
  const read = await readLineFile(source.lineUrl, fetchImpl)
  if (!read.ok) return { map: savedMap(source, source.rawLine), save: { ok: false, error: read.error, at }, missing: null }
  const changed = !sameLine(read.file, source.rawLine)
  return { map: savedMap(source, read.file), save: { ok: true, file: changed ? read.file : null, at }, missing: missingNames(read.file, source.lineLeaveOut) }
}

/** Whether the admins should hear of these missing names: some they
 *  haven't been told of yet. */
export function newlyMissing(missing: string[], told: string[]): string[] {
  const before = new Set(told.map((n) => n.toLowerCase()))
  return missing.filter((n) => !before.has(n.toLowerCase()))
}
