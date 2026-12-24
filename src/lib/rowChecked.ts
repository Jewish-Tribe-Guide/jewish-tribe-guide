// ── "Checked <date>" under a list's row (the user, Dec 24) ─────────────────
// Board H2: every row says when its place was last checked, on a line of
// its own under its facts, after a green tick, so a visitor is assured
// from the start and not left wondering at each row. A place not checked
// lately says so in amber, with no tick. It replaces Dec 16's "the
// checked date beside the fact on the place, not on every row".
//
// The date is the date of the row's main fact (the user, Dec 24: "Yes,
// use main fact"), told by the page's field types and never by which
// page it is:
//   a place with minyan times: its times (the usual weekday and Shabbos
//     boxes and this week's), which its own schedule page dates each
//     morning it is read and agrees (sourceConfirm.ts);
//   a place with a hechsher: its certification, dated by the agency's
//     list when the list has it;
//   a place with hours of its own kinds (a mikvah's women's, men's and
//     keilim): those sections, dated by its own page;
//   any other place: the latest of anything on it, Google's included.
// The first version took the latest of anything for every place, and
// Google refreshes each place every week or so: every row said it was
// checked this week, a restaurant whose certification nobody had looked
// at for months among them (seen on the first build, Dec 24).
import type { DirectoryResource } from '@/types'
import { hechsherFieldOf, type CategoryConfig } from '@/lib/categories'
import { KOSHER_SECTION, THIS_WEEK_SECTION, sectionConfirmedAt } from '@/lib/boxDates'

/** How long before a checked date counts as old. Two months: Claude's
 *  number, to change with use (the user was told so, Dec 24). */
export const OLD_AFTER_DAYS = 60

const latest = (dates: readonly (string | undefined)[]): string | undefined =>
  dates.filter((d): d is string => typeof d === 'string' && Number.isFinite(Date.parse(d))).sort((a, b) => Date.parse(b) - Date.parse(a))[0]

type Fields = Pick<CategoryConfig, 'detailFields'>
const has = (v: unknown) => (Array.isArray(v) ? v.length > 0 : typeof v === 'string' ? v.trim() !== '' : !!v)

/** The boxes that hold the row's main fact, for a place that has it; null
 *  for a place whose page gives it none (the latest of anything, then). */
export function mainFactBoxes(item: DirectoryResource, category: Fields): string[] | null {
  const fields = category.detailFields
  const row = item as Record<string, unknown>
  if (fields.some((f) => f.type === 'minyanim' && has(row[f.key]))) return ['weekday', 'shabbos', THIS_WEEK_SECTION]
  const hechsher = hechsherFieldOf(category)
  if (hechsher && has(row[hechsher.key])) return [KOSHER_SECTION]
  // Hours of a kind of their own: each belongs to a section, named by the
  // yes/no field that offers it (hoursSections.ts). A place has the ones
  // it says yes to.
  const sections = [...new Set(fields.filter((f) => f.type === 'hours' && f.audienceKey).map((f) => f.audienceKey!))].filter((k) => has(row[k]))
  return sections.length > 0 ? sections : null
}

/** When the row's main fact was last checked, by a person or a watch;
 *  undefined when nothing dates it. */
export function checkedAt(item: DirectoryResource, category?: Fields): string | undefined {
  const boxes = category ? mainFactBoxes(item, category) : null
  if (boxes) return latest(boxes.map((k) => sectionConfirmedAt(item, k)))
  return latest([item.confirmedAt, item.googleSyncedAt, ...Object.values(item.sectionConfirmed ?? {})])
}

export type RowChecked = { text: string; old: boolean }

const day = (iso: string, timezone: string, withYear: boolean) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: timezone })

/** The row's line. Before the page knows the time (`now` null, as the
 *  server draws it), a dated place says "Checked <date>": whether that is
 *  old waits for the clock, and the line is there either way, so the row
 *  never changes height. */
export function rowChecked(item: DirectoryResource, now: number | null, timezone: string, category?: Fields): RowChecked {
  const at = checkedAt(item, category)
  if (!at) return { text: 'Not checked yet', old: true }
  const age = now === null ? 0 : now - Date.parse(at)
  const old = age > OLD_AFTER_DAYS * 86_400_000
  const text = day(at, timezone, age > 300 * 86_400_000)
  return old ? { text: `Not checked since ${text}`, old } : { text: `Checked ${text}`, old }
}
