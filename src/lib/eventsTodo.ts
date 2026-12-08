import type { EnrichedSubmission } from '@/types'
import type { CategoryConfig } from './categories'
import { readEventFiled, whatMoved, type EventFiled } from './eventsWatch'
import { submissionSource } from './submissionSource'
import { eventLinkFieldOf, readWhen, sameWhen, whenDayText, whenFieldOf } from './whenField'

// How To do says what the events watch filed (boards V3b–V3d, V5, V6,
// Dec 6): a new event, one that may already be listed, one whose time
// moved, one that left its calendar. Pure, for the list and the screens.

/** What the events watch filed, if this suggestion is one of its own. */
export function eventOf(s: Pick<EnrichedSubmission, 'target_type' | 'payload'>): EventFiled | null {
  return s.target_type === 'listing' ? readEventFiled((s.payload as Record<string, unknown>)?.event) : null
}

export type AlreadyListed = { id: string; name: string; date: string }

/** A listing on the same day with a name like it (V3d). */
export function alreadyListedOf(s: Pick<EnrichedSubmission, 'payload'>): AlreadyListed | null {
  const a = (s.payload as Record<string, unknown>)?.alreadyListed as Partial<AlreadyListed> | undefined
  return a && typeof a.id === 'string' && typeof a.name === 'string' && typeof a.date === 'string' ? { id: a.id, name: a.name, date: a.date } : null
}

export type AlsoWaiting = { name: string; date: string }

/** One waiting in To do from another source that it may be (Dec 7). */
export function alsoWaitingOf(s: Pick<EnrichedSubmission, 'payload'>): AlsoWaiting | null {
  const a = (s.payload as Record<string, unknown>)?.alsoWaiting as Partial<AlsoWaiting> | undefined
  return a && typeof a.name === 'string' && typeof a.date === 'string' ? { name: a.name, date: a.date } : null
}

const shortDay = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
/** "Wed Dec 9", as a row says it. */
const rowDay = (date: string) => whenDayText(date).replace(',', '')
/** "their calendar", from "BZBI’s calendar". */
const theirs = (from: string) => from.replace(/^.*[’']s /, 'their ')

/** "a time" or "a day" that moved, from the listing as it is, or "event
 *  page" when only its own page is new or another (E1). */
function moved(s: EnrichedSubmission, category: CategoryConfig | undefined, event: EventFiled): 'time' | 'day' | 'event page' {
  const key = category && whenFieldOf(category)
  const before = key ? readWhen(s.current?.details?.[key]) : null
  const linkKey = category && eventLinkFieldOf(category)
  if (event.link && linkKey && (!before || sameWhen(before, event.when)) && s.current?.details?.[linkKey] !== event.link) return 'event page'
  return before ? whatMoved(before, event.when) : 'time'
}

/** An address as a line says it: no "https://www.", cut short. */
export function shortLink(url: string, max = 40): string {
  const bare = url.trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')
  return bare.length > max ? `${bare.slice(0, max - 1)}…` : bare
}

/** "Event page goes to bzbi.org/event/…" on a new event the watch filed
 *  with its own page (board E2). */
export function eventPageLine(s: EnrichedSubmission, category: CategoryConfig | undefined): string | null {
  const event = eventOf(s)
  const key = category && eventLinkFieldOf(category)
  if (!event || s.operation !== 'create' || !key) return null
  const link = ((s.payload as Record<string, unknown>)?.details as Record<string, unknown> | undefined)?.[key]
  if (typeof link !== 'string' || !link) return null
  const label = category.detailFields.find((f) => f.key === key)?.label ?? 'Event page'
  return `${label} goes to ${shortLink(link)}`
}

/** A To do row's line, and which filter it's under (V3b): "New event · Wed
 *  Dec 9 · from BZBI’s calendar", "Its time has a change", "No longer on
 *  their calendar". None for what the events watch didn't file. */
export function eventThing(s: EnrichedSubmission, category: CategoryConfig | undefined): { label: string; filter: 'new' | 'changes' } | null {
  const event = eventOf(s)
  if (!event) return null
  const from = submissionSource(s).from
  if (s.operation === 'create') {
    const day = rowDay(event.when.date)
    const label = alreadyListedOf(s) ? 'may already be listed' : alsoWaitingOf(s) ? 'may be one waiting' : `from ${from}`
    return { label: `New event · ${day} · ${label}`, filter: 'new' }
  }
  if (s.operation === 'delete') return { label: `No longer on ${theirs(from)}`, filter: 'changes' }
  return { label: `Its ${moved(s, category, event)} has a change`, filter: 'changes' }
}

/** The line under an opened event's name (V3c, V5, V6). */
export function eventSubline(s: EnrichedSubmission, category: CategoryConfig | undefined): string | null {
  const event = eventOf(s)
  if (!event) return null
  const from = submissionSource(s).from
  const day = shortDay(s.created_at)
  if (s.operation === 'create') return `New event · from ${from}, read ${day}`
  if (s.operation === 'delete') return `No longer on ${from} · read ${day}`
  return `Its ${moved(s, category, event)} has a change · from ${theirs(from)}, ${day}`
}

/** "Already listed? Menorah lighting · Tue Dec 8" (V3d). */
export const alreadyListedLine = (a: AlreadyListed | AlsoWaiting) => `${a.name} · ${rowDay(a.date)}`
