import { readEvents, upcomingEvents, type ListingEvent } from './events'
import { addDays } from './isoDay'

// ── The Events page (board E1b, Dec 5) ──────────────────────────────────────
// Every place's coming events, by day, soonest first: as Minyanim by time
// gathers every shul's minyanim. Started small on purpose (the user, Dec 5:
// "even just compiling an accurate list is the win here"): no kinds, no cost,
// no "every week". A row is the time, the event, its place, and where we
// read it.

/** A place that has events, as the page needs it: the server sends only
 *  these, never every listing. */
export type EventPlace = {
  id: string
  name: string
  /** Its page's id, for the link to the place. */
  category: string
  /** For the link: listingSlug(place). */
  slug: string
  events: ListingEvent[]
}

export type EventRow = { event: ListingEvent; place: EventPlace }

/** The places among `items` that have an event, with only their events. */
export function eventPlaces<T extends { id: string; name: string; category: string }>(
  items: readonly T[],
  eventsOf: (item: T) => unknown,
  slugOf: (item: T) => string,
): EventPlace[] {
  return items.flatMap((item) => {
    const events = readEvents(eventsOf(item))
    return events.length ? [{ id: item.id, name: item.name, category: item.category, slug: slugOf(item), events }] : []
  })
}

/** Every event on or after `today`, soonest first; one place's only when
 *  `at` names it. */
export function eventRows(places: readonly EventPlace[], today: string, at: string | null = null): EventRow[] {
  return places
    .filter((p) => !at || p.id === at)
    .flatMap((place) => upcomingEvents(place.events, today).map((event) => ({ event, place })))
    .sort(
      (a, b) =>
        a.event.date.localeCompare(b.event.date) ||
        (a.event.start ?? '').localeCompare(b.event.start ?? '') ||
        a.event.name.localeCompare(b.event.name) ||
        a.place.name.localeCompare(b.place.name),
    )
}

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Shabbos'] as const
const MONTH_DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const FULL = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

/** A day's heading: "Today · Dec 5", "Tomorrow · Dec 6", "Friday · Dec 11"
 *  within the week, then the date itself ("Wed, Dec 16"). */
export function eventDayHeading(date: string, today: string): string {
  const noon = new Date(`${date}T12:00:00Z`)
  if (date === today) return `Today · ${MONTH_DAY.format(noon)}`
  if (date === addDays(today, 1)) return `Tomorrow · ${MONTH_DAY.format(noon)}`
  if (date > today && date < addDays(today, 7)) return `${WEEKDAY[noon.getUTCDay()]} · ${MONTH_DAY.format(noon)}`
  return FULL.format(noon)
}

/** The rows by day, in order, each day with its heading. */
export function eventsByDay(rows: readonly EventRow[], today: string): { date: string; heading: string; rows: EventRow[] }[] {
  const days: { date: string; heading: string; rows: EventRow[] }[] = []
  for (const row of rows) {
    const last = days.at(-1)
    if (last?.date === row.event.date) last.rows.push(row)
    else days.push({ date: row.event.date, heading: eventDayHeading(row.event.date, today), rows: [row] })
  }
  return days
}

/** "From its newsletter · Dec 7": where we read it and when, or what part
 *  of that we have. */
export function eventSourceLine(e: Pick<ListingEvent, 'source' | 'read'>): string | null {
  const read = e.read ? MONTH_DAY.format(new Date(`${e.read}T12:00:00Z`)) : null
  if (e.source) return read ? `From ${e.source} · ${read}` : `From ${e.source}`
  return read ? `Added ${read}` : null
}

/** An event's link as a web address to open, or null for anything that
 *  isn't one (a link is content from the public, approved like the rest). */
export function eventHref(link: string | undefined): string | null {
  const href = link?.trim()
  if (!href || !/^https?:\/\/[^\s]+$/i.test(href)) return null
  try {
    new URL(href)
    return href
  } catch {
    return null
  }
}
