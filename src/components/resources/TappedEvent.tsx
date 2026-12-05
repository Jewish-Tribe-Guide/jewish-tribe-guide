'use client'

import { createContext, useContext } from 'react'
import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import { eventDayText, eventTimeText, readEvents } from '@/lib/events'
import { eventHref, eventSourceLine } from '@/lib/eventsPage'

// ── The event you tapped (Dec 5) ────────────────────────────────────────────
// An event on the Events page opens its place, with that event first, in
// the blue of a tapped minyan (TappedMinyan): its name, day and time, where
// in the place, who it's for, its link and note, and where we read it. The
// place's address, directions and the rest are under it, as they'd be for
// anyone who opened the place.
//
// Carried as `?event=<id>`, so the place opened from an event is a page of
// its own with Back to the list (AGENTS.md, "A screen of its own").

export type TappedEvent = { itemId: string; eventId: string }

export const TappedEventContext = createContext<TappedEvent | null>(null)

export function parseTappedEvent(param: string | null | undefined, itemId: string | null | undefined): TappedEvent | null {
  return param && itemId ? { itemId, eventId: param } : null
}

/** At the top of a place opened from one of its events: that event. */
export function TappedEventBox({ item, category }: { item: DirectoryResource; category: CategoryConfig }) {
  const tapped = useContext(TappedEventContext)
  const key = category.detailFields.find((f) => f.type === 'events')?.key
  const event = tapped?.itemId === item.id && key ? readEvents(item[key]).find((e) => e.id === tapped.eventId) : null
  if (!event) return null
  const when = [eventDayText(event.date), eventTimeText(event)].filter(Boolean).join(' · ')
  const link = eventHref(event.link)
  const source = eventSourceLine(event)
  return (
    <div className="space-y-1 rounded-lg bg-primary/[0.07] px-3 py-2.5" data-testid="tapped-event">
      <p className="text-[1rem] font-extrabold text-slate-900">{event.name}</p>
      <p className="text-[0.9375rem] font-semibold text-slate-800">{when}</p>
      {(event.where || event.forWhom) && <p className="text-sm text-slate-700">{[event.where, event.forWhom && `For ${event.forWhom}`].filter(Boolean).join(' · ')}</p>}
      {event.note && <p className="text-sm text-slate-700">{event.note}</p>}
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer" className="block text-[0.9375rem] font-semibold text-primary hover:underline">
          Open its page
        </a>
      )}
      {source && <p className="text-[0.8125rem] text-slate-500">{source}</p>}
    </div>
  )
}
