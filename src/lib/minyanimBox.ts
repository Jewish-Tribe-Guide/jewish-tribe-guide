import { isShabbosDay, type Minyan, type Tefillah, type ZmanAnchor } from './davening'

// ── One of a shul's two usual boxes, edited on its own (Oct 10) ─────────────
// A shul's times are one list of rows, shown as two boxes: "Usual weekday
// times" and "Usual Shabbos times" (weekTable.ts). Edit under a box opens
// just that box's times, so a row is cut to the days the box shows: Friday
// night and Saturday are Shabbos's, Friday's Shacharis and Sunday to
// Thursday the week's. A row that spans both (Mincha, Sunday to Friday)
// appears in each box with only that box's days.
//
// Sent back, each edited row replaces its part of the row it came from; the
// rest of that row stays as it was. A row nobody changed stays exactly as
// it is stored, unsplit, so opening the box and sending nothing changes
// nothing.

/** 'this_week': a week the shul sent out ("This week's schedule"), its
 *  rows on the post's own days, Shabbos's and the week's together; edited
 *  through schedules.ts's withWeekRows, never merged into the usual times. */
export type MinyanBox = 'weekday' | 'shabbos' | 'this_week'

/** The days a row in the box can be put on, and a new row's first day. */
export const BOX_DAYS: Record<MinyanBox, { choices: Minyan['days']; newRow: Minyan['days'] }> = {
  shabbos: { choices: ['fri', 'sat'], newRow: ['sat'] },
  weekday: { choices: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'rosh_chodesh', 'fast_day', 'holiday'], newRow: [] },
  // Narrowed to the days the post covers (MinyanBoxEditor's dayChoices).
  this_week: { choices: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], newRow: ['sat'] },
}

/** The days of a row the box shows. Rosh Chodesh is the week's. Yom Tov
 *  is neither's: its times change from one Yom Tov to the next, so they
 *  belong to the shul's dated Yom Tov schedule, not its usual times (the
 *  user, Oct 10). A row's Yom Tov days stay on it untouched. */
function boxDays(m: Minyan, box: MinyanBox): Minyan['days'] {
  return m.days.filter((d) => usualBoxOf(d, m) === box)
}

/** Which usual box a time on a day is in: Friday night and Saturday
 *  Shabbos's, Friday's Shacharis, an early Friday Mincha and the rest the
 *  week's (fridayIsShabbos), Yom Tov neither's. */
export function usualBoxOf(day: string, t: { tefillah: Tefillah; time?: string; anchor?: ZmanAnchor }): 'weekday' | 'shabbos' | null {
  if (day === 'yom_tov') return null
  return isShabbosDay(day, t) ? 'shabbos' : 'weekday'
}

/** The box's part of each row that has one, under the row's own id. */
export function minyanimForBox(rows: readonly Minyan[], box: MinyanBox): Minyan[] {
  return rows.flatMap((m) => {
    const days = boxDays(m, box)
    return days.length > 0 ? [{ ...m, days }] : []
  })
}

// Field by field, whatever order the fields were set in; an emptied field
// (undefined) is the same as one never set.
const plain = (m: Minyan) => JSON.stringify(Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined && v !== '').sort(([a], [b]) => a.localeCompare(b))))
const same = (a: Minyan, b: Minyan) => plain(a) === plain(b)

/** The whole list again, with the box's part replaced by `edited`. */
export function mergeMinyanimBox(rows: readonly Minyan[], box: MinyanBox, edited: readonly Minyan[]): Minyan[] {
  const byId = new Map(edited.map((m) => [m.id, m]))
  const out: Minyan[] = []
  for (const row of rows) {
    const days = boxDays(row, box)
    if (days.length === 0) {
      out.push(row)
      continue
    }
    const now = byId.get(row.id)
    byId.delete(row.id)
    const was = { ...row, days }
    // Untouched: the row as it was, whole.
    if (now && same(now, was)) {
      out.push(row)
      continue
    }
    // The row's other days: the other box's, and any Yom Tov.
    const rest = row.days.filter((d) => !days.includes(d))
    if (rest.length > 0) out.push({ ...row, days: rest })
    // The edited part under its own id once the row is split, so two rows
    // never share one.
    if (now) out.push(rest.length > 0 ? { ...now, id: `${row.id}-${box}` } : now)
  }
  // Rows added in the box.
  out.push(...byId.values())
  return out
}

// ── How many minyanim the box's edit changes (Oct 10) ───────────────────────
// The list it's edited in is written by minyanText.ts's boxGroups.

/** Each of `now`'s rows with the listing's own it is (by its id): the one
 *  with its id, else one not yet taken on the same days, tefillah and time.
 *  A week read again from a shul's website comes with every minyan under a
 *  new id, so by id alone the same minyan was "New", a note reworded
 *  included (the user, Nov 11: "is there any visual way to indicate that
 *  this isn't a completely new row?"). */
export function pairWithListing(was: readonly Minyan[], now: readonly Minyan[]): Map<string, Minyan> {
  const out = new Map<string, Minyan>()
  const left = new Map(was.map((m) => [m.id, m]))
  for (const m of now) {
    const own = left.get(m.id)
    if (!own) continue
    out.set(m.id, own)
    left.delete(m.id)
  }
  const at = (m: Minyan) => `${[...m.days].sort().join(',')} ${m.tefillah} ${m.anchor ?? ''}${m.offsetMinutes ?? ''} ${m.time}`
  // The same in every way first, so a twin doesn't take another's note.
  for (const close of [(a: Minyan, b: Minyan) => same({ ...a, id: '' }, { ...b, id: '' }), (a: Minyan, b: Minyan) => at(a) === at(b)]) {
    for (const m of now) {
      if (out.has(m.id)) continue
      const own = [...left.values()].find((w) => close(w, m))
      if (!own) continue
      out.set(m.id, own)
      left.delete(own.id)
    }
  }
  return out
}

/** Whether a row differs from the listing's own it's paired with. */
export const differsFrom = (was: Minyan, m: Minyan) => !same({ ...was, id: '' }, { ...m, id: '' })

/** How many minyanim the box's edit changes: each changed, added or taken
 *  out, for "Send 2 changes" (pairWithListing says which is which). */
export function boxChangeCount(was: readonly Minyan[], now: readonly Minyan[]): number {
  const pairs = pairWithListing(was, now)
  const taken = new Set([...pairs.values()].map((m) => m.id))
  const touched = now.filter((m) => {
    const old = pairs.get(m.id)
    return !old || differsFrom(old, m)
  }).length
  return touched + was.filter((m) => !taken.has(m.id)).length
}
