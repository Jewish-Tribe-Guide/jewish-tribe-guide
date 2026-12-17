import type { ActivityKind, ActivitySource, EditedBy } from './activity'
import { dayInTimezone } from './isoDay'
import type { ChangePart } from './changeParts'

// ── What changed (step 7a) ───────────────────────────────────────────────────
// The activity log read back for visitors: the What changed page and Today's
// "This week" block. Decided Oct 2: only what changed in the guide, meaning
// places added, edited or taken out (each an approved submission, or Google's
// update through the queue) and items added by an approved edit. A visitor's
// taps (Still right, an item seen or reported gone) stay in the log for credit
// and are never shown here.

/** The log's kinds that are changes to the guide. */
export const CHANGE_KINDS: readonly ActivityKind[] = ['listing_added', 'listing_edited', 'listing_removed', 'item_added']

/** At most this many of Google's updates a day, so a sync can't fill a week. */
export const GOOGLE_PER_DAY = 2

/** How far back the page goes. */
export const CHANGES_PAGE_DAYS = 30

/** One row of the log, with the listing it's about (any status, so a removed
 *  place still has its name). */
export type ChangeLogRow = {
  id: number
  createdAt: string
  kind: ActivityKind
  source: ActivitySource
  item: string | null
  /** The item's field, on an item_added row. */
  fieldKey?: string | null
  submissionId: string | null
  /** Who sent it, for an approved submission (activity.ts editedBy). */
  by?: EditedBy | null
  hidden: boolean
  /** What it changed, as visitors read it (migration 069; null before). */
  changes?: ChangePart[] | null
  listing: { id: string; name: string; category: string; status: string; photo?: string | null; hidden_at?: string | null } | null
}

export type ChangeKind = 'added' | 'edited' | 'removed' | 'items' | 'google'

/** One change as shown: an approval and the items it added are one line. */
export type Change = {
  /** Stable: the log rows it's made of, joined. */
  id: string
  rowIds: number[]
  at: string
  kind: ChangeKind
  /** photo: the place's own picture (details.photo), when it has one. */
  listing: { id: string; name: string; category: string; photo?: string | null }
  items: string[]
  /** What it changed: "Hours" · "Sunday 11 AM – 10 PM", or a new place's
   *  facts. Empty for an edit from before migration 069 ("updated"). */
  parts: ChangePart[]
  /** Who sent it, when that's known. */
  by?: EditedBy | null
  hidden: boolean
}

/** The log rows as changes, newest first. One approval (an edit and the items
 *  it added share a submission) reads as one line. A change to a place no
 *  longer in the guide isn't shown, except its removal, nor one to a place
 *  an admin switched off the site. Hidden ones only for
 *  the admin. Google's updates are capped per day in the community's time. */
