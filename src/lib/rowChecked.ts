// ── "Checked <date>" under a list's row (the user, Dec 24) ─────────────────
// Board H2: every row says when its place was last checked, on a line of
// its own under its facts, after a green tick, so a visitor is assured
// from the start and not left wondering at each row. A place not checked
// lately says so in amber, with no tick. It replaces Dec 16's "the
// checked date beside the fact on the place, not on every row".
//
// The date is the place's own latest: a person's confirmation, a box's (a
// watch that read its source and agreed dates the box), or Google's last
// refresh. The same dates its own page shows, box by box.
import type { DirectoryResource } from '@/types'

/** How long before a checked date counts as old. Two months: Claude's
 *  number, to change with use (the user was told so, Dec 24). */
export const OLD_AFTER_DAYS = 60

/** When the place was last checked, by anyone or anything; undefined
 *  when nothing on it carries a date. */
export function checkedAt(item: DirectoryResource): string | undefined {
  const dates = [item.confirmedAt, item.googleSyncedAt, ...Object.values(item.sectionConfirmed ?? {})].filter((d): d is string => typeof d === 'string' && Number.isFinite(Date.parse(d)))
  return dates.sort((a, b) => Date.parse(b) - Date.parse(a))[0]
}

export type RowChecked = { text: string; old: boolean }

const day = (iso: string, timezone: string, withYear: boolean) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: timezone })

/** The row's line. Before the page knows the time (`now` null, as the
 *  server draws it), a dated place says "Checked <date>": whether that is
 *  old waits for the clock, and the line is there either way, so the row
 *  never changes height. */
export function rowChecked(item: DirectoryResource, now: number | null, timezone: string): RowChecked {
  const at = checkedAt(item)
  if (!at) return { text: 'Not checked yet', old: true }
  const age = now === null ? 0 : now - Date.parse(at)
  const old = age > OLD_AFTER_DAYS * 86_400_000
  const text = day(at, timezone, age > 300 * 86_400_000)
  return old ? { text: `Not checked since ${text}`, old } : { text: `Checked ${text}`, old }
}
