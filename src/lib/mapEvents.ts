import { eventDayText, eventTimeText, upcomingEvents, type ListingEvent } from './events'
import { addDays } from './isoDay'

// ── Events on the shared Map (board E3b, Dec 5) ─────────────────────────────
// The user, Dec 5: Map works as it does for a category, and "events can be
// a full chip in the map … it will just have its icon versus time". So
// Events is one more chip in the row, beside the categories: on, it shows
// every place with an event coming up, and each row says its next event,
// with the event icon, where a place's row says its hours. No kinds or
// filters of its own yet ("even just compiling an accurate list is the
// win"). Only while Events is on (eventsLinked).

/** The chip's id, in the map's `cat` list like a category's. A page whose
 *  own id is "events" keeps it, and there's no Events chip. */
export const EVENTS_CHIP_ID = 'events'

/** The chip's colour: its own, so it doesn't read as one category's. */
export const EVENTS_CHIP_COLOR = '#7c3aed'

/** A place's next event, or null: the soonest from `today` on. */
export function nextEvent(v: unknown, today: string): ListingEvent | null {
  return upcomingEvents(v, today)[0] ?? null
}

/** "Chanukah party · Wed, Dec 9 · 7:30 PM", with Today and Tomorrow said
 *  as words: what a place's row says on the Events chip. */
export function nextEventNote(e: ListingEvent, today: string): string {
  const day = e.date === today ? 'Today' : e.date === addDays(today, 1) ? 'Tomorrow' : eventDayText(e.date)
  return [e.name, day, eventTimeText(e)].filter(Boolean).join(' · ')
}
