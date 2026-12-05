import type { CategoryField } from '@/lib/categories'
import type { FieldDiff } from '@/lib/submissionDiff'
import type { Minyan } from '@/lib/davening'
import { formatDays } from '@/lib/davening'
import { timeText } from '@/lib/minyanText'
import { boxChangeCount, differsFrom, pairWithListing } from '@/lib/minyanimBox'

// A change's two answers on To do, naming what it changes (boards E1Times,
// R5Link, R1Women, R6After; the user, Nov 2: "Not labeled change"). The
// first takes it, as the card has it then; the second leaves the listing.

export type ChangeAnswers = { yes: string; no: string }

const LONG: readonly string[] = ['textarea', 'hours', 'contacts', 'events', 'minyanim', 'url', 'image']
const NONE = '—'
const short = (v: string) => v === NONE || (!v.includes('\n') && v.length <= 30)

/** "Women’s Notes" → "Women’s notes": a label inside a sentence. */
const inSentence = (label: string) => label.replace(/ (\S+)/g, (_, w: string) => ` ${w.toLowerCase()}`)
/** "This week’s schedule" → "this week’s schedule"; "Women’s" stays. */
const midSentence = (title: string) => (/^\S+['’]s\b/.test(title) ? title : title[0].toLowerCase() + title.slice(1))

export function changeAnswers({
  changed,
  fields,
  rows,
  minyan,
  items,
  contacts,
}: {
  /** What differs (diffListing's changed rows), in the listing's order. */
  changed: readonly FieldDiff[]
  fields: readonly CategoryField[]
  /** The titles of the card's rows. */
  rows: readonly string[]
  /** The usual minyanim's change, named (minyanAnswers). */
  minyan?: ChangeAnswers | null
  /** A list of items that only gained some. */
  items?: { added: readonly string[]; removed: readonly string[]; noun: 'dish' | 'item' } | null
  /** A list of contacts that only gained entries, or only lost them (the
   *  Refuah watch's, board K2): how many. */
  contacts?: { added: number; removed: number } | null
}): ChangeAnswers {
  if (contacts && contacts.added > 0 && contacts.removed === 0) return contacts.added === 1 ? { yes: 'Add it', no: 'Don’t add it' } : { yes: 'Add them', no: 'Don’t add them' }
  if (contacts && contacts.removed > 0 && contacts.added === 0) return contacts.removed === 1 ? { yes: 'Take it off', no: 'Keep it' } : { yes: 'Take them off', no: 'Keep them' }
  if (items && items.added.length > 0 && items.removed.length === 0) {
    const one = items.added.length === 1
    return { yes: one ? `Add ${items.added[0]}` : `Add the ${items.added.length} ${items.noun === 'dish' ? 'dishes' : 'items'}`, no: one ? 'Don’t add it' : 'Don’t add them' }
  }
  if (minyan) return minyan
  const field = (d: FieldDiff) => fields.find((f) => f.key === d.key)
  // The first short field names it, when the change is in one row.
  const first = rows.length === 1 ? changed.find((d) => !LONG.includes(field(d)?.type ?? '') && short(d.before) && short(d.after)) : undefined
  if (first) {
    if (first.before === NONE) return { yes: `Add ${first.after}`, no: 'Don’t add it' }
    if (first.after === NONE) return { yes: `Remove ${first.before}`, no: `Keep ${first.before}` }
    return { yes: `Change to ${first.after}`, no: `Keep ${first.before}` }
  }
  const one = changed.length === 1 ? field(changed[0]) : undefined
  if (one) return { yes: `Update ${inSentence(one.label)}`, no: 'Don’t update' }
  return { yes: rows.length === 1 ? `Update ${midSentence(rows[0])}` : 'Update the listing', no: 'Don’t update' }
}

const TIME_KEYS = ['time', 'anchor', 'offsetMinutes', 'notBefore', 'notAfter']
const without = (m: Minyan, keys: readonly string[]) => JSON.stringify(Object.entries(m).filter(([k]) => k !== 'id' && !keys.includes(k)).sort(([a], [b]) => a.localeCompare(b)))

/** A change to the usual minyanim, named on its answers (boards E1Times,
 *  T3c): one time or one minyan's days, "Change to 6:40 AM" and "Keep
 *  6:45 AM"; minyanim only taken off, "Take it off" and "Keep it"; only
 *  added, "Add the minyan"; anything else, "Make the 3 changes" and
 *  "Don’t change them". Null when it changes none, or one minyan in some
 *  other way. */
export function minyanAnswers(was: readonly Minyan[], now: readonly Minyan[]): ChangeAnswers | null {
  const count = boxChangeCount(was, now)
  if (count === 0) return null
  const pairs = pairWithListing(was, now)
  const kept = new Set([...pairs.values()].map((m) => m.id))
  const removed = was.filter((m) => !kept.has(m.id)).length
  const added = now.filter((m) => !pairs.has(m.id)).length
  const changed = now.filter((m) => pairs.has(m.id) && differsFrom(pairs.get(m.id)!, m))
  if (removed === count) return removed === 1 ? { yes: 'Take it off', no: 'Keep it' } : { yes: `Take the ${removed} off`, no: 'Keep them' }
  if (added === count) return added === 1 ? { yes: 'Add the minyan', no: 'Don’t add it' } : { yes: `Add the ${added} minyanim`, no: 'Don’t add them' }
  if (count > 1) return { yes: `Make the ${count} changes`, no: 'Don’t change them' }
  const [m] = changed
  const old = m && pairs.get(m.id)!
  if (!m || !old) return null
  if (without(old, TIME_KEYS) === without(m, TIME_KEYS) && timeText(old) !== timeText(m)) return { yes: `Change to ${timeText(m)}`, no: `Keep ${timeText(old)}` }
  if (without(old, ['days']) === without(m, ['days'])) return { yes: `Change to ${formatDays(m.days)}`, no: `Keep ${formatDays(old.days)}` }
  return null
}