export function whatChanged(rows: readonly ChangeLogRow[], timezone: string, opts: { includeHidden?: boolean } = {}): Change[] {
  const groups = new Map<string, ChangeLogRow[]>()
  for (const row of rows) {
    if (!CHANGE_KINDS.includes(row.kind) || !row.listing) continue
    if (row.listing.status !== 'approved' && row.kind !== 'listing_removed') continue
    // A place switched off the site says nothing while it's off (hiddenPlaces.ts).
    if (row.listing.hidden_at) continue
    const key = row.submissionId ? `s:${row.submissionId}` : `r:${row.id}`
    groups.set(key, [...(groups.get(key) ?? []), row])
  }

  const changes: Change[] = [...groups.values()].map((group) => {
    const kinds = new Set(group.map((r) => r.kind))
    const items = [...new Set(group.filter((r) => r.kind === 'item_added' && r.item).map((r) => r.item!.trim()))]
    const kind: ChangeKind = kinds.has('listing_added')
      ? 'added'
      : kinds.has('listing_removed')
        ? 'removed'
        : items.length > 0
          ? 'items'
          : group.some((r) => r.source === 'google')
            ? 'google'
            : 'edited'
    const newest = group.reduce((a, b) => (b.createdAt > a.createdAt ? b : a))
    const { id, name, category, photo } = newest.listing!
    // The items an edit added already head the line ("Challah added at
    // ALDI"); their list isn't said again under it.
    const itemFields = new Set(group.filter((r) => r.kind === 'item_added' && r.fieldKey).map((r) => r.fieldKey))
    const parts = kind === 'removed' ? [] : group.flatMap((r) => (r.kind === 'item_added' ? [] : (r.changes ?? []))).filter((p) => !(kind === 'items' && itemFields.has(p.key)))
    return {
      id: group.map((r) => r.id).sort((a, b) => a - b).join('-'),
      rowIds: group.map((r) => r.id),
      at: newest.createdAt,
      kind,
      listing: { id, name, category, ...(photo ? { photo } : {}) },
      items,
      parts,
      ...(newest.by ? { by: newest.by } : {}),
      hidden: group.every((r) => r.hidden),
    }
  })

  changes.sort((a, b) => (a.at === b.at ? b.rowIds[0] - a.rowIds[0] : a.at < b.at ? 1 : -1))

  // Google's cap, counting only what's shown.
  const googleOnDay = new Map<string, number>()
  return changes.filter((c) => {
    if (c.hidden) return !!opts.includeHidden
    if (c.kind !== 'google') return true
    const day = dayInTimezone(timezone, c.at)
    const n = (googleOnDay.get(day) ?? 0) + 1
    googleOnDay.set(day, n)
    return n <= GOOGLE_PER_DAY
  })
}

/** One day's new events, as What changed shows them: one row a day, at the
 *  latest approval (the user, Dec 8: "start with daily row"), rather than a
 *  row each, since a calendar can bring twenty at once. */
export type NewEventsDay = { day: string; at: string; changes: Change[] }

/** Takes the new events (a place added on a page with a When field) out of
 *  the changes, and rolls them up a day each in the community's time,
 *  newest day first. An event's edit or removal stays a row of its own. */
export function newEventDays(changes: readonly Change[], isEventPage: (category: string) => boolean, timezone: string): { changes: Change[]; days: NewEventsDay[] } {
  const rest: Change[] = []
  const byDay = new Map<string, Change[]>()
  for (const c of changes) {
    if (c.kind !== 'added' || !isEventPage(c.listing.category)) {
      rest.push(c)
      continue
    }
    const day = dayInTimezone(timezone, c.at)
    byDay.set(day, [...(byDay.get(day) ?? []), c])
  }
  const days = [...byDay].map(([day, list]) => {
    const sorted = [...list].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    return { day, at: sorted[0].at, changes: sorted }
  })
  days.sort((a, b) => (a.day < b.day ? 1 : -1))
  return { changes: rest, days }
}

/** The changes in the last `days` days before `now`. */
export function changesWithin(changes: readonly Change[], now: number, days: number): Change[] {
  const since = now - days * 24 * 60 * 60 * 1000
  return changes.filter((c) => Date.parse(c.at) >= since && Date.parse(c.at) <= now)
}

/** About two lines on a phone's This week row: what's said there before
 *  "and 2 more" (which opens the rest in place, agreed Oct 2). */
export const FIT_CHARS = 64

/** The parts that fit on Today's row, and how many more there are. At least
 *  one is always said; a long one with more after it is cut short ("…") so
 *  "and 2 more" stays on the row. Alone, a long one is left whole for the
 *  row to clamp. */
export function fitParts(parts: readonly ChangePart[]): { shown: ChangePart[]; more: number } {
  const size = (p: ChangePart) => (p.label ? p.label.length + 1 : 0) + p.value.length
  const shown: ChangePart[] = []
  let used = 0
  for (const p of parts) {
    if (shown.length > 0 && used + size(p) > FIT_CHARS) break
    shown.push(p)
    used += size(p) + 3
  }
  const more = parts.length - shown.length
  if (more > 0 && size(shown[0]) > FIT_CHARS) {
    const room = Math.max(12, FIT_CHARS - (shown[0].label ? shown[0].label.length + 1 : 0))
    shown[0] = { ...shown[0], value: `${shown[0].value.slice(0, room).trimEnd()}…` }
  }
  return { shown, more }
}

