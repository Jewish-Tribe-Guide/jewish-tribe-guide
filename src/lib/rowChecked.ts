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

export type RowChecked = { text: string }

const day = (iso: string, timezone: string, withYear: boolean) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: timezone })

/** The row's line: "Checked <date>", whenever that was, or none for a
 *  place nothing dates. An old date is said as it is, in the same quiet
 *  way as a new one: the date is the fact, and the reader weighs it (the
 *  user, Dec 24: "should we just be honest but in a non alarmist way?";
 *  Shtetly's rows do the same). Until then a date over 60 days old read
 *  "Not checked since <date>" in amber, and none read "Not checked yet",
 *  which on a list of thirty rows read as something wrong with the place.
 *  What isn't checked is the admin's to see, in Places. `now`: for the
 *  year on a date long past; null as the server draws it. */
export function rowChecked(item: DirectoryResource, now: number | null, timezone: string, category?: Fields): RowChecked | null {
  const at = checkedAt(item, category)
  if (!at) return null
  const age = now === null ? 0 : now - Date.parse(at)
  return { text: `Checked ${day(at, timezone, age > 300 * 86_400_000)}` }
}

/** A minyan's row on the board: when its shul's times were last checked,
 *  the usual ones or a posted week's, whichever is newer. The same words
 *  as a place's row (the user, Dec 24, of the green "this week's times"
 *  some rows had: "should we do the same checked with date like the other
 *  rows?"). Where a time came from is the admin's to see. */
export function minyanChecked(shul: DirectoryResource, now: number | null, timezone: string): RowChecked | null {
  const at = latest(['weekday', 'shabbos', THIS_WEEK_SECTION].map((k) => sectionConfirmedAt(shul, k)))
  if (!at) return null
  const age = now === null ? 0 : now - Date.parse(at)
  return { text: `Checked ${day(at, timezone, age > 300 * 86_400_000)}` }
}