/** "Pretzel Buns", "Challah and Wine", "Challah, Wine and Chicken": as the
 *  store lists them. */
function joinItems(items: readonly string[]): string {
  return items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
}

/** The line, around the place's name (which the page sets in bold):
 *  "New: Charlie was a sinner.", "Pretzel Buns added at ALDI",
 *  "Ben & Jerry’s updated", "ALDI updated". */
export function changeSentence(change: Change): { before: string; name: string; after: string } {
  const name = change.listing.name
  switch (change.kind) {
    case 'added':
      return { before: 'New: ', name, after: '' }
    case 'removed':
      return { before: '', name, after: ' taken out of the guide' }
    case 'items':
      return { before: `${joinItems(change.items)} added at `, name, after: '' }
    case 'google':
      // Never who or how (the user, Dec 16: "Checked", site-wide); the
      // admin's What changed still says it came from Google.
      return { before: '', name, after: ' updated' }
    default:
      // A visitor's edit says so: "Mei Shalva updated" read as the place's
      // own doing (the user, Nov 16).
      return change.by === 'visitor' ? { before: 'A visitor updated ', name, after: '' } : { before: '', name, after: ' updated' }
  }
}

/** The day heading a change goes under, in the community's time: "Today",
 *  "Yesterday", else "Wednesday, Sep 30". */
export function changeDay(at: string, now: number, timezone: string): string {
  const dayOf = (ms: number) => dayInTimezone(timezone, ms)
  const day = dayOf(Date.parse(at))
  if (day === dayOf(now)) return 'Today'
  // Noon today less a day: the day before, across a clock change.
  const [y, m, d] = dayOf(now).split('-').map(Number)
  if (day === new Date(Date.UTC(y, m - 1, d - 1, 12)).toISOString().slice(0, 10)) return 'Yesterday'
  return new Date(Date.parse(at)).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: timezone })
}

/** A day of new events' page title: "New events today", "New events
 *  yesterday", else "New events Wednesday, Sep 30". */
export function newEventsTitle(at: string, now: number, timezone: string): string {
  const day = changeDay(at, now, timezone)
  return `New events ${day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day}`
}

/** "6 PM", "12:30 PM", in the community's time. */
export function changeTime(at: string, timezone: string): string {
  return new Date(Date.parse(at))
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: timezone })
    .replace(':00', '')
}

/** When, at the right of an Activity row, as WhatsApp's chat list has it
 *  (board whatsapp-plain, 5): the time today, "Yesterday", the weekday
 *  within the week, then "Sep 20", in the community's time. */
export function chatWhen(at: string, now: number, timezone: string): string {
  const day = changeDay(at, now, timezone)
  if (day === 'Today') return changeTime(at, timezone)
  if (day === 'Yesterday') return day
  const [y, m, d] = dayInTimezone(timezone, now).split('-').map(Number)
  const weekAgo = new Date(Date.UTC(y, m - 1, d - 6, 12)).toISOString().slice(0, 10)
  const opts: Intl.DateTimeFormatOptions = dayInTimezone(timezone, Date.parse(at)) >= weekAgo ? { weekday: 'long' } : { month: 'short', day: 'numeric' }
  return new Date(Date.parse(at)).toLocaleDateString('en-US', { ...opts, timeZone: timezone })
}

/** What an Activity row's grey line starts with, the name being on the line
 *  above: "New", "Pretzel Buns added". Empty for an edit
 *  whose parts say it all. `alone`: there are no parts after it. */
export function chatLead(change: Change): { lead: string; alone: string } {
  switch (change.kind) {
    case 'added':
      return { lead: 'New', alone: 'New to the guide' }
    case 'removed':
      return { lead: 'Taken out of the guide', alone: 'Taken out of the guide' }
    case 'items':
      return { lead: `${joinItems(change.items)} added`, alone: `${joinItems(change.items)} added` }
    case 'google':
      return { lead: '', alone: 'Updated' }
    default:
      return change.by === 'visitor' ? { lead: 'A visitor', alone: 'Updated by a visitor' } : { lead: '', alone: 'Updated' }
  }
}
